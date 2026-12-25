// Tipos y opciones comunes a node:fs y node:fs/promises.
import { BufferEncoding } from "./buffer";
import { __toNumber } from "./error";

export type WriteFlag = "w" | "wx" | "w+" | "wx+" | "a" | "ax" | "a+" | "ax+";
export interface EncodingOptions { encoding: BufferEncoding }
export interface WriteFileOptions { encoding?: BufferEncoding; flag?: WriteFlag; mode?: number }
export interface MakeDirectoryOptions { recursive?: boolean; mode?: number }
export interface RmOptions { recursive?: boolean; force?: boolean }
export interface CopyOptions { recursive?: boolean; force?: boolean }
export interface ReaddirOptions { encoding?: "utf8" | "utf-8"; recursive?: boolean }
export interface ReaddirTypedOptions { encoding?: "utf8" | "utf-8"; recursive?: boolean; withFileTypes: true }

export interface FsConstants { F_OK: number; R_OK: number; W_OK: number; X_OK: number; COPYFILE_EXCL: number }

export class Stats {
  readonly __kind: string; readonly size: number; readonly mode: number; readonly atimeMs: number; readonly mtimeMs: number; readonly ctimeMs: number;
  readonly ino: number; readonly nlink: number; readonly uid: number; readonly gid: number; readonly dev: number;
  constructor(parts: string[]) {
    this.__kind = parts[0]; this.size = __toNumber(parts[1]); this.mode = __toNumber(parts[2]); this.atimeMs = __toNumber(parts[3]); this.mtimeMs = __toNumber(parts[4]); this.ctimeMs = __toNumber(parts[5]);
    this.ino = __toNumber(parts[6]); this.nlink = __toNumber(parts[7]); this.uid = __toNumber(parts[8]); this.gid = __toNumber(parts[9]); this.dev = __toNumber(parts[10]);
  }
  isFile(): boolean { return this.__kind == "file"; }
  isDirectory(): boolean { return this.__kind == "dir"; }
  isSymbolicLink(): boolean { return this.__kind == "link"; }
  isFIFO(): boolean { return this.__kind == "fifo"; }
  isSocket(): boolean { return this.__kind == "socket"; }
  isCharacterDevice(): boolean { return this.__kind == "char"; }
  isBlockDevice(): boolean { return this.__kind == "block"; }
}
export class Dirent {
  readonly name: string; readonly parentPath: string; readonly __kind: string;
  constructor(name: string, parentPath: string, kind: string) { this.name = name; this.parentPath = parentPath; this.__kind = kind; }
  isFile(): boolean { return this.__kind == "file"; }
  isDirectory(): boolean { return this.__kind == "dir"; }
  isSymbolicLink(): boolean { return this.__kind == "link"; }
  isFIFO(): boolean { return this.__kind == "fifo"; }
  isSocket(): boolean { return this.__kind == "socket"; }
  isCharacterDevice(): boolean { return this.__kind == "char"; }
  isBlockDevice(): boolean { return this.__kind == "block"; }
}
export function __dirents(parts: string[]): Dirent[] { let found: Dirent[] = []; for (let at: number = 0; at + 2 < parts.length; at = at + 3) found.push(new Dirent(parts[at], parts[at + 1], parts[at + 2])); return found; }
export function __flag(value: boolean | undefined): string { return (value ?? false) ? "true" : "false"; }
export function __number(value: number): string { return `${value}`; }
export function __writeArguments(path: string, bytes: string, options: WriteFileOptions, flag: WriteFlag): string[] { return [path, bytes, options.flag ?? flag, __number(options.mode ?? 438)]; }
