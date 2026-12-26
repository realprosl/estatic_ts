// node:os con --node-imports.
@include("runtime/lib/node/os.hpp")
@include("runtime/lib/process.hpp")
@cpp_native("ets_node::osType") function nativeType(): string;
@cpp_native("ets_node::osRelease") function nativeRelease(): string;
@cpp_native("ets_node::osVersion") function nativeVersion(): string;
@cpp_native("ets_node::osMachine") function nativeMachine(): string;
@cpp_native("ets_node::osHostname") function nativeHostname(): string;
@cpp_native("ets_node::osHome") function nativeHome(): string;
@cpp_native("ets_node::osUser") function nativeUser(): string[];
@cpp_native("ets_node::osUid") function nativeUid(): number;
@cpp_native("ets_node::osGid") function nativeGid(): number;
@cpp_native("ets_node::osParallelism") function nativeParallelism(): number;
@cpp_native("ets_node::osTotalMemory") function nativeTotal(): number;
@cpp_native("ets_node::osFreeMemory") function nativeFree(): number;
@cpp_native("ets_node::osUptime") function nativeUptime(): number;
@cpp_native("ets_node::osLoad") function nativeLoad(): number[];
@cpp_native("ets_node::arch") function nativeArch(): string;
@cpp_native("ets_process_lib::platform") function nativePlatform(): string;
@cpp_native("ets_node::hasEnv") function nativeHasEnv(name: string): boolean;
@cpp_native("ets_node::getEnv") function nativeGetEnv(name: string): string;

export { osName as type };
export const EOL: string = "\n";
export const devNull: string = "/dev/null";
export interface UserInfo { username: string; uid: number; gid: number; shell: string; homedir: string }

export function platform(): string { return nativePlatform(); }
function osName(): string { return nativeType(); }
export function arch(): string { return nativeArch(); }
export function release(): string { return nativeRelease(); }
export function version(): string { return nativeVersion(); }
export function machine(): string { return nativeMachine(); }
export function hostname(): string { return nativeHostname(); }
export function homedir(): string { return nativeHome(); }
export function endianness(): string { return "LE"; }
export function availableParallelism(): number { return nativeParallelism(); }
export function totalmem(): number { return nativeTotal(); }
export function freemem(): number { return nativeFree(); }
export function uptime(): number { return nativeUptime(); }
export function loadavg(): number[] { return nativeLoad(); }
export function userInfo(): UserInfo { const user: string[] = nativeUser(); return { username: user[0], uid: nativeUid(), gid: nativeGid(), shell: user[2], homedir: user[1] }; }
export function tmpdir(): string {
  for (const name of ["TMPDIR", "TMP", "TEMP"]) if (nativeHasEnv(name) && nativeGetEnv(name) != "") { const path: string = nativeGetEnv(name); return path.length > 1 && path.endsWith("/") ? path.slice(0, path.length - 1) : path; }
  return "/tmp";
}
