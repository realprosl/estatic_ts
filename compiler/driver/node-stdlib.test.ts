import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// Pruebas de las librerías estatic:* (timers, encoding, url, perf, async, fetch,
// events, stream), fachadas node:* ampliadas y resolución de módulos TS.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-node-stdlib-"));

before(async () => {
  if (etsc === "") etsc = await buildNativeCompiler();
});
after(() => rmSync(directory, { recursive: true, force: true }));

let count = 0;
function write(source: string): string {
  const file = join(directory, `p${count++}.ts`);
  writeFileSync(file, source);
  return file;
}

function runCompiler(args: string[], cwd = directory) {
  return spawnSync(etsc, args, {
    cwd,
    encoding: "utf8",
    timeout: 600000,
    env: { ...process.env, ESTC_ROOT: root },
  });
}

function build(file: string, ...flags: string[]): string {
  const binary = file.replace(/\.ts$/, ".bin");
  const cpp = file.replace(/\.ts$/, ".cpp");
  const built = runCompiler([file, "--build", "--no-progress", "-o", cpp, "--binary", binary, ...flags]);
  assert.equal(built.status, 0, built.stderr + built.stdout);
  return binary;
}

const sanitize = ["--cxx-flag", "-fsanitize=address,undefined", "--link-flag", "-fsanitize=address,undefined"];

function execBin(binary: string, args: string[] = [], detectLeaks = true) {
  return spawnSync(binary, args, {
    cwd: tmpdir(),
    encoding: "utf8",
    timeout: 30000,
    env: { ...process.env, ASAN_OPTIONS: `detect_leaks=${detectLeaks ? 1 : 0}` },
  });
}

function runNode(file: string, args: string[] = []) {
  return spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", file, ...args], {
    cwd: tmpdir(),
    encoding: "utf8",
    timeout: 30000,
  });
}

test("resolución TS: index.ts, remapeo .js -> .ts, ciclos import type y tsconfig paths", () => {
  const proj = join(directory, "ts-resolve");
  const put = (rel: string, content: string) => {
    const full = join(proj, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  };
  put("tsconfig.json", `{
    // Comentario estilo JSONC y coma final
    "compilerOptions": {
      "baseUrl": "./src",
      "paths": {
        "@lib/*": ["./lib/*"],
      },
    }
  }`);
  put("src/lib/math.ts", `export function double(n: number): number { return n * 2; }\n`);
  put("src/sub/index.ts", `export const tag: string = "from-index";\n`);
  put("src/helper.ts", `export function greet(name: string): string { return "hola " + name; }\n`);
  put("src/cycleA.ts", `import type { BShape } from "./cycleB.js";\nexport interface AShape { b?: BShape; value: number }\nexport function makeA(v: number): AShape { return { value: v }; }\n`);
  put("src/cycleB.ts", `import type { AShape } from "./cycleA.js";\nexport interface BShape { label: string }\nexport function readA(a: AShape): number { return a.value; }\n`);
  put("src/main.ts", `import { double } from "@lib/math";
import { tag } from "./sub";
import { greet } from "./helper.js";
import { makeA } from "./cycleA.js";
import { readA } from "./cycleB.js";
console.log(double(21), tag, greet("ts"), readA(makeA(7)));
`);
  const binary = join(proj, "app.bin");
  const built = runCompiler([join(proj, "src/main.ts"), "--node", "--build", "--no-progress", "-o", join(proj, "app.cpp"), "--binary", binary], proj);
  assert.equal(built.status, 0, built.stderr + built.stdout);
  const ran = execBin(binary, [], false);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, "42 from-index hola ts 7\n");
});

test("estatic:timers y globales de timers: orden microtask/timer, clearTimeout y unref()", () => {
  const file = write(`import { setTimeout as makeTimer, clearTimeout, setImmediate, queueMicrotask } from "estatic:timers";
const order: string[] = [];
const cancelled = makeTimer((): void => { order.push("never"); }, 5);
clearTimeout(cancelled);
const bg = makeTimer((): void => { order.push("bg"); }, 60000);
bg.unref();
console.log("hasRef:", bg.hasRef());
makeTimer((): void => { order.push("timer"); console.log(order.join(",")); }, 10);
setImmediate((): void => { order.push("immediate"); });
queueMicrotask((): void => { order.push("micro"); });
order.push("sync");
`);
  const bin = build(file, ...sanitize);
  const start = Date.now();
  const ran = execBin(bin, [], true);
  const elapsed = Date.now() - start;
  assert.equal(ran.status, 0, ran.stderr);
  assert.ok(elapsed < 5000, `unref() debería dejar salir sin esperar 60s (tardó ${elapsed}ms)`);
  assert.equal(ran.stdout, "hasRef: false\nsync,micro,immediate,timer\n");
});

test("estatic:encoding y globales en --node: TextEncoder, TextDecoder, atob, btoa (paridad Node)", () => {
  const file = write(`const enc = new TextEncoder();
const dec = new TextDecoder();
const bytes = enc.encode("Hola 🌍 año");
console.log(bytes.length, dec.decode(bytes));
const bom = new Uint8Array([0xef, 0xbb, 0xbf, 0x6f, 0x6b]);
const withBom = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bom);
console.log(new TextDecoder().decode(bom), withBom.startsWith("\\uFEFF"), withBom.endsWith("ok"));
const bad = new Uint8Array([0x61, 0xff, 0x62]);
console.log(dec.decode(bad));
let fatalCaught = false;
try { new TextDecoder("utf-8", { fatal: true }).decode(bad); } catch (_e) { fatalCaught = true; }
console.log("fatal:", fatalCaught);
console.log(btoa("Hola!"), atob("SG9sYSE="));
let badBtoa = false;
try { btoa("🌍"); } catch (_e) { badBtoa = true; }
console.log("badBtoa:", badBtoa);
`);
  const bin = build(file, "--node", ...sanitize);
  const wanted = runNode(file);
  const ran = execBin(bin, [], true);
  assert.equal(wanted.status, 0, wanted.stderr);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, wanted.stdout);
});

test("estatic:url, node:url y node:querystring: URI, URL.canParse, URLSearchParams (paridad Node)", () => {
  const file = write(`import qs from "node:querystring";
console.log(encodeURI("https://a.com/h ola?x=1&y=año#f"));
console.log(decodeURI("https://a.com/h%20ola%2Funo?x=a%3Db"));
console.log(encodeURIComponent("a/b?c=1&d=año"));
console.log(decodeURIComponent("a%2Fb%3Fc%3D1%26d%3Da%C3%B1o"));
let badUri = false;
try { decodeURIComponent("%E0%A4%A"); } catch (_e) { badUri = true; }
console.log("badUri:", badUri);
console.log(URL.canParse("https://example.com/a"), URL.canParse("no-es-url"));
const u = new URL("https://example.com/base?b=2&a=1");
u.searchParams.sort();
u.searchParams.set("c", "hola mundo");
console.log(u.href, u.searchParams.get("a"), u.searchParams.size);
const q = new URLSearchParams({ k: "v 1", z: "2" });
console.log(q.toString());
const parsed = qs.parse("foo=bar&msg=hola+mundo");
console.log(parsed["foo"], parsed["msg"], qs.stringify({ a: "1", b: "x y" }));
`);
  const bin = build(file, "--node", ...sanitize);
  const wanted = runNode(file);
  const ran = execBin(bin, [], true);
  assert.equal(wanted.status, 0, wanted.stderr);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, wanted.stdout);
});

test("estatic:perf, node:perf_hooks y node:process ampliado", () => {
  const file = write(`import { performance as perf } from "node:perf_hooks";
const t0 = performance.now();
const h0 = process.hrtime.bigint();
perf.mark("inicio");
let acc = 0;
for (let i = 0; i < 10000; i++) acc += i;
const m = perf.measure("loop", "inicio");
const t1 = performance.now();
const h1 = process.hrtime.bigint();
const mem = process.memoryUsage();
let tickRan = false;
process.nextTick(() => { tickRan = true; });
setTimeout(() => {
  console.log(
    acc,
    performance.timeOrigin > 0,
    t1 >= t0,
    h1 >= h0,
    m.duration >= 0,
    mem.rss >= 0,
    process.version.startsWith("v"),
    tickRan
  );
}, 5);
`);
  const bin = build(file, "--node", ...sanitize);
  const ran = execBin(bin, [], true);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, "49995000 true true true true true true true\n");
});

test("estatic:async AbortController / AbortSignal + estatic:events EventTarget", () => {
  const file = write(`const ac = new AbortController();
const log: string[] = [];
ac.signal.addEventListener("abort", () => { log.push("aborted:" + (ac.signal.reason ?? "")); });
const target = new EventTarget();
target.addEventListener("ping", (ev) => { log.push("ping1:" + ev.type); }, { once: true });
target.addEventListener("ping", (ev) => { log.push("ping2"); ev.preventDefault(); }, { signal: ac.signal });
const kept1 = target.dispatchEvent(new Event("ping", { cancelable: true }));
ac.abort("cancelado");
const kept2 = target.dispatchEvent(new Event("ping", { cancelable: true }));
const combined = AbortSignal.any([new AbortController().signal, ac.signal]);
console.log(kept1, kept2, combined.aborted, log.join("|"));
`);
  const bin = build(file, "--node", ...sanitize);
  const ran = execBin(bin, [], true);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, "false true true ping1:ping|ping2|aborted:cancelado\n");
});

test("estatic:fetch y globales fetch/Headers/Response/Blob/FormData + AbortSignal", () => {
  const file = write(`import http from "node:http";
interface AddressInfo { address: string; family: string; port: number }
interface Reply { ok: boolean; n: number }

const h = new Headers({ "X-One": "1" });
h.append("x-one", "2");
h.set("X-Two", "dos");
console.log(h.get("x-one"), h.has("X-TWO"), h.get("missing") === null);

const blob = new Blob(["hola ", "mundo"], { type: "text/plain" });
console.log(blob.size, blob.type, await blob.slice(0, 4).text());

const fd = new FormData();
fd.append("a", "1"); fd.append("a", "2"); fd.set("b", "x");
console.log(fd.get("a"), fd.getAll("a").join(","), fd.get("b"));

const local = Response.fromJson({ ok: true, n: 9 });
const parsedLocal = await local.json<Reply>();
console.log(local.status, local.headers.get("content-type"), parsedLocal.ok, parsedLocal.n);

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "application/json", "X-Echo": req.headers["x-req"] ?? "" });
  res.end('{"ok":true,"n":42}');
});

async function runClient(port: number, done: () => void): Promise<void> {
  const res = await fetch(\`http://127.0.0.1:\${port}/api\`, { headers: { "X-Req": "estatic" } });
  const data = await res.json<Reply>();
  console.log(res.status, res.headers.get("x-echo"), data.ok, data.n);

  const ac = new AbortController();
  ac.abort("stop");
  let aborted = false;
  try { await fetch(\`http://127.0.0.1:\${port}/api\`, { signal: ac.signal }); } catch (_e) { aborted = true; }
  console.log("aborted:", aborted);
  server.close(() => done());
}

await new Promise<void>((done) => {
  server.listen(0, "127.0.0.1", () => {
    const port = (server.address() as AddressInfo).port;
    runClient(port, done);
  });
});
`);
  const bin = build(file, "--node", ...sanitize);
  const ran = execBin(bin, [], true);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(
    ran.stdout,
    "1, 2 true true\n10 text/plain hola\n1 1,2 x\n200 application/json true 9\n200 estatic true 42\naborted: true\n",
  );
});

test("estatic:stream y node:stream/promises: ReadableStream, TransformStream, Readable, Writable, pipeline", () => {
  const file = write(`import { Readable, Writable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

const web = ReadableStream.from<string>(["a", "b", "c"]).pipeThrough(
  new TransformStream<string, string>({
    transform: (chunk, ctrl) => { ctrl.enqueue(chunk.toUpperCase()); },
    flush: (ctrl) => { ctrl.enqueue("!"); },
  })
);
const webOut: string[] = [];
for await (const c of web) webOut.push(c);

const src = Readable.from(["uno", "dos", "tres"]);
const upper = new Transform({
  transform: (chunk, push) => { push(chunk.toUpperCase()); },
});
const collected: string[] = [];
const dst = new Writable({
  write: (chunk) => { collected.push(chunk); },
});
await pipeline(src, upper, dst);
console.log(webOut.join(""), collected.join("-"));
`);
  const bin = build(file, "--node", ...sanitize);
  const ran = execBin(bin, [], true);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, "ABC! UNO-DOS-TRES\n");
});

test("node:zlib: gzip/gunzip, deflate/inflate y raw (paridad Node)", () => {
  const file = write(`import zlib from "node:zlib";
const payload = "Hola Estatic! ".repeat(50);
const gz = zlib.gzipSync(payload);
console.log(gz.length < payload.length, zlib.gunzipSync(gz).toString("utf8") === payload);
const df = zlib.deflateSync(payload);
console.log(zlib.inflateSync(df).toString("utf8") === payload);
const raw = zlib.deflateRawSync(payload);
console.log(zlib.inflateRawSync(raw).toString("utf8") === payload);
let bad = false;
try { zlib.gunzipSync(Buffer.from("no es gzip")); } catch (_e) { bad = true; }
console.log("bad:", bad);
`);
  const bin = build(file, "--node", ...sanitize);
  const wanted = runNode(file);
  const ran = execBin(bin, [], true);
  assert.equal(wanted.status, 0, wanted.stderr);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, wanted.stdout);
});

test("node:crypto ampliado y global crypto: AES-256-GCM/CBC, pbkdf2Sync, scryptSync, getRandomValues (paridad Node)", () => {
  const file = write(`import { createCipheriv, createDecipheriv, pbkdf2Sync, scryptSync } from "node:crypto";

const key = Buffer.from("0123456789abcdef0123456789abcdef", "utf8");
const ivCbc = Buffer.from("abcdef0123456789", "utf8");
const c1 = createCipheriv("aes-256-cbc", key, ivCbc);
const ct1 = Buffer.concat([c1.update("mensaje secreto"), c1.final()]);
const d1 = createDecipheriv("aes-256-cbc", key, ivCbc);
const pt1 = Buffer.concat([d1.update(ct1), d1.final()]).toString("utf8");

const ivGcm = Buffer.from("0123456789ab", "utf8");
const c2 = createCipheriv("aes-256-gcm", key, ivGcm);
c2.setAAD(Buffer.from("meta"));
const ct2 = Buffer.concat([c2.update("datos gcm"), c2.final()]);
const tag = c2.getAuthTag();
const d2 = createDecipheriv("aes-256-gcm", key, ivGcm);
d2.setAAD(Buffer.from("meta"));
d2.setAuthTag(tag);
const pt2 = Buffer.concat([d2.update(ct2), d2.final()]).toString("utf8");

let tampered = false;
try {
  const badDec = createDecipheriv("aes-256-gcm", key, ivGcm);
  badDec.setAAD(Buffer.from("otra-meta"));
  badDec.setAuthTag(tag);
  badDec.update(ct2);
  badDec.final();
} catch (_e) { tampered = true; }

const dk = pbkdf2Sync("password", "salt", 1000, 16, "sha256").toString("hex");
const sk = scryptSync("password", "salt", 16).toString("hex");
console.log(ct1.toString("hex"), pt1, pt2, tampered, dk, sk);
const uuid = crypto.randomUUID();
console.log("uuid:", uuid.length === 36, uuid.charAt(14) === "4");
`);
  const bin = build(file, "--node", ...sanitize);
  const wanted = runNode(file);
  const ran = execBin(bin, [], true);
  assert.equal(wanted.status, 0, wanted.stderr);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, wanted.stdout);
});

test("node:buffer (float/double/write/fill), node:fs (openSync/readSync/writeSync/closeSync), node:util (parseArgs), node:net (TCP + isIP)", () => {
  const file = write(`import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { parseArgs } from "node:util";
import net from "node:net";

const b = Buffer.alloc(16);
b.writeFloatBE(1.5, 0);
b.writeDoubleLE(3.25, 4);
const txt = Buffer.alloc(6);
txt.fill("a");
const written = txt.write("XY", 2);
console.log(b.readFloatBE(0), b.readDoubleLE(4), written, txt.toString("utf8"));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ets-fd-"));
const p = path.join(dir, "f.bin");
const wfd = fs.openSync(p, "w");
fs.writeSync(wfd, "abcdef");
fs.closeSync(wfd);
const rfd = fs.openSync(p, "r");
const out = Buffer.alloc(3);
const n = fs.readSync(rfd, out, 0, 3, 2);
fs.closeSync(rfd);
fs.rmSync(dir, { recursive: true, force: true });
console.log("fd:", n, out.toString("utf8"));

const parsed = parseArgs({
  args: ["-v", "--out=a.txt", "file1", "--", "--literal"],
  options: { verbose: { type: "boolean", short: "v" }, out: { type: "string", short: "o" } },
  allowPositionals: true,
});
console.log(parsed.values["verbose"], parsed.values["out"], parsed.positionals.join(","));
console.log("ip:", net.isIP("127.0.0.1"), net.isIP("::1"), net.isIP("nope"), net.isIPv4("10.0.0.1"), net.isIPv6("2001:db8::1"));

const srv = net.createServer((sock) => {
  sock.on("data", (chunk) => { sock.end("eco:" + chunk); });
});
await new Promise<void>((done) => {
  srv.listen(0, "127.0.0.1", () => {
    const port = srv.address().port;
    const cli = net.connect(port, "127.0.0.1", () => { cli.write("hola"); });
    let got = "";
    cli.on("data", (d) => { got += d; });
    cli.on("close", () => { console.log("tcp:", got); srv.close(() => done()); });
  });
});
`);
  const bin = build(file, "--node", ...sanitize);
  const ran = execBin(bin, [], true);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(
    ran.stdout,
    "1.5 3.25 2 aaXYaa\nfd: 3 cde\ntrue a.txt file1,--literal\nip: 4 6 0 true true\ntcp: eco:hola\n",
  );
});

test("node:test nativo ejecuta casos y hooks", () => {
  const file = write(`import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
let ready = 0;
before(() => { ready = 1; });
describe("mat", () => {
  test("suma", () => { assert.equal(ready + 2, 3); });
  test("async", async () => { await new Promise<void>((r) => setTimeout(r, 1)); assert.equal(2 * 3, 6); });
});
after(() => { console.log("done"); });
`);
  const bin = build(file, "--node", ...sanitize);
  const ran = execBin(bin, [], true);
  assert.equal(ran.status, 0, ran.stderr);
  assert.match(ran.stdout, /ok - mat > suma/);
  assert.match(ran.stdout, /ok - mat > async/);
  assert.match(ran.stdout, /done/);
});

test("estatic:* puro (sin --node): encoding, url, perf, async, events, stream y timers sin globales implícitos", () => {
  const file = write(`import { TextEncoder, TextDecoder, atob, btoa } from "estatic:encoding";
import { URL, encodeURIComponent, decodeURIComponent } from "estatic:url";
import { performance } from "estatic:perf";
import { AbortController } from "estatic:async";
import { EventTarget, Event } from "estatic:events";
import { ReadableStream } from "estatic:stream";
import { setTimeout as schedule, queueMicrotask } from "estatic:timers";

const enc = new TextEncoder();
let dst = new Uint8Array(4);
const into = enc.encodeInto("hola mundo", dst);
const dec = new TextDecoder();
const b64 = btoa("ok");
const back = atob(b64.isOk() ? b64.value() : "");

const parsed = URL.parse("https://estatic.dev/docs?z=2&a=1");
let searchText: string = "";
if (parsed.isOk()) {
  const u = parsed.value();
  u.searchParams.sort();
  searchText = u.search;
}

const ac = new AbortController();
const target = new EventTarget();
let hits: number = 0;
target.addEventListener("tick", (_ev: Event): void => { hits = hits + 1; }, { signal: ac.signal });
target.dispatchEvent(new Event("tick"));
ac.abort("fin");
target.dispatchEvent(new Event("tick"));

const items: string[] = [];
for await (const chunk of ReadableStream.from<string>(["x", "y"])) items.push(chunk);

let micro: boolean = false;
queueMicrotask((): void => { micro = true; });
schedule((): void => {
  console.log(
    into.read,
    into.written,
    dec.decode(dst).value(),
    back.value(),
    searchText,
    decodeURIComponent(encodeURIComponent("a b/c")).value(),
    performance.now() >= 0,
    hits,
    items.join(""),
    micro,
  );
}, 5);
`);
  const bin = build(file, ...sanitize);
  const ran = execBin(bin, [], true);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, "4 4 hola ok ?a=1&z=2 a b/c true 1 xy true\n");
});

test("node:dns, node:events.once, node:fs.watch y crypto.getRandomValues", () => {
  const file = write(`import dns from "node:dns";
import { EventEmitter, once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const addr = await dns.promises.lookup("localhost");
const cbFamily = await new Promise<number>((resolve) => {
  dns.lookup("localhost", (_err, _ip, family) => resolve(family));
});

const emitter = new EventEmitter();
setTimeout(() => { emitter.emit("ready", "ok-once"); }, 5);
const got = await once<string>(emitter, "ready");

let rand = new Uint8Array(16);
crypto.getRandomValues(rand);
let nonZero = false;
for (let i = 0; i < rand.length; i++) if (rand[i] !== 0) nonZero = true;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ets-watch-"));
const targetFile = path.join(dir, "dato.txt");
fs.writeFileSync(targetFile, "v1");
const seen = await new Promise<string>((resolve) => {
  const watcher = fs.watch(targetFile, (eventType) => {
    watcher.close();
    resolve(eventType);
  });
  setTimeout(() => { fs.writeFileSync(targetFile, "v2"); }, 30);
});
fs.rmSync(dir, { recursive: true, force: true });

console.log(addr.family === 4 || addr.family === 6, cbFamily === 4 || cbFamily === 6, got[0], nonZero, seen);
`);
  const bin = build(file, "--node", ...sanitize);
  const ran = execBin(bin, [], true);
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, "true true ok-once true change\n");
});

