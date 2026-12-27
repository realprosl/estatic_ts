// fs.promises y import { promises } from "node:fs": node:fs/promises como miembro de otro módulo.
import { rename, unlink, rmdir, mkdir, rm, cp, copyFile, stat, lstat, access, chmod, symlink, readlink, realpath, mkdtemp, truncate, utimes, readdir, writeFile, appendFile, readFile } from "./fs_promises";
import { Stats, Dirent, EncodingOptions, WriteFileOptions, MakeDirectoryOptions, RmOptions, CopyOptions, ReaddirOptions, ReaddirTypedOptions } from "./fs_shared";
import { Buffer, BufferEncoding } from "./buffer";

export class __fsPromises {
  static rename(from: string, to: string): Promise<void> { return rename(from, to); }
  static unlink(path: string): Promise<void> { return unlink(path); }
  static rmdir(path: string): Promise<void> { return rmdir(path); }
  static mkdir(path: string, options?: MakeDirectoryOptions): Promise<void> { return mkdir(path, options); }
  static rm(path: string, options?: RmOptions): Promise<void> { return rm(path, options); }
  static cp(from: string, to: string, options?: CopyOptions): Promise<void> { return cp(from, to, options); }
  static copyFile(from: string, to: string, mode: number = 0): Promise<void> { return copyFile(from, to, mode); }
  static stat(path: string): Promise<Stats> { return stat(path); }
  static lstat(path: string): Promise<Stats> { return lstat(path); }
  static access(path: string, mode: number = 0): Promise<void> { return access(path, mode); }
  static chmod(path: string, mode: number): Promise<void> { return chmod(path, mode); }
  static symlink(target: string, path: string): Promise<void> { return symlink(target, path); }
  static readlink(path: string): Promise<string> { return readlink(path); }
  static realpath(path: string): Promise<string> { return realpath(path); }
  static mkdtemp(prefix: string): Promise<string> { return mkdtemp(prefix); }
  static truncate(path: string, length: number = 0): Promise<void> { return truncate(path, length); }
  static utimes(path: string, atime: number, mtime: number): Promise<void> { return utimes(path, atime, mtime); }
  static readdir(path: string): Promise<string[]> { return readdir(path); }
  static readdir(path: string, encoding: "utf8" | "utf-8"): Promise<string[]> { return readdir(path, encoding); }
  static readdir(path: string, options: ReaddirOptions): Promise<string[]> { return readdir(path, options); }
  static readdir(path: string, options: ReaddirTypedOptions): Promise<Dirent[]> { return readdir(path, { recursive: options.recursive, withFileTypes: true }); }
  static writeFile(path: string, data: string, encoding: BufferEncoding = "utf8"): Promise<void> { return writeFile(path, data, encoding); }
  static writeFile(path: string, data: string, options: WriteFileOptions): Promise<void> { return writeFile(path, data, options); }
  static writeFile(path: string, data: Buffer): Promise<void> { return writeFile(path, data); }
  static writeFile(path: string, data: Buffer, options: WriteFileOptions): Promise<void> { return writeFile(path, data, options); }
  static appendFile(path: string, data: string, encoding: BufferEncoding = "utf8"): Promise<void> { return appendFile(path, data, encoding); }
  static appendFile(path: string, data: string, options: WriteFileOptions): Promise<void> { return appendFile(path, data, options); }
  static appendFile(path: string, data: Buffer): Promise<void> { return appendFile(path, data); }
  static readFile(path: string): Promise<Buffer> { return readFile(path); }
  static readFile(path: string, encoding: BufferEncoding): Promise<string> { return readFile(path, encoding); }
  static readFile(path: string, options: EncodingOptions): Promise<string> { return readFile(path, options); }
}
