import { inspectTokens } from "./lexer";
import { argument, argumentCount } from "estatic:process/args";
import { readFileSync } from "estatic:fs";

function demonstrateLexer(source: string): void {
  print(inspectTokens(source));
}

// demo [fuente] | demo --file <ruta> (una fuente grande no cabe en argv).
function input(): string {
  if (argumentCount() > 2 && argument(1) == "--file") { const file = readFileSync(argument(2)); return file.isOk() ? file.value() : ""; }
  return argumentCount() > 1 ? argument(1) : "const answer: number = 42;\nprint(answer);";
}
demonstrateLexer(input());
