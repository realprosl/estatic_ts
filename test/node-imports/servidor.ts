// node:http: un servidor y su cliente (un proceso aparte) hablando HTTP/1.1 a mano.
import http from "node:http"; import { spawn } from "node:child_process";
import type { IncomingMessage, ServerResponse } from "node:http"; interface AddressInfo { address: string; family: string; port: number }
function json(res: ServerResponse, status: number, body: string): void { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.end(body); }
let served = 0;
const server = http.createServer((req: IncomingMessage, res: ServerResponse) => {
  served++; console.log(req.method, req.url, req.headers.host, req.headers["x-uno"] ?? "-");
  if (req.url === "/json") { json(res, 201, JSON.stringify({ ok: true })); return; }
  if (req.url === "/trozos") { res.write("uno,"); setTimeout(() => { res.write("dos,"); res.end("tres"); }, 5); return; }
  if (req.method === "POST") { let body = ""; req.on("data", (chunk) => { body += chunk; }); req.on("end", () => { res.writeHead(200, { "content-type": "text/plain", "x-largo": body.length }); res.end("eco " + body); }); return; }
  if (req.url === "/vacio") { res.writeHead(204); res.end(); return; }
  if (req.url === "/fin") { res.end("adiós"); server.close(() => { console.log("cerrado", served); }); return; }
  res.writeHead(404, "Nada"); res.end("no");
});
server.on("listening", () => { console.log("listo"); });
server.listen(0, "127.0.0.1", () => {
  const port = (server.address() as AddressInfo).port;
  const script = `
    const net = require("node:net"); const ask = (text) => new Promise((done) => { let all = ""; const s = net.connect(${port}, "127.0.0.1", () => s.write(text)); s.on("data", (d) => { all += d; }); s.on("close", () => done(all)); });
    const clean = (text) => text.replace(/Date: [^G]*GMT/g, "Date: X").replace(/\\r\\n/g, "\\\\n");
    (async () => {
      const last = "GET /nada HTTP/1.1\\r\\nHost: h\\r\\nConnection: close\\r\\n\\r\\n";
      console.log(clean(await ask("GET /json HTTP/1.1\\r\\nHost: h\\r\\nX-Uno: 1\\r\\n\\r\\nGET /trozos HTTP/1.1\\r\\nHost: h\\r\\n\\r\\n" + last)));
      console.log(clean(await ask("POST /eco HTTP/1.1\\r\\nHost: h\\r\\nContent-Length: 5\\r\\n\\r\\nholaaGET /vacio HTTP/1.1\\r\\nHost: h\\r\\n\\r\\n" + last)));
      console.log(clean(await ask("POST /eco HTTP/1.1\\r\\nHost: h\\r\\nTransfer-Encoding: chunked\\r\\nConnection: close\\r\\n\\r\\n3\\r\\nabc\\r\\n2\\r\\nde\\r\\n0\\r\\n\\r\\n")));
      console.log(clean(await ask("HEAD /json HTTP/1.0\\r\\nHost: h\\r\\n\\r\\n")));
      console.log(clean(await ask("GET /fin HTTP/1.1\\r\\nHost: h\\r\\n\\r\\n")));
    })();`;
  const client = spawn("node", ["-e", script]); let said = ""; client.stdout.on("data", (data) => { said += data; }); client.on("close", (code) => { console.log(code); console.log(said); });
});
