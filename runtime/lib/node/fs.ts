// node:fs con --node-imports y --exceptions: las mismas operaciones que node:fs/promises, a la
// vista de runtime/lib/node/fs.hpp. Lo que falla lanza un NodeError (code, errno, syscall, path).
@include("runtime/lib/node/fs.hpp")
@include("runtime/lib/fs_watch.hpp")
import { Stats, Dirent, EncodingOptions, WriteFileOptions, MakeDirectoryOptions, RmOptions, CopyOptions, ReaddirOptions, ReaddirTypedOptions, FsConstants, __dirents, __flag, __number, __writeArguments } from "./fs_shared";
import { Buffer, BufferEncoding, __decode, __encode } from "./buffer_throws";
import { __take } from "./throw";
import { __toNumber } from "./error";
import { __fsPromises } from "./fs_class";
export { Stats, Dirent, WriteFlag, WriteFileOptions, MakeDirectoryOptions, RmOptions, CopyOptions } from "./fs_shared";
export { __fsPromises as promises };
@cpp_native("ets_node::run") function nativeRun(operation: string, args: string[]): Result<string[], string>;
@cpp_native("ets_node::exists") function nativeExists(path: string): boolean;
@cpp_native("ets_fs_lib::watchStart") function nativeWatchStart(path: string, callback: (name: string, kind: number) => void, recursive: boolean): number;
@cpp_native("ets_fs_lib::watchStop") function nativeWatchStop(id: number): void;
function call(operation: string, args: string[]): string[] { return __take(nativeRun(operation, args)); }

export const constants: FsConstants = { F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1, COPYFILE_EXCL: 1 };
export function existsSync(path: string): boolean { return nativeExists(path); }
export function renameSync(from: string, to: string): void { call("rename", [from, to]); }
export function unlinkSync(path: string): void { call("unlink", [path]); }
export function rmdirSync(path: string): void { call("rmdir", [path]); }
export function mkdirSync(path: string, options?: MakeDirectoryOptions): void { call("mkdir", [path, __flag(options === undefined ? undefined : options.recursive), __number(options === undefined ? 511 : options.mode ?? 511)]); }
export function rmSync(path: string, options?: RmOptions): void { call("rm", [path, __flag(options === undefined ? undefined : options.recursive), __flag(options === undefined ? undefined : options.force)]); }
export function cpSync(from: string, to: string, options?: CopyOptions): void { call("cp", [from, to, __flag(options === undefined ? undefined : options.recursive), __flag(options === undefined ? true : options.force ?? true)]); }
export function copyFileSync(from: string, to: string, mode: number = 0): void { call("copy", [from, to, __flag(mode % 2 == 1)]); }
export function statSync(path: string): Stats { const r: string[] = call("stat", [path]); return new Stats(r); }
export function lstatSync(path: string): Stats { const r: string[] = call("lstat", [path]); return new Stats(r); }
export function accessSync(path: string, mode: number = 0): void { call("access", [path, __number(mode)]); }
export function chmodSync(path: string, mode: number): void { call("chmod", [path, __number(mode)]); }
export function symlinkSync(target: string, path: string): void { call("symlink", [target, path]); }
export function readlinkSync(path: string): string { const r: string[] = call("readlink", [path]); return r[0]; }
export function realpathSync(path: string): string { const r: string[] = call("realpath", [path]); return r[0]; }
export function mkdtempSync(prefix: string): string { const r: string[] = call("mkdtemp", [prefix]); return r[0]; }
export function truncateSync(path: string, length: number = 0): void { call("truncate", [path, __number(length)]); }
export function utimesSync(path: string, atime: number, mtime: number): void { call("utimes", [path, __number(atime), __number(mtime)]); }
export function readdirSync(path: string): string[] { return call("readdir", [path, "false", "false"]); }
export function readdirSync(path: string, encoding: "utf8" | "utf-8"): string[] { return call("readdir", [path, "false", "false"]); }
export function readdirSync(path: string, options: ReaddirOptions): string[] { return call("readdir", [path, __flag(options.recursive), "false"]); }
export function readdirSync(path: string, options: ReaddirTypedOptions): Dirent[] { const r: string[] = call("readdir", [path, __flag(options.recursive), "true"]); return __dirents(r); }
export function writeFileSync(path: string, data: string, encoding: BufferEncoding = "utf8"): void { call("write", __writeArguments(path, __encode(data, encoding), {}, "w")); }
export function writeFileSync(path: string, data: string, options: WriteFileOptions): void { call("write", __writeArguments(path, __encode(data, options.encoding ?? "utf8"), options, "w")); }
export function writeFileSync(path: string, data: Buffer): void { call("write", __writeArguments(path, data.__bytes, {}, "w")); }
export function writeFileSync(path: string, data: Buffer, options: WriteFileOptions): void { call("write", __writeArguments(path, data.__bytes, options, "w")); }
export function appendFileSync(path: string, data: string, encoding: BufferEncoding = "utf8"): void { call("write", __writeArguments(path, __encode(data, encoding), {}, "a")); }
export function appendFileSync(path: string, data: string, options: WriteFileOptions): void { call("write", __writeArguments(path, __encode(data, options.encoding ?? "utf8"), options, "a")); }
export function appendFileSync(path: string, data: Buffer): void { call("write", __writeArguments(path, data.__bytes, {}, "a")); }
export function readFileSync(path: string): Buffer { const r: string[] = call("read", [path]); return new Buffer(r[0]); }
export function readFileSync(path: string, encoding: BufferEncoding): string { const r: string[] = call("read", [path]); return __decode(r[0], encoding); }
export function readFileSync(path: string, options: EncodingOptions): string { const r: string[] = call("read", [path]); return __decode(r[0], options.encoding); }
// Un descriptor en vez de una ruta: readFileSync(0, "utf8") lee la entrada estándar.
export function readFileSync(fd: number): Buffer { const r: string[] = call("readFd", [__number(fd)]); return new Buffer(r[0]); }
export function readFileSync(fd: number, encoding: BufferEncoding): string { const r: string[] = call("readFd", [__number(fd)]); return __decode(r[0], encoding); }

export function openSync(path: string, flags: string = "r", mode: number = 438): number {
  const r: string[] = call("open", [path, flags, __number(mode)]);
  return __toNumber(r[0]);
}

export function closeSync(fd: number): void {
  call("close", [__number(fd)]);
}

export function readSync(fd: number, buffer: Buffer, offset: number = 0, length?: number, position: number | null = null): number {
  const want: number = length !== undefined ? length : buffer.length - offset;
  if (want <= 0) return 0;
  const r: string[] = call("readSlice", [__number(fd), __number(want), __number(position === null ? -1 : position)]);
  const got: string = r[0];
  if (got.length > 0) buffer.write(got, offset, got.length, "latin1");
  return got.length;
}

export function writeSync(fd: number, data: string, position: number | null = null, encoding: BufferEncoding = "utf8"): number {
  const encoded: string = __encode(data, encoding);
  const r: string[] = call("writeSlice", [__number(fd), encoded, __number(position === null ? -1 : position)]);
  return __toNumber(r[0]);
}

export function writeSync(fd: number, buffer: Buffer, offset: number = 0, length?: number, position: number | null = null): number {
  const slice: Buffer = buffer.subarray(offset, length !== undefined ? offset + length : buffer.length);
  const r: string[] = call("writeSlice", [__number(fd), slice.__bytes, __number(position === null ? -1 : position)]);
  return __toNumber(r[0]);
}

export interface WatchOptions {
  recursive?: boolean;
}

export class FSWatcher {
  readonly __id: number;
  constructor(id: number) { this.__id = id; }
  close(): void { if (this.__id > 0) nativeWatchStop(this.__id); }
}

export function watch(path: string, listener: (eventType: string, filename: string) => void): FSWatcher {
  const id: number = nativeWatchStart(path, (name: string, kind: number): void => {
    listener(kind == 1 ? "rename" : "change", name);
  }, false);
  return new FSWatcher(id);
}

export function watch(path: string, options: WatchOptions, listener: (eventType: string, filename: string) => void): FSWatcher {
  const id: number = nativeWatchStart(path, (name: string, kind: number): void => {
    listener(kind == 1 ? "rename" : "change", name);
  }, options.recursive === true);
  return new FSWatcher(id);
}

