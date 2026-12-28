import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// --node-imports: código de Node sin cambios, con lo mismo que da Node.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-node-imports-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
let count = 0;
function write(source: string): string { const file = join(directory, `p${count++}.ts`); writeFileSync(file, source); return file; }
function run(args: string[], cwd = directory) { return spawnSync(etsc, args, { cwd, encoding: "utf8", timeout: 600000, env: { ...process.env, ESTC_ROOT: root } }); }
function build(file: string, ...flags: string[]): string {
  const binary = file.replace(/\.ts$/, ".bin"); const built = run([file, "--build", "--no-progress", "-o", file.replace(/\.ts$/, ".cpp"), "--binary", binary, ...flags]);
  assert.equal(built.status, 0, built.stderr + built.stdout); return binary;
}
const options = { cwd: tmpdir(), encoding: "utf8", timeout: 30000, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=0" } } as const;
function same(file: string, binary: string, args: string[] = []): void {
  const node = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", file, ...args], options);
  const ran = spawnSync(binary, args, options); assert.equal(ran.stdout, node.stdout, ran.stderr); assert.equal(ran.status, node.status, ran.stderr + node.stderr);
}
function rejects(source: string, pattern: RegExp, ...flags: string[]): void {
  const checked = run([write(source), "--check", "--no-progress", ...flags]); assert.notEqual(checked.status, 0); assert.match(checked.stderr + checked.stdout, pattern);
}
const node = ["--node-imports", "--exceptions"]; const sanitize = ["--cxx-flag", "-fsanitize=address,undefined", "--link-flag", "-fsanitize=address,undefined"];

for (const [name, flags] of [["ficheros", sanitize], ["ficheros", ["--release", "--tree", "--auto-ref"]], ["promesas", sanitize], ["proceso", sanitize], ["rutas", []], ["servidor", sanitize], ["json", []], ["eventos", sanitize], ["eventos", ["--release", "--tree", "--auto-ref"]], ["cripto", sanitize], ["memoria", sanitize], ["memoria", ["--release", "--tree"]], ["utilidades", sanitize], ["comprobaciones", sanitize], ["estricto", []], ["argumentos", sanitize]] as [string, string[]][]) test(`--node-imports: ${name} hace lo mismo que Node (${flags[0] ?? "sin más opciones"})`, () => {
  const file = join(directory, name + ".ts"); copyFileSync(join(root, `test/node-imports/${name}.ts`), file); same(file, build(file, ...node, ...flags));
});
test("los argumentos empiezan en process.argv[2], y readFileSync(0) lee la entrada", () => {
  const file = write(`import { readFileSync } from "node:fs";
const [, , first] = process.argv; const second = process.argv[3]; if (!second) { console.error("falta"); process.exit(2); }
console.log(first, second, process.argv.length, process.argv[4] ?? "-"); console.log(readFileSync(0, "utf8").trim()); process.exit();`);
  const binary = build(file, ...node); same(file, binary, ["uno"]);
  const read = (command: string, args: string[]) => spawnSync(command, args, { ...options, input: "hola\n" }).stdout;
  assert.equal(read(binary, ["a", "b"]), "a b 4 -\nhola\n"); assert.equal(read(process.execPath, ["--experimental-strip-types", "--no-warnings", file, "a", "b"]), "a b 4 -\nhola\n");
});
test("readline: for await, question y on(\"line\")", () => {
  for (const name of ["lineas", "lineas-eventos", "pregunta"]) {
    const file = join(directory, name + ".ts"); copyFileSync(join(root, `test/node-imports/${name}.ts`), file); const binary = build(file, ...node, ...sanitize);
    for (const input of ["a\nfin\nb\n", "ana\r\nuno\ndos"]) { const wanted = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", file], { ...options, input }); const ran = spawnSync(binary, [], { ...options, input }); assert.equal(ran.stdout, wanted.stdout, ran.stderr); assert.equal(ran.status, wanted.status, ran.stderr); }
  }
});
test("un oyente que espera otro tipo lo dice al ejecutar", () => {
  const ran = spawnSync(build(write('import { EventEmitter } from "node:events"; const e = new EventEmitter(); e.on("x", (n: number) => { console.log(n); }); e.emit("x", "texto");'), ...node), [], options);
  assert.equal(ran.status, 1); assert.match(ran.stderr, /El evento 'x' lleva en el argumento 1 un valor que no encaja/);
});
test("lo que nadie captura termina el programa con el mensaje de Node", () => {
  const ran = spawnSync(build(write('import fs from "node:fs"; console.log("antes"); fs.readFileSync("/no/existe", "utf8");'), ...node), [], options);
  assert.equal(ran.stdout, "antes\n"); assert.match(ran.stderr, /ENOENT: no such file or directory, open '\/no\/existe'/); assert.equal(ran.status, 1);
});
test("sin --exceptions las funciones de fs devuelven Result", () => {
  const ran = spawnSync(build(write(`import fs, { readFileSync } from "node:fs"; import path from "path"; import { platform } from "node:os";
const text = readFileSync("/no/existe"); if (!text.isOk()) console.log("mal"); console.log(fs.existsSync("/"), path.join("a", "b"), platform().length > 0, process.env.NO_ESTA ?? "nada");`), "--node-imports"), [], options);
  assert.equal(ran.stdout, "mal\ntrue a/b true nada\n", ran.stderr); assert.equal(ran.status, 0);
});
test("sin la opción nada cambia, y el error la menciona", () => {
  rejects('import { readFileSync } from "node:fs";\nprint(1);', /E2101[^]*node:fs[^]*--node-imports/); rejects('import path from "path";\nprint(1);', /E2101[^]*--node-imports/);
  rejects("print(process.argv.length);", /process/); assert.doesNotMatch(run([write('import x from "libreria";\nprint(1);'), "--check", "--no-progress"]).stderr, /--node-imports/);
});
test("lo que no hay en Estatic se dice por su nombre", () => {
  rejects('import zlib from "node:zlib";\nconsole.log(1);', /E2112[^]*node:zlib/, ...node); rejects('import vm from "node:vm";\nconsole.log(1);', /E2112[^]*vm/, ...node); rejects('import { createCipheriv } from "node:crypto";\nconsole.log(1);', /no exporta 'createCipheriv'/, ...node); rejects('import { EventEmitter } from "events";\nconsole.log(1);', /E2112[^]*--exceptions/, "--node-imports");
  rejects('import net from "node:net";\nconsole.log(1);', /E2112[^]*estatic:net/, ...node); rejects('import { fileURLToPath } from "node:url";\nconsole.log(fileURLToPath("file:///a"));', /E2112[^]*--exceptions/, "--node-imports");
  rejects('import { createReadStream } from "node:fs";\nconsole.log(1);', /'node:fs' no exporta 'createReadStream'/, ...node); rejects('import fs from "node:fs";\nfs.watch("/");', /no exporta 'watch'/, ...node);
});
test("un Buffer no se confunde con un string", () => {
  rejects('import { readFileSync } from "node:fs";\nconst text: string = readFileSync("/etc/hosts");', /se esperaba 'string' y se encontró 'Buffer'/, ...node);
  rejects('import { readFileSync } from "node:fs";\nreadFileSync("/etc/hosts", "utf16le");', /Ninguna firma compatible/, ...node);
});
test("los nombres del programa ganan a las globales de Node", () => {
  const file = write('class HttpError extends Error { code: number; constructor(code: number) { super("http"); this.code = code; } }\nfunction show(process: string[]): number { return process.length; }\nconsole.log(show(["a"])); const Buffer = "mío"; console.log(Buffer);\ntry { throw new HttpError(404); } catch (e) { if (e instanceof HttpError) console.log(e.code + 1); }\nexport {};');
  same(file, build(file, ...node));
});
test("comparar un T | undefined con un valor, y elegir sobrecarga por los campos de un literal", () => {
  const file = write(`function find(n: number): string | undefined { return n > 0 ? "x" : undefined; }
interface A { deep?: boolean } interface B { typed: boolean; deep?: boolean } interface C { env: Record<string, string>; text: string }
function open(o: A): string; function open(o: B): string; function open(o: C): string; function open(o: A | B | C): string { return "o"; }
console.log(find(1) === "x", find(0) === "x", find(1) !== "x", find(0) !== "x", "x" === find(1)); if (find(1) === "x") console.log("sí"); console.log(open({ typed: true, deep: true }), open({ deep: true }), open({ env: { a: "1" }, text: "t" }));`);
  same(file, build(file));
});
test("un callback que guarda un método de un objeto compartido no usa memoria de una función terminada", () => {
  const ran = spawnSync(build(write(`class Bus { list: ((text: string) => void)[] = []; ends: (() => void)[] = []; on(event: "data", go: (text: string) => void): void { this.list.push(go); } on(event: "end", go: () => void): void { this.ends.push(go); } relay(go: () => void): void { this.on("end", go); }
  fire(): void { for (const go of this.list) go("un trozo largo que va al heap;"); for (const go of this.ends) go(); } }
function register(bus: rc<Bus>): void { let all = ""; let ends = 0; bus.on("data", (text) => { all += text; }); bus.on("data", (text) => { all += text; }); bus.on("end", () => { console.log(all.length); }); bus.relay(() => { ends++; console.log(ends); }); }
const bus: rc<Bus> = new Bus(); register(bus); bus.fire(); bus.fire();`), ...sanitize), [], options);
  assert.equal(ran.stdout, "60\n1\n120\n2\n", ran.stderr); assert.equal(ran.status, 0, ran.stderr);
});
test("nodeImports en estatic.config.json: cada librería con su modo", () => {
  const base = join(directory, "proyecto"); const put = (file: string, text: string): void => { mkdirSync(dirname(join(base, file)), { recursive: true }); writeFileSync(join(base, file), text); };
  put("estatic.config.json", JSON.stringify({ aliases: { lib: "lib/src" } }));
  mkdirSync(join(base, "lib/src"), { recursive: true }); put("lib/src/estatic.config.json", JSON.stringify({ compiler: { nodeImports: true, exceptions: true } }));
  put("lib/src/leer.ts", 'import { readFileSync } from "node:fs"; export function read(path: string): string { return readFileSync(path, "utf8"); }');
  put("main.ts", 'import { read } from "lib/leer"; const r = read("/no/existe"); if (!r.isOk()) print(r.error().message);');
  const built = run(["build", "main.ts", "--config", "estatic.config.json", "--binary", "main.bin", "--no-progress"], base); assert.equal(built.status, 0, built.stderr + built.stdout);
  assert.equal(spawnSync(join(base, "main.bin"), [], options).stdout, "ENOENT: no such file or directory, open '/no/existe'\n");
  put("main.ts", 'import { read } from "lib/leer"; import fs from "node:fs"; print(1);'); assert.match(run(["main.ts", "--config", "estatic.config.json", "--check", "--no-progress"], base).stderr, /E2101[^]*--node-imports/);
  put("estatic.config.json", JSON.stringify({ aliases: { lib: "lib/src" }, compiler: { nodeImports: true, exceptions: true } })); assert.equal(run(["main.ts", "--config", "estatic.config.json", "--check", "--no-progress"], base).status, 0);
});
test("readdirSync recursivo no entra en bucle con enlaces simbólicos cíclicos", () => {
  const file = write(`import fs from "node:fs"; import * as path from "node:path"; import { tmpdir } from "node:os";
const root = fs.mkdtempSync(path.join(tmpdir(), "ets-loop-"));
const sub = path.join(root, "sub");
fs.mkdirSync(sub);
fs.writeFileSync(path.join(sub, "f.txt"), "ok");
fs.symlinkSync(root, path.join(sub, "bucle"));
console.log(fs.readdirSync(sub, { recursive: true }).sort().join(","));
console.log(fs.readdirSync(sub, { recursive: true, withFileTypes: true }).map((e) => e.name + ":" + e.isSymbolicLink() + ":" + e.isDirectory()).sort().join(","));
fs.rmSync(root, { recursive: true, force: true });`);
  const binary = build(file, ...node, ...sanitize);
  const ran = spawnSync(binary, [], { ...options, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=1" } });
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, "bucle,f.txt\nbucle:true:false,f.txt:false:false\n");
});
test("ChildProcess sin fugas en LSan cuando los listeners capturan el propio hijo", () => {
  const file = write(`import { spawn } from "node:child_process";
let closed = 0;
function launch(): void {
  const c = spawn("/bin/true", []);
  c.stdout.on("data", (_chunk) => { c.stdin.end(); });
  c.on("exit", (code) => { if (code === 0) c.stdin.end(); });
  c.on("close", (_code) => { c.stdin.end(); closed++; if (closed === 5) console.log("ok", closed); });
}
for (let i = 0; i < 5; i++) launch();`);
  const binary = build(file, "--node", ...sanitize);
  const ran = spawnSync(binary, [], { ...options, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=1" } });
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, "ok 5\n");
});
test("readline sin fugas en LSan cuando on('line') captura y cierra rl", () => {
  const file = write(`import readline from "node:readline";
const rl = readline.createInterface({ input: process.stdin });
const seen: string[] = [];
rl.on("line", (line) => { seen.push(line); if (line === "fin") rl.close(); });
rl.on("close", () => { console.log(seen.join(",")); });`);
  const binary = build(file, "--node", ...sanitize);
  const ran = spawnSync(binary, [], { ...options, input: "uno\nfin\ndos\n", env: { ...process.env, ASAN_OPTIONS: "detect_leaks=1" } });
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, "uno,fin\n");
});
test("node:http cierra limpio sin fugas en LSan, admite cuerpos grandes y muchas conexiones, y libera handlers abandonados", () => {
  const file = write(`import http from "node:http"; import { spawn } from "node:child_process";
import type { IncomingMessage, ServerResponse } from "node:http"; interface AddressInfo { address: string; family: string; port: number }
const server = http.createServer((req: IncomingMessage, res: ServerResponse) => {
  if (req.url === "/abandona") return;
  if (req.url === "/fin") { res.end("bye"); server.close(() => { console.log("cerrado"); }); return; }
  let size = 0; req.on("data", (part: string) => { size += part.length; }); req.on("end", () => { res.end("n" + size); });
});
server.listen(0, "127.0.0.1", () => {
  const port = (server.address() as AddressInfo).port;
  const script = \`
    const net = require("node:net");
    const ask = (text) => new Promise((done) => { let all = ""; const s = net.connect(\${port}, "127.0.0.1", () => s.write(text)); s.on("data", (d) => { all += d; }); s.on("close", () => done(all.split("\\\\r\\\\n")[0] + " " + all.split("\\\\r\\\\n").pop())); });
    (async () => {
      const body = "a".repeat(2000000); console.log("largo:", await ask("POST /big HTTP/1.1\\\\r\\\\nHost: h\\\\r\\\\nConnection: close\\\\r\\\\nContent-Length: 2000000\\\\r\\\\n\\\\r\\\\n" + body));
      console.log("trozos:", await ask("POST /big HTTP/1.1\\\\r\\\\nHost: h\\\\r\\\\nConnection: close\\\\r\\\\nTransfer-Encoding: chunked\\\\r\\\\n\\\\r\\\\n1e8480\\\\r\\\\n" + body + "\\\\r\\\\n0\\\\r\\\\n\\\\r\\\\n"));
      const idle = []; for (let k = 0; k < 150; k++) idle.push(await new Promise((r) => { const s = net.connect(\${port}, "127.0.0.1", () => r(s)); }));
      console.log("con 150 abiertas:", await ask("GET /otra HTTP/1.1\\\\r\\\\nHost: h\\\\r\\\\nConnection: close\\\\r\\\\n\\\\r\\\\n")); for (const s of idle) s.destroy();
      await new Promise((done) => { const s = net.connect(\${port}, "127.0.0.1", () => { s.write("GET /abandona HTTP/1.1\\\\r\\\\nHost: h\\\\r\\\\n\\\\r\\\\n"); setTimeout(() => { s.destroy(); setTimeout(done, 120); }, 40); }); });
      const slow = net.connect(\${port}, "127.0.0.1", () => { slow.write("GET /parcial HTTP/1.1\\\\r\\\\n"); });
      await new Promise((r) => setTimeout(r, 40));
      console.log("fin:", await ask("GET /fin HTTP/1.1\\\\r\\\\nHost: h\\\\r\\\\n\\\\r\\\\n"));
      slow.destroy();
    })();\`;
  const client = spawn("node", ["-e", script]); let out = "";
  client.stdout.on("data", (d) => { out += d; });
  client.on("close", (_code) => { console.log(out.trim()); });
});`);
  const binary = build(file, ...node, ...sanitize);
  const ran = spawnSync(binary, [], { ...options, timeout: 15000, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=1" } });
  assert.equal(ran.status, 0, ran.stderr);
  assert.match(ran.stdout, /largo: HTTP\/1\.1 200 OK n2000000/);
  assert.match(ran.stdout, /trozos: HTTP\/1\.1 200 OK n2000000/);
  assert.match(ran.stdout, /con 150 abiertas: HTTP\/1\.1 200 OK n0/);
  assert.match(ran.stdout, /fin: HTTP\/1\.1 200 OK/);
  assert.match(ran.stdout, /cerrado/);
});
test("node:buffer paridad ampliada (alloc, subarray, read/write enteros, indexOf, compare, copy, isBuffer)", () => {
  const file = write(`import { Buffer } from "node:buffer";
const z = Buffer.alloc(4);
const f = Buffer.alloc(5, "ab");
const u = Buffer.allocUnsafe(3);
console.log(z.toString("hex"), f.toString("utf8"), u.length, Buffer.isBuffer(z), Buffer.isBuffer("no"), Buffer.byteLength(f));
const b = Buffer.from([0x12, 0x34, 0x56, 0x78, 0xfe, 0x01]);
console.log(b.at(0), b.at(-1), b.at(99) ?? -1, b.subarray(1, 4).toString("hex"), b.slice(-2).toString("hex"));
console.log(b.readUInt8(0), b.readInt8(4), b.readUInt16BE(0), b.readUInt16LE(0), b.readInt16BE(4), b.readUInt32BE(0), b.readUInt32LE(0), b.readInt32BE(0));
const w = Buffer.alloc(8);
w.writeUInt8(0xaa, 0); w.writeUInt16BE(0x1234, 1); w.writeUInt16LE(0x5678, 3); w.writeUInt32BE(0x010203, 4);
console.log(w.toString("hex"));
const dst = Buffer.alloc(6, 0x2e);
const copied = Buffer.from("hola").copy(dst, 1, 0, 3);
console.log(copied, dst.toString("utf8"));
const hay = Buffer.from("abracadabra");
console.log(hay.indexOf("cad"), hay.indexOf(97, 1), hay.includes("bra"), hay.includes("zzz"), Buffer.from("a").compare(Buffer.from("b")), Buffer.from("b").compare(Buffer.from("b")));`);
  const binary = build(file, ...node, ...sanitize);
  const wanted = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", file], options);
  const ran = spawnSync(binary, [], { ...options, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=1" } });
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, wanted.stdout, ran.stderr);
});
