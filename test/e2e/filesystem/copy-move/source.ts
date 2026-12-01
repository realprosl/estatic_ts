// filesystem/copy-move — copia y luego mueve un archivo.
//
// Tras fileCopy el original sigue existiendo; tras fileMove el origen
// desaparece y aparece el destino.

import fs from "estatic:fs";

function readText(path: string): string {
  const r = fs.readFileSync(path);
  return r.isOk() ? r.value() : "";
}

let original: string = "filesystem-copy-move-orig.txt";
let copy: string = "filesystem-copy-move-copy.txt";
let moved: string = "filesystem-copy-move-dest.txt";
let existsOrig: boolean = false;
let existsCopy: boolean = false;
let existsCopyAfterMove: boolean = false;
let existsMoved: boolean = false;
let movedContent: string = "";

fs.writeFileSync(original, "contenido X");

fs.copyFileSync(original, copy);
existsOrig = fs.existsSync(original);
existsCopy = fs.existsSync(copy);

fs.renameSync(copy, moved);
existsCopyAfterMove = fs.existsSync(copy);
existsMoved = fs.existsSync(moved);
movedContent = readText(moved);

print("existe_original=" + numberToString(existsOrig ? 1 : 0));
print("existe_copia=" + numberToString(existsCopy ? 1 : 0));
print("copia_tras_mover=" + numberToString(existsCopyAfterMove ? 1 : 0));
print("existe_destino=" + numberToString(existsMoved ? 1 : 0));
print("destino_contenido:[" + movedContent + "]");

fs.unlinkSync(original);
fs.unlinkSync(moved);