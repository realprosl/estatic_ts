// Tests de metaprogramación en tiempo de compilación: estatic:meta (#449).
// Compila y ejecuta con ASan/UBSan/LSan (detect_leaks=1) y comprueba diagnósticos META_*.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-meta-449-"));
let seq = 0;

before(async () => {
  if (etsc === "") etsc = await buildNativeCompiler();
});
after(() => rmSync(directory, { recursive: true, force: true }));

function write(source: string, name?: string): string {
  const file = join(directory, name ?? `m${seq++}.ts`);
  writeFileSync(file, source);
  return file;
}

const sanitize = ["--cxx-flag", "-fsanitize=address,undefined", "--link-flag", "-fsanitize=address,undefined"];

function compileAndRun(source: string, extraArgs: string[] = []): string {
  const file = write(source);
  const cpp = file.replace(/\.ts$/, ".cpp");
  const out = file.replace(/\.ts$/, ".bin");
  const build = spawnSync(etsc, [file, "--build", "-o", cpp, "--binary", out, "--no-progress", ...sanitize, ...extraArgs], {
    cwd: directory,
    encoding: "utf8",
    timeout: 90000,
    env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(build.status, 0, `falló al compilar:\n${build.stdout}\n${build.stderr}`);
  const run = spawnSync(out, [], {
    cwd: directory,
    encoding: "utf8",
    timeout: 30000,
    env: { ...process.env, ASAN_OPTIONS: "detect_leaks=1" },
  });
  assert.equal(run.status, 0, `falló al ejecutar (ASan/UBSan/LSan):\n${run.stdout}\n${run.stderr}`);
  return run.stdout;
}

function checkFail(source: string, pattern: RegExp, extraArgs: string[] = []): void {
  const file = write(source);
  const res = spawnSync(etsc, [file, "--check", "--no-progress", ...extraArgs], {
    cwd: directory,
    encoding: "utf8",
    timeout: 60000,
    env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.notEqual(res.status, 0, `se esperaba error ${pattern}, pero compiló bien`);
  const combined = `${res.stdout}\n${res.stderr}`;
  assert.match(combined, pattern, `salida:\n${combined}`);
}

test("nameof, alias fn.name, alias de import, namespace y no-evaluación", () => {
  const out = compileAndRun(`
    import { nameof, nameof as n } from "estatic:meta";
    import * as meta from "estatic:meta";

    class User {
      email: string;
      constructor(email: string) { this.email = email; }
    }
    function sumar(a: number, b: number): number { return a + b; }
    function describe<T>(): string { return nameof<T>(); }

    let total: number = sumar(1, 2);
    const u = new User("a@b.com");

    print(nameof(total));
    print(nameof(sumar));
    print(sumar.name);
    print(n(u.email));
    print(meta.nameof<User>());
    print(describe<User>());
    // nameof no mueve ni evalúa: u sigue vivo después
    print(u.email);
  `);
  assert.deepEqual(out.trim().split("\n"), [
    "total",
    "sumar",
    "sumar",
    "email",
    "User",
    "User",
    "a@b.com",
  ]);
});

test("typeName en expresiones, tipos y genéricos instanciados", () => {
  const out = compileAndRun(`
    import { typeName } from "estatic:meta";

    class User { email: string; constructor(email: string) { this.email = email; } }
    function describe<T>(value: T): string { return typeName<T>(); }

    const xs: number[] = [1, 2];
    const u = new User("x@y.z");
    print(typeName(xs));
    print(typeName(u));
    print(describe("hola"));
    print(describe(42));
    print(describe(u));
    print(typeName<string[]>());
  `);
  assert.deepEqual(out.trim().split("\n"), [
    "number[]",
    "User",
    "string",
    "number",
    "User",
    "string[]",
  ]);
});

test("funcInfo y paramNames: funciones, métodos, constructores, sobrecargas y --ref-objects", () => {
  const code = `
    import { funcInfo, paramNames, FuncInfo, ParamInfo } from "estatic:meta";

    class User {
      email: string;
      constructor(email: string) { this.email = email; }
    }
    class Repo {
      save(item: User, force: boolean): void {}
      static ping(host: string): boolean { return host.length > 0; }
    }
    function crear(name: string, age: number = 0, ...tags: string[]): User {
      return new User(name);
    }
    function sobrecargada(a: string): void { print(a); }
    function sobrecargada(a: number, b: number): number { return a + b; }

    const info: FuncInfo = funcInfo(crear);
    print(info.name);
    print(info.returnType);
    print(info.isAsync ? "async" : "sync");
    print(info.line > 0 ? "line_ok" : "line_bad");
    print(info.module.endsWith(".ts") ? "mod_ok" : info.module);
    for (const p of info.params) {
      print(p.name + ":" + p.type + ":" + numberToString(p.index) + ":" + (p.hasDefault ? "def" : "req") + ":" + (p.isRest ? "rest" : "single"));
    }
    print(paramNames(crear).join(","));
    print(funcInfo(Repo.prototype.save).name + "|" + paramNames(Repo.prototype.save).join(","));
    print(funcInfo(User.constructor).name + "|" + funcInfo(User.constructor).returnType + "|" + paramNames(User.constructor).join(","));
    print(funcInfo(Repo.ping).name + "|" + paramNames(Repo.ping).join(","));

    const ov1 = funcInfo<(a: string) => void>(sobrecargada);
    const ov2 = paramNames<(a: number, b: number) => number>(sobrecargada);
    print(ov1.returnType + "|" + ov1.params[0].type);
    print(ov2.join(","));
  `;
  const expected = [
    "crear",
    "User",
    "sync",
    "line_ok",
    "mod_ok",
    "name:string:0:req:single",
    "age:number:1:def:single",
    "tags:string[]:2:req:rest",
    "name,age,tags",
    "save|item,force",
    "constructor|User|email",
    "ping|host",
    "void|string",
    "a,b",
  ];
  assert.deepEqual(compileAndRun(code).trim().split("\n"), expected);
  assert.deepEqual(compileAndRun(code, ["--ref-objects"]).trim().split("\n"), expected);
});

test("currentFunction y currentParams en funciones, métodos, arrows nombradas y anónimas", () => {
  const out = compileAndRun(`
    import { currentFunction, currentParams } from "estatic:meta";

    const topName: string = currentFunction();
    const topParams: number = currentParams().length;

    function login(user: string, retries: number): void {
      print(currentFunction() + "|" + currentParams().join(","));
      const helper = (x: number): string => currentFunction() + "|" + currentParams().join(",");
      print(helper(1));
      const xs: number[] = [1];
      const mapped = xs.map((v: number): string => currentFunction() + "|" + currentParams().join(","));
      print(mapped[0]);
    }

    class Service {
      run(id: string): void {
        print(currentFunction() + "|" + currentParams().join(","));
      }
    }

    print(topName + "|" + numberToString(topParams));
    login("ana", 3);
    const s = new Service();
    s.run("42");
  `);
  assert.deepEqual(out.trim().split("\n"), [
    "<module>|0",
    "login|user,retries",
    "helper|x",
    "login|v",
    "run|id",
  ]);
});

test("callerName, callerLine y argText en valores por defecto", () => {
  const out = compileAndRun(`
    import { callerName, callerLine, argText } from "estatic:meta";

    function log(msg: string, from: string = callerName(), line: number = callerLine()): void {
      print(from + ":" + numberToString(line) + " " + msg);
    }

    function check(cond: boolean, text: string = argText(cond)): void {
      if (!cond) print("fallo: " + text);
      else print("ok: " + text);
    }

    function main(): void {
      log("inicio");
      const x: number = -1;
      check(x > 0);
      check(x + 2 == 1);
    }

    main();
  `);
  const lines = out.trim().split("\n");
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^main:\d+ inicio$/);
  assert.equal(lines[1], "fallo: x > 0");
  assert.equal(lines[2], "ok: x + 2 == 1");
});

test("fieldNames y forEachField: campos heterogéneos, visibilidad, parameter properties y return temprano", () => {
  const out = compileAndRun(`
    import { fieldNames, forEachField } from "estatic:meta";

    class Account {
      public name: string;
      public balance: number;
      public active: boolean;
      private pin: number;
      constructor(name: string, balance: number, active: boolean, pin: number) {
        this.name = name; this.balance = balance; this.active = active; this.pin = pin;
      }
      allFieldNames(): string[] {
        return fieldNames<Account>();
      }
      dumpInternal(): string {
        let parts: string[] = [];
        forEachField(this, (k, v) => {
          parts.push(k + "=" + String(v));
        });
        return parts.join(",");
      }
    }

    class Short {
      constructor(public a: number, private b: string) {}
    }

    function keysOf<T>(): string[] { return fieldNames<T>(); }

    print(fieldNames<Account>().join(","));
    print(keysOf<Account>().join(","));
    print(fieldNames<Short>().join(","));

    const acc = new Account("Ada", 150, true, 9999);
    print(acc.allFieldNames().join(","));
    print(acc.dumpInternal());

    let seen: string[] = [];
    forEachField(acc, (name, value) => {
      if (name == "balance") return;
      seen.push(name + ":" + String(value));
    });
    print(seen.join("|"));
  `);
  assert.deepEqual(out.trim().split("\n"), [
    "name,balance,active",
    "name,balance,active",
    "a",
    "name,balance,active,pin",
    "name=Ada,balance=150,active=true,pin=9999",
    "name:Ada|active:true",
  ]);
});

test("integración con comptime y @etsgen", () => {
  const out = compileAndRun(`
    import { nameof, paramNames, funcInfo, fieldNames } from "estatic:meta";

    class Point {
      x: number;
      y: number;
      constructor(x: number, y: number) { this.x = x; this.y = y; }
    }
    function sumar(a: number, b: number): number { return a + b; }

    const aridad: number = comptime((): number => paramNames(sumar).length);
    const fnLabel: string = comptime((): string => funcInfo(sumar).name + ":" + funcInfo(sumar).returnType);
    const pointKeys: string = comptime((): string => fieldNames<Point>().join(","));

    @etsgen function makeDescriptor(): string {
      const label: string = nameof(sumar) + "(" + paramNames(sumar).join(",") + ")";
      return "@etsPublish const GEN_SIG: string = \\"" + label + "\\";";
    }
    makeDescriptor();

    print(numberToString(aridad));
    print(fnLabel);
    print(pointKeys);
    print(GEN_SIG);
  `);
  assert.deepEqual(out.trim().split("\n"), [
    "2",
    "sumar:number",
    "x,y",
    "sumar(a,b)",
  ]);
});

test("diagnósticos META_* en compilación", () => {
  checkFail(`import { nameof } from "estatic:meta"; print(nameof(1 + 2));`, /META_NAMEOF_INVALID/);
  checkFail(`import { nameof } from "estatic:meta"; function f(): number { return 1; } print(nameof(f()));`, /META_NAMEOF_INVALID/);
  checkFail(`import { funcInfo } from "estatic:meta"; function run(f: (n: number) => number): void { funcInfo(f); }`, /META_FUNCTION_NOT_STATIC/);
  checkFail(`
    import { funcInfo } from "estatic:meta";
    function ov(a: string): void {}
    function ov(a: number): void {}
    funcInfo(ov);
  `, /META_AMBIGUOUS_OVERLOAD/);
  checkFail(`import { callerName } from "estatic:meta"; function f(): string { return callerName(); }`, /META_CALLER_DEFAULT_ONLY/);
  checkFail(`import { argText } from "estatic:meta"; function f(x: number): string { return argText(x); }`, /META_ARGTEXT_INVALID/);
  checkFail(`import { fieldNames } from "estatic:meta"; print(fieldNames<number>());`, /META_FIELD_TARGET_INVALID/);
});

test("interfaceHash se invalida al renombrar un parámetro o campo exportado", () => {
  const libA = write(`
    export class Box { public width: number; constructor(width: number) { this.width = width; } }
    export function calc(alpha: number): number { return alpha + 1; }
  `, "meta_iface_a.ts");
  const libB = write(`
    export class Box { public height: number; constructor(height: number) { this.height = height; } }
    export function calc(alpha: number): number { return alpha + 1; }
  `, "meta_iface_b.ts");
  const libC = write(`
    export class Box { public width: number; constructor(width: number) { this.width = width; } }
    export function calc(beta: number): number { return beta + 1; }
  `, "meta_iface_c.ts");

  const emit = (file: string) => {
    const res = spawnSync(etsc, [file, "--emit-interface", "--no-progress"], {
      cwd: directory,
      encoding: "utf8",
      timeout: 60000,
      env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
    });
    assert.equal(res.status, 0, res.stderr);
    return res.stdout;
  };

  const outA = emit(libA);
  const outB = emit(libB);
  const outC = emit(libC);
  assert.notEqual(outA, outB, "renombrar un campo exportado debe cambiar el contrato/interfaceHash");
  assert.notEqual(outA, outC, "renombrar un parámetro exportado debe cambiar el contrato/interfaceHash");
});

test("argText funciona con acentos y caracteres UTF-8 multibyte antes de la llamada", () => {
  const out = compileAndRun(`
    import { argText } from "estatic:meta";
    const saludo: string = "diagnósticos rápidos con ñ y áéíóú";
    function show(x: number, expr: string = argText(x)): void {
      print(expr + "=" + String(x));
    }
    const base: number = 10;
    show(base + 5);
    print(saludo.length > 0 ? "ok" : "fail");
  `);
  assert.equal(out.trim(), "base + 5=15\nok");
});

test("fieldsOf, methodsOf, enumValues, hasField e isSameType (incluyendo genéricos y --ref-objects)", () => {
  const src = `
    import { fieldsOf, methodsOf, enumValues, hasField, isSameType, staticAssert } from "estatic:meta";

    enum Color { Rojo, Verde, Azul }
    union Forma = Circulo(number) | Cuadrado(number);

    class Cuenta {
      readonly id: number;
      public saldo: number = 0;
      private secreto: string;
      constructor(id: number, secreto: string) { this.id = id; this.secreto = secreto; }
      public ingresar(n: number): number { this.saldo = this.saldo + n; return this.saldo; }
      public static version(): string { return "1"; }
    }

    function esNumero<T>(): boolean { return isSameType<T, number>(); }

    staticAssert(hasField<Cuenta>("id"), "Cuenta debe tener id");
    staticAssert(!hasField<Cuenta>("secreto"), "secreto no es visible fuera");
    staticAssert(isSameType<number, number>(), "number == number");
    staticAssert(!isSameType<number, string>(), "number != string");

    const fs = fieldsOf<Cuenta>();
    let fOut: string[] = [];
    for (const f of fs) fOut.push(f.name + ":" + f.type + ":" + String(f.isReadonly) + ":" + String(f.hasDefault));
    print("F=" + fOut.join(","));

    const ms = methodsOf<Cuenta>();
    let mOut: string[] = [];
    for (const m of ms) mOut.push(m.name + ":" + m.returnType + ":" + String(m.paramCount) + ":" + String(m.isStatic));
    print("M=" + mOut.join(","));

    print("E=" + enumValues<Color>().join(","));
    print("U=" + enumValues<Forma>().join(","));
    print("H=" + String(hasField<Cuenta>("saldo")) + "," + String(hasField<Cuenta>("nope")));
    print("G=" + String(esNumero<number>()) + "," + String(esNumero<string>()));
  `;
  const expected = [
    "F=id:number:true:false,saldo:number:false:true",
    "M=ingresar:number:1:false,version:string:0:true",
    "E=Rojo,Verde,Azul",
    "U=Circulo,Cuadrado",
    "H=true,false",
    "G=true,false",
  ].join("\n");
  assert.equal(compileAndRun(src).trim(), expected);
  assert.equal(compileAndRun(src, ["--ref-objects"]).trim(), expected);
});

test("embedText, buildEnv, compileWarning, staticAssert fallido, compileError y --dump-etsgen", () => {
  write("hola desde archivo incrustado\nlinea 2", "embedded_sample.txt");
  const file = write(`
    import { embedText, buildEnv, compileWarning } from "estatic:meta";
    @etsgen
    function generarSaludo(v: string): string {
      return "print(\\"" + v + "\\");";
    }
    compileWarning("aviso de prueba meta");
    generarSaludo("DESDE_ETSGEN");
    const txt: string = embedText("./embedded_sample.txt");
    const envVal: string = buildEnv("META_TEST_ENV_VAR", "defecto");
    const envFallback: string = buildEnv("META_TEST_UNSET_VAR_XYZ", "respaldo");
    print("TXT=" + txt.split("\\n").join("|"));
    print("ENV=" + envVal + ":" + envFallback);
  `, "meta_embed_test.ts");
  const cpp = file.replace(/\.ts$/, ".cpp");
  const out = file.replace(/\.ts$/, ".bin");
  const build = spawnSync(etsc, [file, "--build", "-o", cpp, "--binary", out, "--no-progress", "--dump-etsgen", ...sanitize], {
    cwd: directory,
    encoding: "utf8",
    timeout: 90000,
    env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1", META_TEST_ENV_VAR: "valor42" },
  });
  assert.equal(build.status, 0, build.stderr);
  assert.match(build.stderr, /aviso\[META_COMPILE_WARNING\]: aviso de prueba meta/);
  assert.match(build.stderr, /\/\/ @etsgen .*meta_embed_test\.ts:/);
  assert.match(build.stderr, /print\("DESDE_ETSGEN"\);/);

  const run = spawnSync(out, [], {
    cwd: directory,
    encoding: "utf8",
    timeout: 30000,
    env: { ...process.env, ASAN_OPTIONS: "detect_leaks=1" },
  });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout.trim(), "DESDE_ETSGEN\nTXT=hola desde archivo incrustado|linea 2\nENV=valor42:respaldo");

  // Diagnósticos de error: staticAssert falso, compileError, embedText inexistente, enumValues inválido.
  checkFail(`import { staticAssert } from "estatic:meta"; staticAssert(false, "invariante rota");`, /invariante rota/);
  checkFail(`import { compileError } from "estatic:meta"; compileError("prohibido usar esto");`, /prohibido usar esto/);
  checkFail(`import { embedText } from "estatic:meta"; print(embedText("./no_existe_xyz.txt"));`, /no existe el archivo a incrustar/);
  checkFail(`import { enumValues } from "estatic:meta"; print(enumValues<number>());`, /requiere un enum o una union discriminada/);
});

test("if comptime (...): poda de rama muerta, compileError descartado, genéricos y diagnósticos", () => {
  const src = `
    import { hasField, isSameType, compileError } from "estatic:meta";

    class Punto {
      x: number;
      y: number;
      constructor(x: number, y: number) { this.x = x; this.y = y; }
    }

    function elegir(): number {
      if comptime (hasField<Punto>("x")) {
        return 42;
      } else {
        compileError("rama muerta que nunca debe ejecutarse");
      }
    }

    function ramaFalsa(): string {
      if comptime (hasField<Punto>("z")) {
        compileError("tampoco debe ejecutarse");
        return "mal";
      } else {
        return "ok";
      }
    }

    function clasificar<T>(): string {
      if comptime (isSameType<T, number>()) {
        return "NUM";
      } else {
        return "OTRO";
      }
    }

    print("E=" + String(elegir()));
    print("F=" + ramaFalsa());
    print("G=" + clasificar<number>() + "," + clasificar<string>());
  `;
  const expected = "E=42\nF=ok\nG=NUM,OTRO";
  assert.equal(compileAndRun(src).trim(), expected);
  assert.equal(compileAndRun(src, ["--ref-objects"]).trim(), expected);

  checkFail(
    `function f(x: boolean): void { if comptime (x) { print("a"); } } f(true);`,
    /if comptime requiere una condición evaluable en tiempo de compilación/
  );
});

test("@derive(Debug, Eq, Clone, Json): clases, parameter properties, genéricos, override manual, --ref-objects y --dump-etsgen", () => {
  const src = `
    @derive(Debug, Eq, Clone, Json)
    class Persona {
      nombre: string;
      edad: number;
      activo: boolean;
      constructor(nombre: string, edad: number, activo: boolean) {
        this.nombre = nombre;
        this.edad = edad;
        this.activo = activo;
      }
    }

    @derive("Debug", "Eq")
    class ConOverride {
      constructor(public codigo: number) {}
      toString(): string { return "CUSTOM:" + String(this.codigo); }
    }

    @derive(Eq, Clone)
    class Caja<T> {
      valor: T;
      constructor(valor: T) { this.valor = valor; }
    }

    const p1 = new Persona("Ana \\"A\\"", 30, true);
    const p2 = p1.clone();
    const p3 = new Persona("Luis", 25, false);
    print("DBG=" + p1.toString());
    print("EQ=" + String(p1.equals(p2)) + "," + String(p1.equals(p3)));
    print("JSON=" + p1.toJson());

    const o1 = new ConOverride(7);
    const o2 = new ConOverride(7);
    print("OVR=" + o1.toString() + "," + String(o1.equals(o2)));

    const c1 = new Caja<number>(99);
    const c2 = c1.clone();
    print("GEN=" + String(c2.valor) + "," + String(c1.equals(c2)));
  `;
  const expected = [
    `DBG=Persona { nombre: Ana "A", edad: 30, activo: true }`,
    `EQ=true,false`,
    `JSON={"nombre":"Ana \\"A\\"","edad":30,"activo":true}`,
    `OVR=CUSTOM:7,true`,
    `GEN=99,true`,
  ].join("\n");
  assert.equal(compileAndRun(src).trim(), expected);
  assert.equal(compileAndRun(src, ["--ref-objects"]).trim(), expected);

  // Verificar --dump-etsgen vuelca // @derive
  const file = write(`@derive(Debug)\nclass Mini { x: number; constructor(x: number) { this.x = x; } }\nprint(new Mini(5).toString());\n`, "derive_dump.ts");
  const cpp = file.replace(/\.ts$/, ".cpp");
  const out = file.replace(/\.ts$/, ".bin");
  const build = spawnSync(etsc, [file, "--build", "-o", cpp, "--binary", out, "--no-progress", "--dump-etsgen", ...sanitize], {
    cwd: directory, encoding: "utf8", timeout: 90000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1" },
  });
  assert.equal(build.status, 0, build.stderr);
  assert.match(build.stderr, /\/\/ @derive Mini/);
  assert.match(build.stderr, /toString\(\): string/);

  // Diagnóstico de trait desconocido
  checkFail(`@derive(Inventado)\nclass Bad { x: number = 1; }\n`, /@derive no reconoce 'Inventado'/);
});

test("meta v2.1: if comptime/staticAssert con const, .length y aritmética, @derive(Hash) y caché incremental de buildEnv", () => {
  const src = `
    import { fieldsOf, enumValues, staticAssert } from "estatic:meta";

    enum Estado { Inicio, Activo, Fin }

    @derive(Debug, Eq, Hash)
    class Registro {
      clave: string;
      valor: number;
      ok: boolean;
      constructor(clave: string, valor: number, ok: boolean) {
        this.clave = clave;
        this.valor = valor;
        this.ok = ok;
      }
    }

    const MODO_RAPIDO: boolean = true;
    const BASE: number = 2;
    staticAssert(MODO_RAPIDO, "const boolean");
    staticAssert(BASE + 3 * 2 == 8, "aritmética constante");
    staticAssert(fieldsOf<Registro>().length == 3, "Registro tiene 3 campos");
    staticAssert(enumValues<Estado>().length == 3, "Estado tiene 3 valores");

    let tag: string = "no";
    if comptime (MODO_RAPIDO && fieldsOf<Registro>().length > 2) {
      tag = "rapido";
    } else {
      tag = "lento";
    }

    const r1 = new Registro("abc", 42, true);
    const r2 = new Registro("abc", 42, true);
    const r3 = new Registro("xyz", 99, false);
    print("TAG=" + tag);
    print("HASH_EQ=" + String(r1.hash() == r2.hash()) + "," + String(r1.hash() != r3.hash()));
  `;
  const expected = "TAG=rapido\nHASH_EQ=true,true";
  assert.equal(compileAndRun(src).trim(), expected);
  assert.equal(compileAndRun(src, ["--ref-objects"]).trim(), expected);

  // Invalidación de caché incremental cuando cambia una variable de buildEnv().
  const cacheDir = join(directory, "env_cache_dir");
  const envFile = write(`import { buildEnv } from "estatic:meta";\nprint(buildEnv("META_CACHE_ENV_TEST", "def"));\n`, "env_cache_test.ts");
  const cpp = envFile.replace(/\.ts$/, ".cpp");
  const bin = envFile.replace(/\.ts$/, ".bin");

  const b1 = spawnSync(etsc, [envFile, "--build", "-o", cpp, "--binary", bin, "--cache", cacheDir, "--no-progress"], {
    cwd: directory, encoding: "utf8", timeout: 90000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1", META_CACHE_ENV_TEST: "uno" },
  });
  assert.equal(b1.status, 0, b1.stderr);
  const r1 = spawnSync(bin, [], { cwd: directory, encoding: "utf8", timeout: 30000 });
  assert.equal(r1.stdout.trim(), "uno");

  const b2 = spawnSync(etsc, [envFile, "--build", "-o", cpp, "--binary", bin, "--cache", cacheDir, "--no-progress"], {
    cwd: directory, encoding: "utf8", timeout: 90000, env: { ...process.env, ESTC_ROOT: root, NO_COLOR: "1", META_CACHE_ENV_TEST: "dos" },
  });
  assert.equal(b2.status, 0, b2.stderr);
  const r2 = spawnSync(bin, [], { cwd: directory, encoding: "utf8", timeout: 30000 });
  assert.equal(r2.stdout.trim(), "dos");
});

test("meta v2.2: embedBytes binario (0x00..0xFF) y @derive(Json, Eq) con composición anidada y opcionales", () => {
  const binPath = join(directory, "payload.bin");
  writeFileSync(binPath, Buffer.from([0x00, 0x41, 0x7f, 0x80, 0xff]));

  const src = `
    import { embedBytes, staticAssert } from "estatic:meta";

    staticAssert(embedBytes("./payload.bin").length == 5, "payload.bin debe tener 5 bytes");

    @derive(Eq, Json)
    class Direccion {
      ciudad: string;
      cp: number;
      constructor(ciudad: string, cp: number) { this.ciudad = ciudad; this.cp = cp; }
    }

    @derive(Eq, Json)
    class Cliente {
      nombre: string;
      dir: Direccion;
      nota: string | undefined;
      extra: Direccion | undefined;
      constructor(nombre: string, dir: Direccion, nota: string | undefined, extra: Direccion | undefined) {
        this.nombre = nombre;
        this.dir = dir;
        this.nota = nota;
        this.extra = extra;
      }
    }

    const bytes: number[] = embedBytes("./payload.bin");
    print("BYTES=" + String(bytes.length) + ":" + String(bytes[0]) + "," + String(bytes[1]) + "," + String(bytes[3]) + "," + String(bytes[4]));

    const c1 = new Cliente("Ana", new Direccion("Madrid", 28001), undefined, new Direccion("Bilbao", 48001));
    const c2 = new Cliente("Ana", new Direccion("Madrid", 28001), undefined, new Direccion("Bilbao", 48001));
    const c3 = new Cliente("Ana", new Direccion("Sevilla", 41001), "vip", undefined);
    print("JSON1=" + c1.toJson());
    print("JSON3=" + c3.toJson());
    print("EQ=" + String(c1.equals(c2)) + "," + String(c1.equals(c3)));
  `;
  const expected = [
    `BYTES=5:0,65,128,255`,
    `JSON1={"nombre":"Ana","dir":{"ciudad":"Madrid","cp":28001},"nota":null,"extra":{"ciudad":"Bilbao","cp":48001}}`,
    `JSON3={"nombre":"Ana","dir":{"ciudad":"Sevilla","cp":41001},"nota":"vip","extra":null}`,
    `EQ=true,false`,
  ].join("\n");
  assert.equal(compileAndRun(src).trim(), expected);
  assert.equal(compileAndRun(src, ["--ref-objects"]).trim(), expected);

  checkFail(`import { embedBytes } from "estatic:meta"; print(embedBytes("./no_existe_bin.dat").length);`, /no existe el archivo a incrustar/);
});




