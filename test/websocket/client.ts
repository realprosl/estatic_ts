// Lo maneja websocket.test.ts, que hace de servidor: client <puerto ws> <puerto wss> <ca>.
import { connect, WebSocket } from "estatic:websocket";
import tls from "estatic:tls";
import { aesGcmDecrypt } from "estatic:crypto";
import process from "estatic:process";
import { parseInt } from "estatic:number";

const port: string = process.argv[2];
const secure: string = process.argv[3];
const ca: string = process.argv[4];

async function open(path: string): Promise<WebSocket> {
  const r = await connect("ws://127.0.0.1:" + port + path, { headers: { "Origin": "https://prueba", "X-Uno": "1" }, timeout: 5000, maxMessage: 500000 });
  if (!r.isOk()) { print("no conecta: " + r.error().message); process.exit(1); }
  return r.value();
}
async function next(ws: WebSocket): Promise<string> {
  const m = await ws.receive(5000);
  if (!m.isOk()) return "error: " + m.error().message;
  return (m.value().binary ? "binario " : "texto ") + (m.value().data.length > 100 ? "" + m.value().data.length : m.value().data);
}
async function listen(ws: WebSocket): Promise<string> { return await next(ws); }

async function burst(ws: WebSocket): Promise<number> {
  const a = ws.send("a".repeat(90000));
  const b = ws.send("b".repeat(80000));
  const c = ws.send("c");
  return ((await a).isOk() ? 1 : 0) + ((await b).isOk() ? 1 : 0) + ((await c).isOk() ? 1 : 0);
}

const eco = await open("/eco?a=1");
print(await next(eco));                                  // cabeceras que vio el servidor
await eco.send("hola año"); print(await next(eco));
await eco.sendBytes("\x00\x01binario"); print("" + (await eco.receive(5000)).value().data.length);
for (const size of [125, 126, 65535, 65536, 200000]) { await eco.sendBytes("x".repeat(size)); print(await next(eco)); }
// Enviar mientras otra tarea espera en receive().
const waiting = listen(eco);
await sleep(20);
await eco.send("durante la espera");
print(await waiting);
// Varios envíos seguidos no se mezclan.
print("enviados " + await burst(eco));
print(await next(eco) + " " + await next(eco) + " " + await next(eco));
// Un plazo agotado no rompe la conexión.
const late = await eco.receive(50);
print(late.isOk() ? "?" : late.error().message);
await eco.send("sigue"); print(await next(eco));
await eco.close(1000, "adios");
print("abierto " + eco.isOpen() + " " + eco.closeCode());
print((await eco.send("tarde")).isOk() ? "?" : "ya no se puede enviar");

const parts = await open("/partido");                     // trozos con un ping en medio, y luego cierre
print(await next(parts)); print(await next(parts)); print(await next(parts));
print("cierre " + parts.closeCode() + " " + parts.closeReason());
for (const path of ["/mascara", "/enorme", "/no-utf8", "/desorden", "/corte"]) {
  const ws = await open(path);
  print(path + " " + await next(ws) + " " + ws.closeCode());
}
// destroy() despierta a quien espera.
const stuck = await open("/callado");
const blocked = listen(stuck);
await sleep(20);
stuck.destroy();
print(await blocked);
for (const path of ["/rechazo", "/mal-accept"]) {
  const r = await connect("ws://127.0.0.1:" + port + path);
  print(r.isOk() ? "?" : r.error().message);
}
print((await connect("http://x")).isOk() ? "?" : "dirección no válida");
print((await connect("ws://127.0.0.1:" + port + "/callado-http", { timeout: 200 })).isOk() ? "?" : "plazo al conectar");

// wss: un fallo de criptografía antes no puede confundir a la conexión.
aesGcmDecrypt("k".repeat(32), "i".repeat(12), "x".repeat(40));
const safe = await connect("wss://localhost:" + secure + "/eco", { ca: ca, timeout: 5000 });
if (!safe.isOk()) print("wss: " + safe.error().message);
else {
  await next(safe.value());
  aesGcmDecrypt("k".repeat(32), "i".repeat(12), "x".repeat(40));
  await safe.value().send("cifrado"); print("wss " + await next(safe.value()));
  await safe.value().sendBytes("z".repeat(300000)); print("wss " + await next(safe.value()));
  await safe.value().close();
}
const unknown = await connect("wss://localhost:" + secure + "/eco", { timeout: 5000 });
print(unknown.isOk() ? "?" : unknown.error().message);
const wrongName = await tls.connect(parseInt(secure), "127.0.0.1", { ca: ca, timeout: 5000 });
print(wrongName.isOk() ? "?" : wrongName.error().message);
// connect() también vale en una tarea suelta.
async function apart(url: string): Promise<void> { print((await connect(url)).isOk() ? "tarea" : "?"); }
spawn(apart("ws://127.0.0.1:" + port + "/callado"));
await sleep(300);
const trusting = await connect("wss://127.0.0.1:" + secure + "/eco", { rejectUnauthorized: false, timeout: 5000 });
print(trusting.isOk() ? "sin comprobar" : "?");
if (trusting.isOk()) trusting.value().destroy();
