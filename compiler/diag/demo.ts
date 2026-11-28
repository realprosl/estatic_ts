import { inspectSource } from "./source";
import { argument, argumentCount, exitProcess } from "estatic:process/args";

if (argumentCount() == 1) print(inspectSource('const text=`Hola ${1+2}`; print(text);', "<demo>"));
else {
  // Pairs allow checking independent files sequentially in the same process.
  // A source longer than one argv string (128 KiB on Linux) arrives as
  // "@chunks:N" followed by N pieces and then the name.
  let i: number = 1;
  while (i < argumentCount()) {
    let source: string = argument(i); i = i + 1;
    if (source.startsWith("@chunks:")) {
      let count: number = 0; for (let at: number = 8; at < source.length; at = at + 1) count = count * 10 + (source.charCodeAt(at) - 48);
      source = "";
      for (let k: number = 0; k < count; k = k + 1) { source = source + argument(i); i = i + 1; }
    }
    if (i >= argumentCount()) { print("Expected source/name pairs"); exitProcess(2); }
    print(inspectSource(source, argument(i))); i = i + 1;
  }
}
