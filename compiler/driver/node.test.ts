import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { root } from "../modules/build.ts";
import { buildNativeCompiler } from "../build/native-compiler.ts";

// --node (#535): activa los modos que necesita el código de Node, sin nada propio.
let etsc = process.env.ESTATIC_NATIVE_BUILD ?? "";
const directory = mkdtempSync(join(tmpdir(), "ets-node-"));
before(async () => { if (etsc === "") etsc = await buildNativeCompiler(); });
after(() => rmSync(directory, { recursive: true, force: true }));
function run(args: string[], cwd = directory, env = {}) { return spawnSync(etsc, args, { cwd, encoding: "utf8", timeout: 600000, env: { ...process.env, ASAN_OPTIONS: "detect_leaks=1", ESTC_ROOT: root, ...env } }); }
const node = (file: string) => { const ran = spawnSync(process.execPath, ["--experimental-strip-types", "--experimental-transform-types", "--no-warnings", file], { encoding: "utf8", timeout: 30000 }); assert.equal(ran.status, 0, ran.stderr); return ran.stdout; };
const program = `import { basename } from "node:path";\nfunction f(n: number) { if (n < 0) throw new RangeError("malo"); return { n }; }\nconst a = f(1); const b = a; b.n = 7;\ntry { f(-1); } catch (e) { if (e instanceof RangeError) console.log(e.message, a.n, basename("/x/y")); }\n`;

for (const name of readdirSync(join(root, "test/node")).filter((file) => file.endsWith(".ts")).sort()) for (const flags of ["tienda.ts", "formas.ts"].includes(name) ? [["--cxx-flag", "-fsanitize=address,undefined"], ["--release", "--tree", "--auto-ref"]] : [["--cxx-flag", "-fsanitize=address,undefined"]]) test(`--node: ${name} hace lo mismo que Node (${flags[0]})`, () => {
  const file = join(root, "test/node", name); const base = join(directory, name + flags.length);
  const ran = run(["run", file, "--node", "--no-progress", "-o", base + ".cpp", "--binary", base + ".bin", ...flags]);
  assert.equal(ran.status, 0, ran.stderr); assert.equal(ran.stdout, node(file));
});
// Los programas de los demás modos, con todos a la vez.
for (const name of ["node-gaps/imprimir", "node-gaps/null", "node-gaps/then", "node-imports/comprobaciones", "node-imports/eventos", "node-imports/utilidades", "node-imports/rutas"]) test(`--node: ${name} hace lo mismo que Node`, () => {
  const file = join(root, "test", name + ".ts"); const base = join(directory, name.replace("/", "-"));
  const ran = run(["run", file, "--node", "--no-progress", "-o", base + ".cpp", "--binary", base + ".bin"]); assert.equal(ran.status, 0, ran.stderr); assert.equal(ran.stdout, node(file));
});
test("en la configuración, y quitando un modo", () => {
  const project = join(directory, "proyecto"); mkdirSync(join(project, "src"), { recursive: true }); writeFileSync(join(project, "src/main.ts"), program);
  const config = (compiler: object) => writeFileSync(join(project, "estatic.config.json"), JSON.stringify({ entry: "src/main.ts", output: { cpp: "build/a.cpp", binary: "build/a" }, compiler: { enabled: true, command: "g++", flags: ["-std=c++20", "-pthread"], ...compiler } }));
  config({ node: true }); let ran = run(["run", "--no-progress"], project); assert.equal(ran.status, 0, ran.stderr); assert.equal(ran.stdout, "malo 7 y\n");
  config({ node: true, refObjects: false }); ran = run(["run", "--no-progress"], project); assert.equal(ran.status, 0, ran.stderr); assert.equal(ran.stdout, "malo 1 y\n");
  config({ node: true, exceptions: false }); ran = run(["--check", "--no-progress"], project); assert.notEqual(ran.status, 0); assert.match(ran.stderr, /E4501/); assert.doesNotMatch(ran.stderr, /parece código de Node/);
});
test("sin --node, un programa de Node lo sugiere una vez; otro con un error suelto, no", () => {
  const file = join(directory, "sugiere.ts"); writeFileSync(file, program);
  const ran = run([file, "--check", "--no-progress"]); assert.notEqual(ran.status, 0); assert.equal(ran.stderr.split("parece código de Node: prueba con --node").length, 2, ran.stderr);
  assert.match(run([file, "--check", "--no-progress"], directory, { ESTC_LANG: "en" }).stderr, /this looks like Node code: try --node/);
  writeFileSync(file, 'throw new Error("x");'); assert.doesNotMatch(run([file, "--check", "--no-progress"]).stderr, /parece código de Node/);
});
test("init --node crea un proyecto que compila", () => {
  const project = join(directory, "nuevo"); let ran = run(["init", project, "--node"]); assert.equal(ran.status, 0, ran.stderr);
  assert.equal(JSON.parse(readFileSync(join(project, "estatic.config.json"), "utf8")).compiler.node, true);
  assert.deepEqual(JSON.parse(readFileSync(join(project, "tsconfig.json"), "utf8")).compilerOptions.types, ["node"]);
  ran = run(["run", "--no-progress", "--", "Ana"], project); assert.equal(ran.status, 0, ran.stderr); assert.equal(ran.stdout, "Hola, Ana\n");
});
test("WeakMap y WeakSet rechazan claves primitivas con --node", () => {
  const file = join(directory, "weak-bad.ts");
  writeFileSync(file, 'const m = new WeakMap<string, number>(); console.log(m.has("a"));\n');
  let ran = run([file, "--check", "--node", "--no-progress"]);
  assert.notEqual(ran.status, 0);
  assert.match(ran.stderr + ran.stdout, /La clave de WeakMap tiene que ser un objeto o clase/);
  writeFileSync(file, "const s = new WeakSet<number>(); console.log(s.has(1));\n");
  ran = run([file, "--check", "--node", "--no-progress"]);
  assert.notEqual(ran.status, 0);
  assert.match(ran.stderr + ran.stdout, /La clave de WeakSet tiene que ser un objeto o clase/);
});
test("varianza: estricta por defecto y con --ref-objects, estilo Node solo con --node", () => {
  const project = join(directory, "varianza"); mkdirSync(project, { recursive: true });
  const file = join(project, "cov.ts");
  writeFileSync(file, `interface Animal { name: string; }\nclass Dog { name: string = "Toby"; bark(): string { return this.name; } }\ninterface Holder { pet: Animal; }\nclass DogHolder { pet: Dog = new Dog(); }\nconst dogs: Dog[] = [new Dog()];\nconst animals: Animal[] = dogs;\nconst holder: Holder = new DogHolder();\nconsole.log(animals[0].name, holder.pet.name);\n`);
  assert.notEqual(run([file, "--check", "--no-progress"]).status, 0);
  const strictRef = run([file, "--check", "--ref-objects", "--inheritance", "--no-progress"]);
  assert.notEqual(strictRef.status, 0);
  assert.match(strictRef.stderr + strictRef.stdout, /E3001/);
  assert.equal(run([file, "--check", "--node", "--no-progress"]).status, 0);
  writeFileSync(join(project, "estatic.config.json"), JSON.stringify({ entry: "cov.ts", compiler: { refObjects: true, inheritance: true } }));
  assert.notEqual(run(["--check", "--no-progress"], project).status, 0);
  writeFileSync(join(project, "estatic.config.json"), JSON.stringify({ entry: "cov.ts", compiler: { node: true } }));
  assert.equal(run(["--check", "--no-progress"], project).status, 0);
});
