// process con la forma de Node (--node-imports). Se usa como módulo entero: process.cwd(),
// process.argv… process.env.X, process.argv[n] y process.exitCode los traduce
// compiler/modules/node-imports.ts a node/env.ts.
@include("runtime/lib/process.hpp")
@include("runtime/lib/node/env.hpp")
@cpp_native("ets_node::nodeArgv") function nativeArgv(): string[];
@cpp_native("ets_node::executable") function nativeExecutable(): string;
@cpp_native("ets_node::exitCode") function nativeExitCode(): number;
@cpp_native("ets_node::exitNow") function nativeExit(code: number): void;
@cpp_native("ets_process_lib::cwd") function nativeCwd(): string;
@cpp_native("ets_process_lib::pid") function nativePid(): number;
@cpp_native("ets_process_lib::platform") function nativePlatform(): string;
@cpp_native("ets_process_lib::env") function nativeEnv(): Record<string, string>;
@cpp_native("ets_process_lib::stdinStream") function nativeStdin(): ProcessReadable;
@cpp_native("ets_process_lib::stdoutStream") function nativeStdout(): ProcessWritable;
@cpp_native("ets_process_lib::stderrStream") function nativeStderr(): ProcessWritable;
@cpp_native("ets_node::parentPid") function nativeParentPid(): number;
@cpp_native("ets_node::arch") function nativeArch(): string;
@cpp_native("ets_node::uptime") function nativeUptime(): number;

// argv[0] y argv[1] son el programa; los argumentos empiezan en argv[2].
export const argv: string[] = nativeArgv();
export const execPath: string = nativeExecutable();
export const env: Record<string, string> = nativeEnv();
export const platform: string = nativePlatform();
export const arch: string = nativeArch();
export const pid: number = nativePid();
export const ppid: number = nativeParentPid();
export const stdin: ProcessReadable = nativeStdin();
export const stdout: ProcessWritable = nativeStdout();
export const stderr: ProcessWritable = nativeStderr();

export function cwd(): string { return nativeCwd(); }
export function uptime(): number { return nativeUptime(); }
// Sin código, el de process.exitCode.
export function exit(code?: number): never { nativeExit(code ?? nativeExitCode()); while (true) { } }
