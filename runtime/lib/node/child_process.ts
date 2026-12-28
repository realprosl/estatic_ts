// node:child_process con --node-imports y --exceptions: execSync, execFileSync y spawnSync con
// las opciones de Node. Sin `encoding` la salida es un Buffer; con ella, un string.
@include("runtime/lib/node/child_process.hpp")
import { spawn } from "../child_process";
import { NodeError, __nodeFailure, __toNumber } from "./error";
import { Buffer, BufferEncoding, __decode } from "./buffer_throws";
export { spawn };

@cpp_native("ets_node::spawnSync") function nativeSpawnSync(command: string, args: string[], input: string, settings: string[]): string[];
@cpp_native("ets_node::writeError") function nativeWriteError(text: string): void;

export type StdioOption = "pipe" | "inherit" | "ignore";
export interface SpawnOptions { cwd?: string; env?: Record<string, string>; input?: string; stdio?: StdioOption; shell?: boolean }
export interface SpawnTextOptions { encoding: BufferEncoding; cwd?: string; env?: Record<string, string>; input?: string; stdio?: StdioOption; shell?: boolean }

// status es null si lo mató una señal o no arrancó; signal, si terminó por sí solo.
export class SpawnSyncReturns<T> {
  readonly status: number | null; readonly signal: string | null; readonly stdout: T; readonly stderr: T; readonly error: NodeError | undefined;
  constructor(status: number | null, signal: string | null, stdout: T, stderr: T, error: NodeError | undefined) { this.status = status; this.signal = signal; this.stdout = stdout; this.stderr = stderr; this.error = error; }
}
class Finished {
  status: number | null; signal: string | null; stdout: string; stderr: string; error: NodeError | undefined;
  constructor(parts: string[]) {
    this.stdout = parts[1]; this.stderr = parts[2]; this.status = null; this.signal = null; this.error = undefined;
    if (parts[0] != "") this.status = __toNumber(parts[0]); if (parts[3] != "") this.signal = parts[3]; if (parts[4] != "") this.error = __nodeFailure(parts[4]);
  }
}
function launch(command: string, args: string[], options: SpawnOptions): Finished {
  const stdio: string = options.stdio ?? "pipe"; let settings: string[] = [options.cwd ?? "", options.env === undefined ? "false" : "true", stdio, stdio, stdio];
  if (options.env !== undefined) for (const [name, value] of Object.entries(options.env)) settings.push(name + "=" + value);
  if (options.shell ?? false) { let line: string = command; for (const arg of args) line = line + " " + arg; return new Finished(nativeSpawnSync("/bin/sh", ["-c", line], options.input ?? "", settings)); }
  return new Finished(nativeSpawnSync(command, args, options.input ?? "", settings));
}
function plain(options: SpawnTextOptions): SpawnOptions { return { cwd: options.cwd, env: options.env, input: options.input, stdio: options.stdio, shell: options.shell }; }

export function spawnSync(command: string, args: string[] = []): SpawnSyncReturns<Buffer> { return spawnSync(command, args, {}); }
export function spawnSync(command: string, args: string[], options: SpawnOptions): SpawnSyncReturns<Buffer> {
  const r: Finished = launch(command, args, options); return new SpawnSyncReturns<Buffer>(r.status, r.signal, new Buffer(r.stdout), new Buffer(r.stderr), r.error);
}
export function spawnSync(command: string, args: string[], options: SpawnTextOptions): SpawnSyncReturns<string> {
  const r: Finished = launch(command, args, plain(options)); return new SpawnSyncReturns<string>(r.status, r.signal, __decode(r.stdout, options.encoding), __decode(r.stderr, options.encoding), r.error);
}

// La salida del proceso, o el error con el mensaje y el status de Node. El stderr del proceso se
// copia al del programa, salvo que se diga qué hacer con stdio.
function checked(r: Finished, shown: string, options: SpawnOptions): string {
  if (options.stdio === undefined && r.stderr != "") nativeWriteError(r.stderr);
  if (r.error !== undefined) throw r.error;
  if ((r.status ?? 1) != 0) { const failure: NodeError = new NodeError("Command failed: " + shown + (r.stderr == "" ? "" : "\n" + r.stderr)); if (r.status !== null) failure.status = r.status; throw failure; }
  return r.stdout;
}
function execute(command: string, options: SpawnOptions): string { return checked(launch("/bin/sh", ["-c", command], options), command, options); }
function executeFile(file: string, args: string[], options: SpawnOptions): string { let shown: string = file; for (const arg of args) shown = shown + " " + arg; return checked(launch(file, args, options), shown, options); }

export function execSync(command: string): Buffer { return new Buffer(execute(command, {})); }
export function execSync(command: string, options: SpawnOptions): Buffer { return new Buffer(execute(command, options)); }
export function execSync(command: string, options: SpawnTextOptions): string { return __decode(execute(command, plain(options)), options.encoding); }
export function execFileSync(file: string, args: string[] = []): Buffer { return new Buffer(executeFile(file, args, {})); }
export function execFileSync(file: string, args: string[], options: SpawnOptions): Buffer { return new Buffer(executeFile(file, args, options)); }
export function execFileSync(file: string, args: string[], options: SpawnTextOptions): string { return __decode(executeFile(file, args, plain(options)), options.encoding); }
