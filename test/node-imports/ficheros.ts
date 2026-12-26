// node:fs: leer, escribir, recorrer carpetas y capturar lo que falla.
import fs, { readFileSync, writeFileSync, existsSync } from "node:fs";
import * as path from "node:path";
import { tmpdir } from "os";
import type { Stats } from "fs";

const root = fs.mkdtempSync(path.join(tmpdir(), "ets-node-"));
const file = path.join(root, "a.txt");
writeFileSync(file, "uno\n"); fs.appendFileSync(file, "dos\n", "utf8"); writeFileSync(path.join(root, "b.txt"), "x", { flag: "a", encoding: "utf8" });
const text = readFileSync(file, "utf8");
console.log(text.trim().split("\n").length, text.length, readFileSync(file, { encoding: "utf-8" }) === text);
console.log(readFileSync(file).toString().trim(), readFileSync(file).length, fs.readFileSync(file).toString("hex"), fs.readFileSync(file, "base64"));
fs.mkdirSync(path.join(root, "c/d/e"), { recursive: true }); fs.mkdirSync(path.join(root, "c/d/e"), { recursive: true });
writeFileSync(path.join(root, "c/d/z.md"), "# hola"); fs.copyFileSync(file, path.join(root, "c/copia.txt")); fs.renameSync(path.join(root, "b.txt"), path.join(root, "c/b.txt"));
console.log(fs.readdirSync(root).join(","), fs.readdirSync(root, { recursive: true }).join(","));

function walk(folder: string, depth: number): number {
  let total = 0;
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name); console.log("  ".repeat(depth) + entry.name, entry.isDirectory(), entry.isFile());
    if (entry.isDirectory()) total += walk(full, depth + 1); else total += fs.statSync(full).size;
  }
  return total;
}
console.log(walk(root, 0));
const info: Stats = fs.statSync(file); console.log(info.isFile(), info.isDirectory(), info.size, fs.lstatSync(root).isDirectory(), info.mtimeMs > 1e12);

function attempt(name: string, work: () => void): void {
  try { work(); console.log(name, "bien"); }
  catch (e) { const error = e as NodeJS.ErrnoException; console.log(name, error.code, error.syscall, error.errno, error.message.split(root).join("~"), error.path === undefined); }
}
attempt("leer", () => { readFileSync(path.join(root, "no.txt"), "utf8"); });
attempt("leer carpeta", () => { readFileSync(root, "utf8"); });
attempt("escribir", () => { writeFileSync(path.join(root, "no/hay.txt"), "x"); });
attempt("exclusivo", () => { writeFileSync(file, "x", { flag: "wx" }); });
attempt("mkdir", () => { fs.mkdirSync(root); });
attempt("mkdir recursivo", () => { fs.mkdirSync(path.join(file, "x"), { recursive: true }); });
attempt("mkdir sobre fichero", () => { fs.mkdirSync(file, { recursive: true }); });
attempt("mkdir sin padre", () => { fs.mkdirSync(path.join(root, "p/q")); });
attempt("readdir", () => { fs.readdirSync(path.join(root, "nada")); });
attempt("readdir de fichero", () => { fs.readdirSync(file); });
attempt("stat", () => { fs.statSync("/no/existe"); });
attempt("unlink", () => { fs.unlinkSync(path.join(root, "nada")); });
attempt("rmdir", () => { fs.rmdirSync(path.join(root, "c")); });
attempt("rename", () => { fs.renameSync(path.join(root, "nada"), path.join(root, "otro")); });
attempt("copy", () => { fs.copyFileSync(path.join(root, "nada"), path.join(root, "otro")); });
attempt("access", () => { fs.accessSync(path.join(root, "nada"), fs.constants.R_OK); });
attempt("access bien", () => { fs.accessSync(file); });
attempt("rm carpeta", () => { fs.rmSync(path.join(root, "c")); });
attempt("rm nada", () => { fs.rmSync(path.join(root, "nada")); });
attempt("rm force", () => { fs.rmSync(path.join(root, "nada"), { force: true }); });
attempt("realpath", () => { fs.realpathSync(path.join(root, "nada/mas")); });
fs.symlinkSync(file, path.join(root, "enlace")); console.log(fs.readlinkSync(path.join(root, "enlace")) === file, fs.lstatSync(path.join(root, "enlace")).isSymbolicLink(), fs.realpathSync(path.join(root, "enlace")) === fs.realpathSync(file));
fs.cpSync(path.join(root, "c"), path.join(root, "c2"), { recursive: true }); console.log(fs.readdirSync(path.join(root, "c2"), { recursive: true }).join(","));
fs.chmodSync(file, 0o600); console.log(fs.statSync(file).mode % 512); fs.truncateSync(file, 3); console.log(readFileSync(file, "utf8")); fs.utimesSync(file, 10, 20.5); console.log(fs.statSync(file).mtimeMs);
for (const item of [file, path.join(root, "c")]) fs.rmSync(item, { recursive: true });
console.log(existsSync(file), existsSync(root)); fs.rmSync(root, { recursive: true, force: true }); console.log(existsSync(root));
