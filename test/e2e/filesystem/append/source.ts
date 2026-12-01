// filesystem/append — añade contenido a un archivo existente.
//
// Verifica que fileAppend concatena al final del archivo.

import fs from "estatic:fs";

function readText(path: string): string {
  const r = fs.readFileSync(path);
  return r.isOk() ? r.value() : "";
}

let path: string = "filesystem-append.txt";
let contents: string = "";
fs.writeFileSync(path, "primera");
fs.appendFileSync(path, " segunda");
fs.appendFileSync(path, " tercera");
contents = readText(path);
print("contenido:[" + contents + "]");
fs.unlinkSync(path);