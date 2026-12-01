// filesystem/missing-file — leer un archivo inexistente devuelve "".
//
// La versión simple (sin Result<T>) descarta el error y devuelve string vacío.
// fileExists también devuelve false, no aborta.

import fs from "estatic:fs";

function readText(path: string): string {
  const r = fs.readFileSync(path);
  return r.isOk() ? r.value() : "";
}

let path: string = "filesystem-missing-file-no-existe.txt";
let exists: boolean = false;
let content: string = "";
let contentLength: number = 0;

exists = fs.existsSync(path);
content = readText(path);
contentLength = content.length;

print("existe=" + numberToString(exists ? 1 : 0));
print("contenido:[" + content + "]");
print("longitud=" + numberToString(contentLength));