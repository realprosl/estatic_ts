// node:fs/promises con --node-imports y --exceptions: las operaciones de node/fs.hpp en un hilo
// aparte. Lo que falla lanza un NodeError (code, errno, syscall, path), como en Node.
@include("runtime/lib/node/fs_async.hpp")
import { Stats, Dirent, EncodingOptions, WriteFileOptions, MakeDirectoryOptions, RmOptions, CopyOptions, ReaddirOptions, ReaddirTypedOptions, FsConstants, __dirents, __flag, __number, __writeArguments } from "./fs_shared";
import { Buffer, BufferEncoding, __decode, __encode } from "./buffer_throws";
import { __take } from "./throw";
export { Stats, Dirent, WriteFlag, WriteFileOptions, MakeDirectoryOptions, RmOptions, CopyOptions } from "./fs_shared";
@cpp_native("ets_node::runAsync") function nativeRunAsync(operation: string, args: string[]): Promise<Result<string[], string>>;
async function callAsync(operation: string, args: string[]): Promise<string[]> { return __take(await nativeRunAsync(operation, args)); }

export const constants: FsConstants = { F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1, COPYFILE_EXCL: 1 };
export async function rename(from: string, to: string): Promise<void> { await callAsync("rename", [from, to]); }
export async function unlink(path: string): Promise<void> { await callAsync("unlink", [path]); }
export async function rmdir(path: string): Promise<void> { await callAsync("rmdir", [path]); }
export async function mkdir(path: string, options?: MakeDirectoryOptions): Promise<void> { await callAsync("mkdir", [path, __flag(options === undefined ? undefined : options.recursive), __number(options === undefined ? 511 : options.mode ?? 511)]); }
export async function rm(path: string, options?: RmOptions): Promise<void> { await callAsync("rm", [path, __flag(options === undefined ? undefined : options.recursive), __flag(options === undefined ? undefined : options.force)]); }
export async function cp(from: string, to: string, options?: CopyOptions): Promise<void> { await callAsync("cp", [from, to, __flag(options === undefined ? undefined : options.recursive), __flag(options === undefined ? true : options.force ?? true)]); }
export async function copyFile(from: string, to: string, mode: number = 0): Promise<void> { await callAsync("copy", [from, to, __flag(mode % 2 == 1)]); }
export async function stat(path: string): Promise<Stats> { const r: string[] = await callAsync("stat", [path]); return new Stats(r); }
export async function lstat(path: string): Promise<Stats> { const r: string[] = await callAsync("lstat", [path]); return new Stats(r); }
export async function access(path: string, mode: number = 0): Promise<void> { await callAsync("access", [path, __number(mode)]); }
export async function chmod(path: string, mode: number): Promise<void> { await callAsync("chmod", [path, __number(mode)]); }
export async function symlink(target: string, path: string): Promise<void> { await callAsync("symlink", [target, path]); }
export async function readlink(path: string): Promise<string> { const r: string[] = await callAsync("readlink", [path]); return r[0]; }
export async function realpath(path: string): Promise<string> { const r: string[] = await callAsync("realpath", [path]); return r[0]; }
export async function mkdtemp(prefix: string): Promise<string> { const r: string[] = await callAsync("mkdtemp", [prefix]); return r[0]; }
export async function truncate(path: string, length: number = 0): Promise<void> { await callAsync("truncate", [path, __number(length)]); }
export async function utimes(path: string, atime: number, mtime: number): Promise<void> { await callAsync("utimes", [path, __number(atime), __number(mtime)]); }
export async function readdir(path: string): Promise<string[]> { return await callAsync("readdir", [path, "false", "false"]); }
export async function readdir(path: string, encoding: "utf8" | "utf-8"): Promise<string[]> { return await callAsync("readdir", [path, "false", "false"]); }
export async function readdir(path: string, options: ReaddirOptions): Promise<string[]> { return await callAsync("readdir", [path, __flag(options.recursive), "false"]); }
export async function readdir(path: string, options: ReaddirTypedOptions): Promise<Dirent[]> { const r: string[] = await callAsync("readdir", [path, __flag(options.recursive), "true"]); return __dirents(r); }
export async function writeFile(path: string, data: string, encoding: BufferEncoding = "utf8"): Promise<void> { await callAsync("write", __writeArguments(path, __encode(data, encoding), {}, "w")); }
export async function writeFile(path: string, data: string, options: WriteFileOptions): Promise<void> { await callAsync("write", __writeArguments(path, __encode(data, options.encoding ?? "utf8"), options, "w")); }
export async function writeFile(path: string, data: Buffer): Promise<void> { await callAsync("write", __writeArguments(path, data.__bytes, {}, "w")); }
export async function writeFile(path: string, data: Buffer, options: WriteFileOptions): Promise<void> { await callAsync("write", __writeArguments(path, data.__bytes, options, "w")); }
export async function appendFile(path: string, data: string, encoding: BufferEncoding = "utf8"): Promise<void> { await callAsync("write", __writeArguments(path, __encode(data, encoding), {}, "a")); }
export async function appendFile(path: string, data: string, options: WriteFileOptions): Promise<void> { await callAsync("write", __writeArguments(path, __encode(data, options.encoding ?? "utf8"), options, "a")); }
export async function appendFile(path: string, data: Buffer): Promise<void> { await callAsync("write", __writeArguments(path, data.__bytes, {}, "a")); }
export async function readFile(path: string): Promise<Buffer> { const r: string[] = await callAsync("read", [path]); return new Buffer(r[0]); }
export async function readFile(path: string, encoding: BufferEncoding): Promise<string> { const r: string[] = await callAsync("read", [path]); return __decode(r[0], encoding); }
export async function readFile(path: string, options: EncodingOptions): Promise<string> { const r: string[] = await callAsync("read", [path]); return __decode(r[0], options.encoding); }
