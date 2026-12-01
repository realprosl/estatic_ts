// filesystem/remove — fileRemove borra un archivo y devuelve boolean.
//
// Verifica que tras remove, fileExists devuelve false y que fileRemove
// sobre un archivo inexistente devuelve false (sin abortar).

import fs from "estatic:fs";

let path: string = "filesystem-remove.txt";
let existsBefore: boolean = false;
let removed: boolean = false;
let existsAfter: boolean = false;
let secondRemove: boolean = false;

fs.writeFileSync(path, "adios");
existsBefore = fs.existsSync(path);
removed = fs.unlinkSync(path).isOk();
existsAfter = fs.existsSync(path);
secondRemove = fs.unlinkSync(path).isOk();

print("existe_antes=" + numberToString(existsBefore ? 1 : 0));
print("borrado=" + numberToString(removed ? 1 : 0));
print("existe_despues=" + numberToString(existsAfter ? 1 : 0));
print("segundo_borrado=" + numberToString(secondRemove ? 1 : 0));