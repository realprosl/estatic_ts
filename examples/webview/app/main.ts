import { configure, run, quit } from "estatic:webview";
import { loadAssets } from "./assets";

function main(): void {
  loadAssets();
  configure("Mi app", 900, 650, false);
  run((name: string, payload: string): string => {
    if (name == "greet") return payload == "" ? "Escribe tu nombre" : "¡Hola, " + payload + "! (desde Estatic)";
    if (name == "quit") { quit(); return "adiós"; }
    return "orden desconocida: " + name;
  });
}
main();
