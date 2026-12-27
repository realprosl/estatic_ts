// node:readline/promises con --node-imports: question devuelve una promesa.
import { Interface as Lines, ReadLineOptions, __ask, __lines as linesOf } from "./readline";
export { ReadLineOptions };
export class Interface {
  readonly __inner: Lines;
  constructor(inner: Lines) { this.__inner = inner; }
  question(query: string): Promise<string> { return Promise.resolve(__ask(this.__inner, query)); }
  close(): void { this.__inner.close(); }
}
export function createInterface(options: ReadLineOptions): Interface { return new Interface(new Lines(options.output !== undefined, options.prompt ?? "> ")); }
export function __lines(from: Interface): AsyncGenerator<string> { return linesOf(from.__inner); }
