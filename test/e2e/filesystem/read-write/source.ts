// filesystem/read-write — escribe un archivo y lo lee de vuelta.
//
// Helpers expuestos en runtime/ets_file.hpp (Issue #13):
//   - fs.writeFileSync(path, contents) -> boolean
//   - readText(path) -> string
//
// Los helpers usan paths relativos al cwd del runner (test/scratch/e2e/).

import fs from "estatic:fs";

function readText(path: string): string {
  const r = fs.readFileSync(path);
  return r.isOk() ? r.value() : "";
}

let path: string = "filesystem-read-write.txt";
let contents: string = "";
fs.writeFileSync(path, "hola mundo");
contents = readText(path);
print("leido:[" + contents + "]");
fs.unlinkSync(path);