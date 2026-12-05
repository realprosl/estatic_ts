// Convierte una carpeta dist/ en un módulo con los ficheros embebidos:
//   embed <carpeta> <salida.ts>
import { argument, argumentCount } from "estatic:process/args";
import { listFiles, fileBase64, writeFile } from "estatic:webview";

function main(): void {
  if (argumentCount() < 3) { print("Uso: embed <carpeta> <salida.ts>"); return; }
  const root: string = argument(1);
  const output: string = argument(2);
  let lines: string[] = ["// Generado por examples/webview/embed/embed.ts. No editar.", "import { addAssetChunk } from \"estatic:webview\";", "", "export function loadAssets(): void {"];
  let count: number = 0;
  for (const path of listFiles(root).split("\n")) {
    if (path == "") continue;
    const encoded: string = fileBase64(root + path);
    let start: number = 0;
    while (start == 0 || start < encoded.length) {
      let end: number = start + 12000;
      if (end > encoded.length) end = encoded.length;
      lines.push("  addAssetChunk(" + JSON.stringify(path) + ", \"" + encoded.slice(start, end) + "\");");
      start = start + 12000;
    }
    count = count + 1;
    print("embebido " + path);
  }
  if (count == 0) { print("No hay ficheros en " + root); return; }
  lines.push("}");
  if (!writeFile(output, lines.join("\n") + "\n")) print("No se pudo escribir " + output);
}
main();
