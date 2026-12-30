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

test("wasm Fase 5: async/await básico y top-level await", () => {
  const ran = compileAndRun(`
    async function doble(x: number): Promise<number> {
      return x * 2;
    }
    const res: number = await doble(21);
    print(res);
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(ran.output, "42\n");
});

test("wasm Fase 3: strings avanzados, Number/parseInt/parseFloat y JSON.stringify", () => {
  const ran = compileAndRun(`
    const raw: string = "  Hola, Mundo!  ";
    const t: string = raw.trim();
    print(t);
    print(raw.trimStart());
    print(raw.trimEnd());
    print(t.toLowerCase());
    print(t.toUpperCase());
    print(t.endsWith("!"));
    print(t.endsWith("Hola"));
    print("banana".lastIndexOf("na"));
    print("ab".repeat(3));
    print("5".padStart(3, "0"));
    print("5".padEnd(3, "."));
    print(t.replace("Mundo", "Wasm"));
    print("a-b-c".replaceAll("-", "_"));
    const parts: string[] = "uno,dos,tres".split(",");
    print(parts.length);
    print(parts.join(" | "));
    print(Number("42.5") + 0.5);
    print(parseInt("123", 10));
    print(parseFloat("3.25"));
    print(isNaN(0 / 0));
    print(isFinite(100));
    print(JSON.stringify("hola\\"wasm\\n"));
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(
    ran.output,
    "Hola, Mundo!\nHola, Mundo!  \n  Hola, Mundo!\nhola, mundo!\nHOLA, MUNDO!\ntrue\nfalse\n4\nababab\n005\n5..\nHola, Wasm!\na_b_c\n3\nuno | dos | tres\n43\n123\n3.25\ntrue\ntrue\n\"hola\\\"wasm\\n\"\n",
  );
});

test("wasm Fase 3: Array avanzado y orden superior (slice, concat, reverse, shift, unshift, map, filter, find, reduce)", () => {
  const ran = compileAndRun(`
    let a: number[] = [3, 1, 4, 1, 5];
    print(a.includes(4));
    print(a.includes(9));
    print(a.indexOf(4));
    print(a.slice(1, 4).join(","));
    print(a.concat([9, 2]).join(","));
    a.reverse();
    print(a.join(","));
    const first = a.shift();
    print(first ?? -1);
    a.unshift(10, 20);
    print(a.join(","));

    const factor: number = 3;
    const nums: number[] = [1, 2, 3, 4, 5];
    const scaled: number[] = nums.map((x: number): number => x * factor);
    const big: number[] = scaled.filter((x: number): boolean => x >= 9);
    const found = nums.find((x: number): boolean => x > 3);
    const hasEven: boolean = nums.some((x: number): boolean => (x % 2) == 0);
    const allPos: boolean = nums.every((x: number): boolean => x > 0);
    const sum: number = nums.reduce((acc: number, x: number): number => acc + x, 100);
    let sideSum: number = 0;
    nums.forEach((x: number): void => { sideSum = sideSum + x; });
    print(scaled.join(","));
    print(big.join(","));
    print(found ?? -1);
    print(hasEven);
    print(allPos);
    print(sum);
    print(sideSum);
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(
    ran.output,
    "true\nfalse\n2\n1,4,1\n3,1,4,1,5,9,2\n5,1,4,1,3\n5\n10,20,1,4,1,3\n3,6,9,12,15\n9,12,15\n4\ntrue\ntrue\n115\n15\n",
  );
});

test("wasm Fase 3: Map<K, V> y Set<T> (set/get/has/delete/clear/keys/values/crecimiento/for-of)", () => {
  const ran = compileAndRun(`
    const m = new Map<string, number>();
    m.set("a", 10);
    m.set("b", 20);
    m.set("c", 30);
    m.set("d", 40);
    m.set("e", 50);
    m.set("b", 25);
    print(m.size);
    print(m.has("b"));
    print(m.has("z"));
    print(m.get("b") ?? -1);
    print(m.get("z") ?? -1);
    print(m.delete("c"));
    print(m.delete("z"));
    print(m.size);
    print(m.keys().join(","));
    print(m.values().join(","));
    m.clear();
    print(m.size);

    const s = new Set<number>();
    s.add(10);
    s.add(20);
    s.add(10);
    s.add(30);
    print(s.size);
    print(s.has(20));
    print(s.delete(20));
    print(s.size);
    let total: number = 0;
    for (const v of s) total = total + v;
    print(total);
    s.clear();
    print(s.size);
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(
    ran.output,
    "5\ntrue\nfalse\n25\n-1\ntrue\nfalse\n4\na,b,d,e\n10,25,40,50\n0\n3\ntrue\ntrue\n2\n40\n0\n",
  );
});

test("wasm Fase 3: interfaces con despacho dinámico (interfaceCall) y Math avanzado", () => {
  const ran = compileAndRun(`
    interface Shape {
      area(): number;
      label(): string;
    }
    class Rect implements Shape {
      w: number;
      h: number;
      constructor(w: number, h: number) { this.w = w; this.h = h; }
      area(): number { return this.w * this.h; }
      label(): string { return "rect"; }
    }
    class Circle implements Shape {
      r: number;
      constructor(r: number) { this.r = r; }
      area(): number { return 3 * this.r * this.r; }
      label(): string { return "circle"; }
    }
    function totalArea(shapes: Shape[]): number {
      let total: number = 0;
      for (const sh of shapes) {
        print(sh.label() + ":" + String(sh.area()));
        total = total + sh.area();
      }
      return total;
    }
    const shapes: Shape[] = [new Rect(3, 4), new Circle(2), new Rect(5, 2)];
    print(totalArea(shapes));
    print(Math.sign(-7));
    print(Math.sign(0));
    print(Math.sign(9));
    print(Math.cbrt(27));
    print(Math.log2(1024));
    print(Math.log10(1000));
    print(Math.hypot(3, 4));
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(
    ran.output,
    "rect:12\ncircle:12\nrect:10\n34\n-1\n0\n1\n3\n10\n3\n5\n",
  );
});

test("wasm Fase 4: herencia de clases (--inheritance --ref-objects), super, override, abstract e instanceof", () => {
  const ran = compileAndRun(`
    abstract class Animal {
      name: string;
      constructor(name: string) { this.name = name; }
      abstract sound(): string;
      describe(): string { return this.name + ":" + this.sound(); }
    }
    class Dog extends Animal {
      breed: string;
      constructor(name: string, breed: string) { super(name); this.breed = breed; }
      override sound(): string { return "woof"; }
    }
    class Puppy extends Dog {
      months: number;
      constructor(name: string, breed: string, months: number) { super(name, breed); this.months = months; }
      override sound(): string { return "yip"; }
    }
    class Cat extends Animal {
      constructor(name: string) { super(name); }
      override sound(): string { return "meow"; }
    }
    function hear(a: Animal): string {
      return a.describe();
    }
    const d = new Dog("Rex", "shepherd");
    const p = new Puppy("Toby", "beagle", 4);
    const c = new Cat("Mimi");
    const zoo: Animal[] = [d, p, c];
    for (const a of zoo) {
      print(hear(a));
    }
    const a1: Animal = p;
    const a2: Animal = c;
    print(a1 instanceof Animal);
    print(a1 instanceof Dog);
    print(a1 instanceof Puppy);
    print(a1 instanceof Cat);
    print(a2 instanceof Dog);
    print(a2 instanceof Cat);
  `, ["--inheritance", "--ref-objects"]);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(
    ran.output,
    "Rex:woof\nToby:yip\nMimi:meow\ntrue\ntrue\ntrue\nfalse\nfalse\ntrue\n",
  );
});

test("wasm Fase 4: excepciones (--exceptions): try/catch/finally, desenrollado entre frames y re-throw", () => {
  const ran = compileAndRun(`
    let log: string[] = [];
    function inner(x: number): number {
      if (x < 0) throw new Error("negativo");
      return x * 2;
    }
    function middle(x: number): number {
      try {
        return inner(x);
      } finally {
        log.push("mid-fin");
      }
    }
    try {
      print(middle(5));
      print(middle(-1));
      print(999);
    } catch (e) {
      log.push("catch:" + e.name + ":" + e.message);
    } finally {
      log.push("outer-fin");
    }
    // Re-throw desde catch anidado
    try {
      try {
        throw new Error("boom");
      } catch (e1) {
        log.push("inner:" + e1.message);
        throw e1;
      } finally {
        log.push("inner-fin");
      }
    } catch (e2) {
      log.push("rethrow:" + e2.message);
    }
    print(log.join("|"));
  `, ["--exceptions"]);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(
    ran.output,
    "10\nmid-fin|mid-fin|catch:Error:negativo|outer-fin|inner:boom|inner-fin|rethrow:boom\n",
  );
});

test("wasm Fase 4: excepción no capturada (--exceptions) termina con código distinto de cero", () => {
  const ran = compileAndRun(`
    function fail(): void {
      throw new Error("fatal");
    }
    fail();
  `, ["--exceptions"]);
  assert.notEqual(ran.status, 0);
  assert.ok(ran.errors.includes("Uncaught Error"));
});

test("wasm Fase 4: estatic:json (JSON.parse dinámico JsonValue, JSON.parse<T> tipado, errores y JSON.stringify)", () => {
  const ran = compileAndRun(`
    import JSON, {
      objectGet, objectKeys, arrayGet, arrayLength,
      asString, asNumber, asBool,
      isObject, isArray, isString, isNumber, isBool, isNull, escape,
    } from "estatic:json";

    const raw = '{"nombre":"Ana","edad":30,"activo":true,"nada":null,"tags":["a","b"]}';
    const r = JSON.parse(raw);
    print(r.isOk());
    if (r.isOk()) {
      const v = r.value();
      print(isObject(v));
      print(asString(objectGet(v, "nombre")));
      print(asNumber(objectGet(v, "edad")));
      print(asBool(objectGet(v, "activo")));
      print(isNull(objectGet(v, "nada")));
      print(isString(objectGet(v, "nombre")));
      print(isNumber(objectGet(v, "edad")));
      print(isBool(objectGet(v, "activo")));
      print(isArray(objectGet(v, "tags")));
      print(arrayLength(objectGet(v, "tags")));
      print(asString(arrayGet(objectGet(v, "tags"), 1)));
      print(objectKeys(v).join(","));
    }
    print(escape('a"b'));

    const badText: string = "{" + "mal";
    const bad = JSON.parse(badText);
    print(bad.isOk());
    if (!bad.isOk()) {
      print(bad.error().name);
    }

    class Profile {
      name: string;
      scores: number[];
      note?: string;
      constructor(name: string, scores: number[], note?: string) {
        this.name = name;
        this.scores = scores;
        this.note = note;
      }
    }
    const typed = JSON.parse<Profile>('{"name":"Luis","scores":[10,20,30]}');
    print(typed.isOk());
    if (typed.isOk()) {
      const u = typed.value();
      print(u.name + ":" + String(u.scores.length) + ":" + String(u.scores[2]) + ":" + (u.note ?? "none"));
      print(JSON.stringify(u));
    }
    const missingText: string = '{"name":' + '"Solo"}';
    const missing = JSON.parse<Profile>(missingText);
    print(missing.isOk());
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(
    ran.output,
    "true\ntrue\nAna\n30\ntrue\ntrue\ntrue\ntrue\ntrue\ntrue\n2\nb\nnombre,edad,activo,nada,tags\na\\\"b\nfalse\nSyntaxError\ntrue\nLuis:3:30:none\n{\"name\":\"Luis\",\"scores\":[10,20,30],\"note\":null}\nfalse\n",
  );
});

test("wasm Fase 4: estatic:regexp y literales /re/flags (exec, test, replace, split, match, matchAll, search)", () => {
  const ran = compileAndRun(`
    import RegExp from "estatic:regexp";
    const fecha = new RegExp("(\\\\d{4})-(\\\\d{2})-(\\\\d{2})");
    const m = fecha.exec("hoy es 2024-01-15, fin");
    if (m !== undefined) {
      print(m[0] + "|" + m[1] + "|" + m[2] + "|" + m[3] + "|" + String(fecha.lastMatchIndex));
    }
    print(fecha.test("sin fecha"));
    print(/^a+b$/i.test("AAAb"));
    print(/x/.source + ":" + /x/gi.flags);

    const g = /\\d+/g;
    const r1 = g.exec("a1b22c333");
    const r2 = g.exec("a1b22c333");
    if (r1 !== undefined && r2 !== undefined) {
      print(r1[0] + "," + r2[0] + "," + String(g.lastIndex));
    }

    print("a1b22c333".replace(/\\d+/g, "#"));
    print("a1b22".replace(/\\d+/, "#"));
    print("x-y".replace(/(\\w)-(\\w)/, "$2-$1"));
    print("a, b;c ,d".split(/\\s*[,;]\\s*/).join("|"));
    print("aaa".replaceAll(/a/g, "b"));

    const todos = "a1b22c333".match(/\\d+/g);
    const uno = "v12.3".match(/(\\d+)\\.(\\d+)/);
    if (todos !== undefined && uno !== undefined) {
      print(todos.join(",") + "|" + uno[1] + "." + uno[2]);
    }
    print("hola".match(/z/) === undefined);
    print("buscar aqui".search(/aqu/));

    let pairs: string[] = [];
    for (const par of "k1=v1&k2=v2".matchAll(/(\\w+)=(\\w+)/g)) {
      pairs.push(par[1] + ":" + par[2]);
    }
    print(pairs.join(","));
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(
    ran.output,
    "2024-01-15|2024|01|15|7\nfalse\ntrue\nx:gi\n1,22,5\na#b#c#\na#b22\ny-x\na|b|c|d\nbbb\n1,22,333|12.3\ntrue\n7\nk1:v1,k2:v2\n",
  );
});

test("wasm Fase 5: generadores (function*, yield, for-of, .next(), múltiples yields y Fibonacci)", () => {
  const ran = compileAndRun(`
    function* range(n: number): Generator<number> {
      let i: number = 0;
      while (i < n) {
        yield i * 10;
        i = i + 1;
      }
    }
    function* fib(limit: number): Generator<number> {
      let a: number = 0;
      let b: number = 1;
      let k: number = 0;
      while (k < limit) {
        yield a;
        const next: number = a + b;
        a = b;
        b = next;
        k = k + 1;
      }
    }
    let out1: string[] = [];
    for (const x of range(4)) out1.push(String(x));
    print(out1.join(","));

    let out2: string[] = [];
    for (const f of fib(7)) out2.push(String(f));
    print(out2.join(","));

    const g = range(2);
    const r1 = g.next();
    const r2 = g.next();
    const r3 = g.next();
    console.log(r1.done, r1.value);
    console.log(r2.done, r2.value);
    console.log(r3.done, r3.value);
  `);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(
    ran.output,
    "0,10,20,30\n0,1,1,2,3,5,8\nfalse 0\nfalse 10\ntrue undefined\n",
  );
});

test("wasm Fase 5: async/await, sleep, Promise.all/race/any/allSettled/resolve/.then y try/catch sobre await", () => {
  const ran = compileAndRun(`
    async function failAsync(): Promise<number> {
      throw new Error("async-boom");
    }
    async function slow(ms: number, v: number): Promise<number> {
      await sleep(ms);
      return v * 2;
    }
    async function main(): Promise<void> {
      try {
        const x: number = await failAsync();
        print(x);
      } catch (e) {
        print("caught:" + e.message);
      }
      const todos = await Promise.all([slow(5, 3), slow(1, 1), slow(2, 2)]);
      console.log(todos.length, todos[0], todos[1], todos[2]);
      const primero = await Promise.race([slow(35, 10), slow(1, 20)]);
      const cualquiera = await Promise.any([slow(30, 100), slow(2, 200)]);
      console.log(primero, cualquiera);
      const asentados = await Promise.allSettled([slow(1, 5), failAsync()]);
      let okCount: number = 0;
      let errCount: number = 0;
      let okVal: number = 0;
      for (const r of asentados) {
        if (r.isOk()) { okCount = okCount + 1; okVal = r.value(); }
        else { errCount = errCount + 1; }
      }
      console.log(asentados.length, okCount, errCount, okVal);
      const chained: number = await Promise.resolve(3).then((x: number): number => x + 4);
      const texto: string = await Promise.resolve("hola");
      console.log(chained, texto);
    }
    await main();
  `, ["--exceptions"]);
  assert.equal(ran.status, 0, ran.errors);
  assert.equal(
    ran.output,
    "caught:async-boom\n3 6 2 4\n40 400\n2 1 1 10\n7 hola\n",
  );
});

test("wasm Fase 5: interoperabilidad JS con funciones async exportadas (await mod.computeAsync)", async () => {
  const { glue, built } = buildWasm(`
    export async function computeAsync(n: number): Promise<number> {
      await sleep(2);
      return n * 3 + 1;
    }
    export async function greetAsync(who: string): Promise<string> {
      await sleep(1);
      return "Hola async, " + who + "!";
    }
  `);
  assert.equal(built.status, 0, built.stderr + built.stdout);
  const mod = await import(pathToFileURL(glue).href);
  const api = await mod.loadWasm();
  const n = await api.computeAsync(14);
  const s = await api.greetAsync("Wasm");
  assert.equal(n, 43);
  assert.equal(s, "Hola async, Wasm!");
});



