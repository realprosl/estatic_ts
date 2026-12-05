import { configure, serveDirectory, quit, runAsync } from "estatic:webview";

async function slowGreeting(name: string): Promise<string> {
  await sleep(1500);
  return "¡Hola, " + name + "! (tras 1,5 s)";
}

function main(): void {
  if (!serveDirectory("dist")) { print("Falta dist/index.html"); return; }
  configure("Async", 900, 650, false);
  runAsync(async (name: string, payload: string): Promise<string> => {
    if (name == "quit") { quit(); return "adiós"; }
    if (payload == "") return "Escribe tu nombre";
    return await slowGreeting(payload);
  });
}
main();
