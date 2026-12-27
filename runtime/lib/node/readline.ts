// node:readline con --node-imports: líneas de la entrada estándar. Leer una línea bloquea el
// programa hasta que llega, también a los temporizadores.
@include("runtime/lib/node/readline.hpp")
@cpp_native("ets_node::readInputLine") function nativeLine(): string[];
@cpp_native("ets_node::writeOutput") function nativeWrite(text: string): void;

export interface ReadLineOptions { input: ProcessReadable; output?: ProcessWritable; terminal?: boolean; crlfDelay?: number; prompt?: string; historySize?: number }
export class __ReadLineState { closed: boolean = false; reading: boolean = false; lines: ((line: string) => void)[] = []; ends: (() => void)[] = []; }

export class Interface {
  readonly __state: rc<__ReadLineState>; readonly __writes: boolean; readonly __prompt: string;
  constructor(writes: boolean, prompt: string) { this.__state = new __ReadLineState(); this.__writes = writes; this.__prompt = prompt; }
  on(event: "line", go: (line: string) => void): void { if (this.__state.closed) return; this.__state.lines.push(go); if (!this.__state.reading) { this.__state.reading = true; pump(this.__state); } }
  on(event: "close", go: () => void): void { if (this.__state.closed) return; this.__state.ends.push(go); }
  question(query: string, go: (answer: string) => void): void { const state: rc<__ReadLineState> = this.__state; if (this.__writes) nativeWrite(query); setTimeout((): void => { const line: string[] = nativeLine(); if (line.length > 0) go(line[0]); else finish(state); }, 0); }
  prompt(): void { if (this.__writes) nativeWrite(this.__prompt); }
  write(text: string): void { if (this.__writes) nativeWrite(text); }
  close(): void { finish(this.__state); }
}
function finish(state: rc<__ReadLineState>): void { if (state.closed) return; state.closed = true; const ends: (() => void)[] = state.ends; state.lines = []; state.ends = []; for (const go of ends) go(); }
function pump(state: rc<__ReadLineState>): void {
  setTimeout((): void => {
    if (state.closed) return; const line: string[] = nativeLine(); if (line.length == 0) { finish(state); return; }
    const lines: ((line: string) => void)[] = state.lines; for (const go of lines) go(line[0]); pump(state);
  }, 0);
}
export function createInterface(options: ReadLineOptions): Interface { return new Interface(options.output !== undefined, options.prompt ?? "> "); }
// for await (const linea of rl)
export async function* __lines(from: Interface): AsyncGenerator<string> { const state: rc<__ReadLineState> = from.__state; while (!state.closed) { const line: string[] = nativeLine(); if (line.length == 0) { finish(state); return; } yield line[0]; } }
export function __ask(from: Interface, query: string): string { if (from.__writes) nativeWrite(query); const line: string[] = nativeLine(); if (line.length == 0) finish(from.__state); return line.length > 0 ? line[0] : ""; }
