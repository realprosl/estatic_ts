// process con la forma de Node (--node-imports).
@include("runtime/lib/process.hpp")
@include("runtime/lib/node/env.hpp")
import { queueMicrotask } from "../timers";
import { hrtimeNs } from "../perf";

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
@cpp_native("ets_node::chdirDir") function nativeChdir(dir: string): number;
@cpp_native("ets_node::killPid") function nativeKill(pid: number, sig: number): number;
@cpp_native("ets_node::rssBytes") function nativeRss(): number;

export interface MemoryUsage {
  rss: number;
  heapTotal: number;
  heapUsed: number;
  external: number;
  arrayBuffers: number;
}

export interface ProcessVersions {
  node: string;
  estatic: string;
}

export class __Hrtime {
  constructor() {}
  bigint(): bigint { return hrtimeNs(); }
}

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
export const version: string = "v22.0.0";
export const versions: ProcessVersions = { node: "22.0.0", estatic: "1.286.0" };
export const hrtime: __Hrtime = new __Hrtime();

export function cwd(): string { return nativeCwd(); }
export function uptime(): number { return nativeUptime(); }

export function chdir(directory: string): boolean {
  return nativeChdir(directory) == 0;
}

export function kill(targetPid: number, signal: number = 15): boolean {
  return nativeKill(targetPid, signal) == 0;
}

export function memoryUsage(): MemoryUsage {
  const rss: number = nativeRss();
  return { rss, heapTotal: rss, heapUsed: rss, external: 0, arrayBuffers: 0 };
}

export function nextTick(callback: () => void): void {
  queueMicrotask(callback);
}

// Sin código, el de process.exitCode.
export function exit(code?: number): never { nativeExit(code ?? nativeExitCode()); while (true) { } }
