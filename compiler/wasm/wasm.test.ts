import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-wasm-"));
before(async () => {
  if (etsc === "") etsc = await buildNativeCompiler();
});
after(() => rmSync(directory, { recursive: true, force: true }));

let count = 0;
function write(source: string, name?: string): string {
  const file = join(directory, name ?? `w${count++}.ts`);
  writeFileSync(file, source);
  return file;
}

function runEtsc(args: string[], cwd = directory) {
  return spawnSync(etsc, args, {
    cwd,
    encoding: "utf8",
    timeout: 600000,
    env: { ...process.env, ESTC_ROOT: root },
  });
}

function buildWasm(source: string, extraFlags: string[] = []) {
  const file = write(source);
  const wasm = file.replace(/\.ts$/, ".wasm");
  const glue = file.replace(/\.ts$/, ".mjs");
  const built = runEtsc(["build", file, "--target", "wasm", "--no-progress", "-o", wasm, ...extraFlags]);
  return { file, wasm, glue, built };
}

function compileAndRun(source: string, extraFlags: string[] = []) {
  const { wasm, glue, built } = buildWasm(source, extraFlags);
  assert.equal(built.status, 0, built.stderr + built.stdout);
  assert.ok(existsSync(wasm), "debe generar .wasm");
  assert.ok(existsSync(glue), "debe generar .mjs");
  // Verificar cabecera mágica WebAssembly (\0asm v1)
  const bytes = readFileSync(wasm);
  assert.equal(bytes[0], 0x00);
  assert.equal(bytes[1], 0x61);
  assert.equal(bytes[2], 0x73);
  assert.equal(bytes[3], 0x6d);
  assert.equal(bytes[4], 0x01);
  const ran = spawnSync(process.execPath, [glue], { encoding: "utf8", timeout: 30000 });
  return { wasm, glue, bytes, output: ran.stdout, errors: ran.stderr, status: ran.status };
}

test("wasm: aritmética básica, tipos numéricos y bitwise", () => {
  const ran = compileAndRun(`
    const a: number = 10.5;
    const b: number = -2.25;
    print(a + b);
    print(17 % 5);
    print(2 ** 10);
    const x: i32 = 42 as i32;
    const y: i32 = -7 as i32;
    print(x + y);
    print(x / y);
    const big: i64 = 9000000000000 as i64;
    const big2: i64 = big * (2 as i64) + (7 as i64);
    print(big2);
    const f: f32 = 1.5 as f32;
    print(f + (2.5 as f32));
    print((0xff & 0x0f));
    print((1 << 5));
    print((-1 >>> 24));
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(ran.output, "8.25\n2\n1024\n35\n-6\n18000000000007\n4\n15\n32\n255\n");
});

test("wasm: control de flujo, bucles, switch y recursión", () => {
  const ran = compileAndRun(`
    function fib(n: number): number {
      if (n <= 1) return n;
      return fib(n - 1) + fib(n - 2);
    }
    function classify(n: number): string {
      switch (n) {
        case 0: return "cero";
        case 1: return "uno";
        default: return "otro";
      }
    }
    let sum: number = 0;
    for (let i: number = 1; i <= 10; i = i + 1) {
      if (i == 5) continue;
      if (i == 9) break;
      sum = sum + i;
    }
    print(fib(10));
    print(classify(0) + "," + classify(1) + "," + classify(7));
    print(sum);
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(ran.output, "55\ncero,uno,otro\n31\n");
});

test("wasm: strings, UTF-8 y métodos de cadena", () => {
  const ran = compileAndRun(`
    const s: string = "Hola, Estatic!";
    print(s.length);
    print(s.slice(6, 13));
    print(s.indexOf("Estatic"));
    print(s.indexOf("xyz"));
    print(s.includes("Hola"));
    print(s.startsWith("Hola"));
    print(s.startsWith("Estatic"));
    print(s.charAt(0));
    print(s.charCodeAt(0));
    print(s == "Hola, Estatic!");
    print(s != "otro");
    const utf8: string = "café 🚀";
    print(utf8);
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(ran.output, "14\nEstatic\n6\n-1\ntrue\ntrue\nfalse\nH\n72\ntrue\ntrue\ncafé 🚀\n");
});

test("wasm: clases, métodos, mutación de this y globales", () => {
  const ran = compileAndRun(`
    let counter: number = 100;
    class Point {
      x: number;
      y: number;
      constructor(x: number, y: number) {
        this.x = x;
        this.y = y;
      }
      moveBy(dx: number, dy: number): void {
        this.x = this.x + dx;
        this.y = this.y + dy;
      }
      sum(): number {
        return this.x + this.y;
      }
    }
    const p: Point = new Point(3, 4);
    p.moveBy(10, -2);
    counter = counter + p.sum();
    print(p.x);
    print(p.y);
    print(counter);
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(ran.output, "13\n2\n115\n");
});

test("wasm: arrays, push, pop, for-of, spread y bounds check", () => {
  const ran = compileAndRun(`
    let a: number[] = [10, 20, 30];
    a.push(40);
    a[1] = 25;
    let total: number = 0;
    for (const v of a) {
      total = total + v;
    }
    const b: number[] = [1, ...a, 99];
    const last = a.pop();
    print(total);
    print(b.length);
    print(b[0] + b[5]);
    print(a.length);
    print(last ?? -1);
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(ran.output, "105\n6\n100\n3\n40\n");

  // Out of bounds debe disparar trap (unreachable) en WebAssembly
  const oob = compileAndRun(`
    const arr: number[] = [1, 2, 3];
    const i: number = 10;
    print(arr[i]);
  `);
  assert.notEqual(oob.status, 0);
  assert.match(oob.errors, /RuntimeError|unreachable/i);
});

test("wasm: Optional y Result", () => {
  const ran = compileAndRun(`
    function find(flag: boolean): Optional<number> {
      return flag ? optionalSome<number>(77) : optionalNone<number>();
    }
    function safeDiv(a: number, b: number): Result<number, string> {
      if (b == 0) return resultErr<number, string>("div0");
      return resultOk<number, string>(a / b);
    }
    const o1: Optional<number> = find(true);
    const o2: Optional<number> = find(false);
    print(o1.isPresent());
    print(o2.isEmpty());
    print(o1.valueOr(0));
    print(o2.valueOr(-1));
    const r1: Result<number, string> = safeDiv(20, 4);
    const r2: Result<number, string> = safeDiv(20, 0);
    print(r1.isOk());
    print(!r2.isOk());
    print(r1.value());
    print(r2.error());
    print(r1.valueOr(-1));
    print(r2.valueOr(-1));
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(ran.output, "true\ntrue\n77\n-1\ntrue\ntrue\n5\ndiv0\n5\n-1\n");
});

test("wasm: closures con capturas (value, shared cell, self) y call_indirect", () => {
  const ran = compileAndRun(`
    function apply(x: number, f: (n: number) => number): number {
      return f(x);
    }
    function makeAdder(base: number): (n: number) => number {
      return (n: number): number => base + n;
    }
    function makeCounter(start: number): () => number {
      let c: number = start;
      return (): number => {
        c = c + 1;
        return c;
      };
    }
    function makeRec(base: number): (n: number) => number {
      const f = (n: number): number => n <= 0 ? base : 1 + f(n - 1);
      return f;
    }
    const add5 = makeAdder(5);
    const add10 = makeAdder(10);
    const cnt = makeCounter(10);
    const rec = makeRec(2);
    print(apply(3, add5));
    print(apply(3, add10));
    print(apply(4, (k: number): number => k * k));
    print(cnt());
    print(cnt());
    print(cnt());
    print(rec(10));
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(ran.output, "8\n13\n16\n11\n12\n13\n12\n");
});

test("wasm: Math, ref<T>, ptr<T> y rc<T>", () => {
  const ran = compileAndRun(`
    function inc(x: ref<number>): void {
      x = x + 1;
    }
    class Box {
      v: number;
      constructor(v: number) { this.v = v; }
    }
    let v: number = 9;
    inc(v);
    print(v);
    const shared: rc<Box> = new Box(42);
    print(shared.v);
    print(Math.floor(3.9));
    print(Math.ceil(3.1));
    print(Math.sqrt(81));
    print(Math.min(7, 2));
    print(Math.max(7, 2));
    print(Math.abs(-12));
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(ran.output, "10\n42\n3\n4\n9\n2\n7\n12\n");
});

test("wasm: interoperabilidad JS desde .mjs (loadWasm con ruta y con Uint8Array)", async () => {
  const { wasm, glue, built } = buildWasm(`
    export function add(a: number, b: number): number { return a + b; }
    export function greet(name: string): string { return "Hola, " + name + "!"; }
    export function isEven(n: i32): boolean { return (n % (2 as i32)) == (0 as i32); }
    export function mul64(a: i64, b: i64): i64 { return a * b; }
  `);
  assert.equal(built.status, 0, built.stderr + built.stdout);
  const mod = await import(pathToFileURL(glue).href);
  const api = await mod.loadWasm();
  assert.equal(api.add(19, 23), 42);
  assert.equal(api.greet("WebAssembly"), "Hola, WebAssembly!");
  assert.equal(api.isEven(4), true);
  assert.equal(api.isEven(5), false);
  assert.equal(api.mul64(1000000n, 2000000n), 2000000000000n);

  // También funciona pasando un Uint8Array en memoria (como en navegador)
  const rawBytes = new Uint8Array(readFileSync(wasm));
  const apiMem = await mod.loadWasm(rawBytes);
  assert.equal(apiMem.add(2, 3), 5);
  assert.equal(apiMem.greet("Browser"), "Hola, Browser!");
});

test("wasm: etsc run --target wasm y configuración en estatic.config.json", () => {
  const file = write(`print("hola desde run wasm");\n`, "run_demo.ts");
  const ran = runEtsc(["run", file, "--target", "wasm", "--no-progress"]);
  assert.equal(ran.status, 0, ran.stderr + ran.stdout);
  assert.equal(ran.stdout, "hola desde run wasm\n");

  const projDir = mkdtempSync(join(directory, "cfg-"));
  writeFileSync(join(projDir, "estatic.config.json"), JSON.stringify({ compiler: { target: "wasm" } }));
  const entry = join(projDir, "app.ts");
  writeFileSync(entry, `print("desde config wasm");\n`);
  const cfgRun = runEtsc(["run", entry, "--no-progress"], projDir);
  assert.equal(cfgRun.status, 0, cfgRun.stderr + cfgRun.stdout);
  assert.equal(cfgRun.stdout, "desde config wasm\n");
});

test("wasm: diagnóstico claro WASM_UNSUPPORTED para async/await", () => {
  const { built } = buildWasm(`
    async function f(): Promise<number> { return 1; }
    f();
  `);
  assert.notEqual(built.status, 0);
  assert.match(built.stderr + built.stdout, /WASM_UNSUPPORTED|async\/await/);
});
