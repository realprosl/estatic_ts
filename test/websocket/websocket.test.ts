// estatic:websocket y el cliente de estatic:tls contra un servidor de Node.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import { createServer as createSecureServer } from "node:https";
import type { AddressInfo } from "node:net";
import type { Duplex } from "node:stream";
import { buildProgram, runProcess } from "../etsc.ts";

function frame(opcode: number, data: Buffer | string, last = true): Buffer {
  const body = Buffer.from(data), size = body.length;
  const head = size < 126 ? Buffer.from([0, size]) : size < 65536 ? Buffer.from([0, 126, size >> 8, size & 255]) : Buffer.concat([Buffer.from([0, 127]), Buffer.alloc(8)]);
  if (size >= 65536) head.writeBigUInt64BE(BigInt(size), 2);
  head[0] = (last ? 128 : 0) | opcode;
  return Buffer.concat([head, body]);
}
const pongs: string[] = [], closes: string[] = [];
function serve(server: Server): void {
  server.on("upgrade", (request, socket: Duplex) => {
    socket.on("error", () => {});
    const path = request.url!.split("?")[0];
    if (path === "/callado-http") return;
    if (path === "/rechazo") { socket.end("HTTP/1.1 403 Forbidden\r\n\r\n"); return; }
    const accept = createHash("sha1").update(request.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
    socket.write("HTTP/1.1 101 Switching Protocols\r\nupgrade: WebSocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + (path === "/mal-accept" ? "no" : accept) + "\r\n\r\n");
    if (path === "/partido") {
      const all = Buffer.concat([frame(1, "uno ", false), frame(9, "ping"), frame(0, "dos ", false), frame(0, "tres"), frame(2, "junto"), frame(8, Buffer.concat([Buffer.from([4001 >> 8, 4001 & 255]), Buffer.from("fuera")]))]);
      // De byte en byte: ninguna lectura coincide con una trama.
      for (const byte of all) socket.write(Buffer.from([byte]));
    }
    if (path === "/mascara") socket.write(Buffer.from([0x81, 0x81, 1, 2, 3, 4, 5]));
    if (path === "/enorme") socket.write(frame(2, Buffer.alloc(500001)).subarray(0, 20));
    if (path === "/no-utf8") socket.write(frame(1, Buffer.from([0xc3, 0x28])));
    if (path === "/desorden") socket.write(frame(0, "sin principio"));
    if (path === "/corte") socket.end();
    if (path === "/eco") socket.write(frame(1, [request.url, request.headers.origin, request.headers["x-uno"], request.headers.host?.split(":")[0]].join(" ")));
    let input = Buffer.alloc(0);
    socket.on("data", chunk => {
      input = Buffer.concat([input, chunk]);
      while (input.length >= 6) {
        assert.ok(input[1] & 128, "el cliente enmascara");
        let size = input[1] & 127, at = 2;
        if (size === 126) { size = input.readUInt16BE(2); at = 4; } else if (size === 127) { if (input.length < 10) return; size = Number(input.readBigUInt64BE(2)); at = 10; }
        if (input.length < at + 4 + size) return;
        const mask = input.subarray(at, at + 4), data = Buffer.from(input.subarray(at + 4, at + 4 + size)).map((byte, i) => byte ^ mask[i & 3]);
        const opcode = input[0] & 15; input = input.subarray(at + 4 + size);
        if (opcode === 10) pongs.push(Buffer.from(data).toString());
        else if (opcode === 8) { closes.push(path + " " + (data.length >= 2 ? Buffer.from(data).readUInt16BE(0) : 0)); socket.end(); }
        else if (path === "/eco") socket.write(frame(opcode, Buffer.from(data)));
      }
    });
  });
  server.listen(0, "127.0.0.1");
}

test("estatic:websocket contra un servidor de Node", async () => {
  const work = mkdtempSync(join(tmpdir(), "etsc-ws-"));
  const cert = join(work, "cert.pem"), key = join(work, "key.pem");
  const made = spawnSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", cert, "-days", "2", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"], { encoding: "utf8" });
  assert.equal(made.status, 0, made.stderr);
  const plain = createServer(), secure = createSecureServer({ cert: readFileSync(cert), key: readFileSync(key) });
  try {
    serve(plain); await once(plain, "listening");
    serve(secure as unknown as Server); await once(secure, "listening");
    const binary = join(work, "client");
    const built = await buildProgram(join(import.meta.dirname, "client.ts"), join(work, "client.cpp"), binary, work);
    assert.equal(built.code, 0, built.stdout + built.stderr);
    const run = await runProcess(binary, [String((plain.address() as AddressInfo).port), String((secure.address() as AddressInfo).port), cert], work, 60000);
    assert.equal(run.killed, false, "no terminó:\n" + run.stdout + run.stderr);
    assert.equal(run.code, 0, run.stdout + run.stderr);
    assert.deepEqual(run.stdout.trim().split("\n"), [
      "texto /eco?a=1 https://prueba 1 127.0.0.1", "texto hola año", "9",
      "binario 125", "binario 126", "binario 65535", "binario 65536", "binario 200000",
      "texto durante la espera", "enviados 3", "texto 90000 texto 80000 texto c", "WebSocket: plazo agotado", "texto sigue",
      "abierto false 1000", "ya no se puede enviar",
      "texto uno dos tres", "binario junto", "error: WebSocket cerrado por el servidor (4001: fuera)", "cierre 4001 fuera",
      "/mascara error: WebSocket: trama del servidor con máscara 1002", "/enorme error: WebSocket: mensaje demasiado grande 1009",
      "/no-utf8 error: WebSocket: texto que no es UTF-8 1007", "/desorden error: WebSocket: trama fuera de orden 1002", "/corte error: WebSocket: conexión cortada 1006",
      "error: WebSocket: conexión cortada",
      "El servidor no acepta el WebSocket: HTTP/1.1 403 Forbidden", "Respuesta WebSocket no válida", "dirección no válida", "plazo al conectar",
      "wss texto cifrado", "wss binario 300000",
      "Certificado TLS no válido: self-signed certificate", "Certificado TLS no válido: IP address mismatch", "tarea", "sin comprobar",
    ]);
    assert.deepEqual(pongs, ["ping"]);
    assert.ok(closes.includes("/eco 1000") && closes.includes("/partido 4001") && closes.includes("/mascara 1002"), closes.join(", "));
  } finally { plain.closeAllConnections(); secure.closeAllConnections(); plain.close(); secure.close(); rmSync(work, { recursive: true, force: true }); }
});
