// node:buffer: almacenamiento de bytes, codificaciones y lectura/escritura binaria. Como en Node,
// subarray y slice son vistas: comparten los bytes, y lo que se escribe en una se ve en las demás.
// Los errores de rango los lanza buffer_throws.ts, que es lo que se importa con --exceptions.
@include("runtime/lib/node/buffer.hpp")
@cpp_native("ets_node::decode") function nativeDecode(bytes: string, encoding: string): string;
@cpp_native("ets_node::encode") function nativeEncode(text: string, encoding: string): string;
@cpp_native("ets_node::allocBytes") function nativeAllocBytes(size: number, fill: string): string;
@cpp_native("ets_node::allocFillByte") function nativeAllocFillByte(size: number, value: number): string;
@cpp_native("ets_node::fromNumbers") function nativeFromNumbers(values: constRef<number[]>): string;
@cpp_native("ets_node::clampIndex") function nativeClamp(index: number, length: number): number;
@cpp_native("ets_node::viewBytes") function nativeViewBytes(bytes: constRef<string>, from: number, count: number): string;
@cpp_native("ets_node::viewText") function nativeViewText(bytes: constRef<string>, from: number, count: number, encoding: string): string;
@cpp_native("ets_node::compareViews") function nativeCompare(a: constRef<string>, aFrom: number, aCount: number, b: constRef<string>, bFrom: number, bCount: number): number;
@cpp_native("ets_node::indexOfBytes") function nativeIndexOf(bytes: constRef<string>, from: number, count: number, needle: string, offset: number): number;
@cpp_native("ets_node::byteAt") function nativeByteAt(bytes: constRef<string>, from: number, count: number, index: number): number;
@cpp_native("ets_node::readInt") function nativeReadInt(bytes: constRef<string>, from: number, count: number, offset: number, width: number, bigEndian: boolean, isSigned: boolean): number;
@cpp_native("ets_node::writeInt") function nativeWriteInt(bytes: ref<string>, from: number, count: number, value: number, offset: number, width: number, bigEndian: boolean, isSigned: boolean): number;
@cpp_native("ets_node::copyBytes") function nativeCopyBytes(target: ref<string>, targetFrom: number, targetCount: number, source: constRef<string>, sourceFrom: number, sourceCount: number, targetStart: number, sourceStart: number, sourceEnd: number): number;
@cpp_native("ets_node::readFloat") function nativeReadFloat(bytes: constRef<string>, from: number, count: number, offset: number, bigEndian: boolean): number;
@cpp_native("ets_node::readDouble") function nativeReadDouble(bytes: constRef<string>, from: number, count: number, offset: number, bigEndian: boolean): number;
@cpp_native("ets_node::writeFloat") function nativeWriteFloat(bytes: ref<string>, from: number, count: number, value: number, offset: number, bigEndian: boolean): number;
@cpp_native("ets_node::writeDouble") function nativeWriteDouble(bytes: ref<string>, from: number, count: number, value: number, offset: number, bigEndian: boolean): number;
@cpp_native("ets_node::fillRange") function nativeFillRange(bytes: ref<string>, from: number, count: number, pattern: string, offset: number, end: number): void;
import { bytesToRawString, rawStringToBytes } from "../encoding";

export type BufferEncoding = "utf8" | "utf-8" | "ascii" | "latin1" | "binary" | "base64" | "base64url" | "hex";

export class __BufferState {
  bytes: string;
  constructor(bytes: string) { this.bytes = bytes; }
}

export class Buffer {
  readonly __state: rc<__BufferState>; readonly __offset: number; readonly length: number;
  constructor(bytes: string) { this.__offset = 0; this.length = bytes.length; this.__state = new __BufferState(bytes); }
  constructor(state: rc<__BufferState>, offset: number, length: number) { this.__state = state; this.__offset = offset; this.length = length; }
  get __bytes(): string { return nativeViewBytes(this.__state.bytes, this.__offset, this.length); }
  toUint8Array(): Uint8Array { return rawStringToBytes(this.__bytes); }
  toString(encoding: BufferEncoding = "utf8"): string { return nativeViewText(this.__state.bytes, this.__offset, this.length, encoding); }
  equals(other: Buffer): boolean { return this.compare(other) == 0; }
  compare(other: Buffer): number { return nativeCompare(this.__state.bytes, this.__offset, this.length, other.__state.bytes, other.__offset, other.length); }
  subarray(start: number = 0, end?: number): Buffer {
    const from: number = nativeClamp(start, this.length); const to: number = end !== undefined ? nativeClamp(end, this.length) : this.length;
    return new Buffer(this.__state, this.__offset + from, to > from ? to - from : 0);
  }
  slice(start: number = 0, end?: number): Buffer { return this.subarray(start, end); }
  at(index: number): number | undefined { const v: number = nativeByteAt(this.__state.bytes, this.__offset, this.length, index); return v < 0 ? undefined : v; }
  __indexOf(needle: string, byteOffset: number): number { return nativeIndexOf(this.__state.bytes, this.__offset, this.length, needle, byteOffset); }
  indexOf(value: string, byteOffset: number = 0, encoding: BufferEncoding = "utf8"): number { return this.__indexOf(nativeEncode(value, encoding), byteOffset); }
  indexOf(value: Buffer, byteOffset: number = 0): number { return this.__indexOf(value.__bytes, byteOffset); }
  indexOf(value: number, byteOffset: number = 0): number { return this.__indexOf(nativeAllocFillByte(1, value), byteOffset); }
  includes(value: string, byteOffset: number = 0, encoding: BufferEncoding = "utf8"): boolean { return this.indexOf(value, byteOffset, encoding) >= 0; }
  includes(value: Buffer, byteOffset: number = 0): boolean { return this.indexOf(value, byteOffset) >= 0; }
  includes(value: number, byteOffset: number = 0): boolean { return this.indexOf(value, byteOffset) >= 0; }
  readUInt8(offset: number = 0): number { return nativeReadInt(this.__state.bytes, this.__offset, this.length, offset, 1, true, false); }
  readInt8(offset: number = 0): number { return nativeReadInt(this.__state.bytes, this.__offset, this.length, offset, 1, true, true); }
  readUInt16BE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, this.__offset, this.length, offset, 2, true, false); }
  readUInt16LE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, this.__offset, this.length, offset, 2, false, false); }
  readInt16BE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, this.__offset, this.length, offset, 2, true, true); }
  readInt16LE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, this.__offset, this.length, offset, 2, false, true); }
  readUInt32BE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, this.__offset, this.length, offset, 4, true, false); }
  readUInt32LE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, this.__offset, this.length, offset, 4, false, false); }
  readInt32BE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, this.__offset, this.length, offset, 4, true, true); }
  readInt32LE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, this.__offset, this.length, offset, 4, false, true); }
  readFloatBE(offset: number = 0): number { return nativeReadFloat(this.__state.bytes, this.__offset, this.length, offset, true); }
  readFloatLE(offset: number = 0): number { return nativeReadFloat(this.__state.bytes, this.__offset, this.length, offset, false); }
  readDoubleBE(offset: number = 0): number { return nativeReadDouble(this.__state.bytes, this.__offset, this.length, offset, true); }
  readDoubleLE(offset: number = 0): number { return nativeReadDouble(this.__state.bytes, this.__offset, this.length, offset, false); }
  writeUInt8(value: number, offset: number = 0): number { return this.__write(value, offset, 1, true, false); }
  writeInt8(value: number, offset: number = 0): number { return this.__write(value, offset, 1, true, true); }
  writeUInt16BE(value: number, offset: number = 0): number { return this.__write(value, offset, 2, true, false); }
  writeUInt16LE(value: number, offset: number = 0): number { return this.__write(value, offset, 2, false, false); }
  writeInt16BE(value: number, offset: number = 0): number { return this.__write(value, offset, 2, true, true); }
  writeInt16LE(value: number, offset: number = 0): number { return this.__write(value, offset, 2, false, true); }
  writeUInt32BE(value: number, offset: number = 0): number { return this.__write(value, offset, 4, true, false); }
  writeUInt32LE(value: number, offset: number = 0): number { return this.__write(value, offset, 4, false, false); }
  writeInt32BE(value: number, offset: number = 0): number { return this.__write(value, offset, 4, true, true); }
  writeInt32LE(value: number, offset: number = 0): number { return this.__write(value, offset, 4, false, true); }
  writeFloatBE(value: number, offset: number = 0): number { const from: number = this.__offset; const count: number = this.length; return nativeWriteFloat(ref(this.__state.bytes), from, count, value, offset, true); }
  writeFloatLE(value: number, offset: number = 0): number { const from: number = this.__offset; const count: number = this.length; return nativeWriteFloat(ref(this.__state.bytes), from, count, value, offset, false); }
  writeDoubleBE(value: number, offset: number = 0): number { const from: number = this.__offset; const count: number = this.length; return nativeWriteDouble(ref(this.__state.bytes), from, count, value, offset, true); }
  writeDoubleLE(value: number, offset: number = 0): number { const from: number = this.__offset; const count: number = this.length; return nativeWriteDouble(ref(this.__state.bytes), from, count, value, offset, false); }
  write(text: string, offset: number = 0, length?: number, encoding: BufferEncoding = "utf8"): number {
    const encoded: string = nativeEncode(text, encoding);
    const maxLen: number = length !== undefined ? length : this.length - offset;
    const toCopy: number = encoded.length < maxLen ? encoded.length : maxLen;
    if (offset < 0 || offset >= this.length || toCopy <= 0) return 0;
    const avail: number = this.length - offset;
    const actual: number = toCopy < avail ? toCopy : avail;
    const from: number = this.__offset; const room: number = this.length;
    return nativeCopyBytes(ref(this.__state.bytes), from, room, encoded, 0, encoded.length, offset, 0, actual);
  }
  fill(value: number, offset: number = 0, end?: number): Buffer {
    const finish: number = end !== undefined ? end : this.length;
    const from: number = this.__offset; const count: number = this.length;
    nativeFillRange(ref(this.__state.bytes), from, count, nativeAllocFillByte(1, value), offset, finish);
    return this;
  }
  fill(value: string, offset: number = 0, end?: number, encoding: BufferEncoding = "utf8"): Buffer {
    const finish: number = end !== undefined ? end : this.length;
    const from: number = this.__offset; const count: number = this.length;
    nativeFillRange(ref(this.__state.bytes), from, count, nativeEncode(value, encoding), offset, finish);
    return this;
  }
  fill(value: Buffer, offset: number = 0, end?: number): Buffer {
    const finish: number = end !== undefined ? end : this.length;
    const from: number = this.__offset; const count: number = this.length;
    nativeFillRange(ref(this.__state.bytes), from, count, value.__bytes, offset, finish);
    return this;
  }
  __write(value: number, offset: number, width: number, bigEndian: boolean, isSigned: boolean): number {
    const from: number = this.__offset; const count: number = this.length; return nativeWriteInt(ref(this.__state.bytes), from, count, value, offset, width, bigEndian, isSigned);
  }
  copy(target: Buffer, targetStart: number = 0, sourceStart: number = 0, sourceEnd?: number): number {
    const to: number = target.__offset; const room: number = target.length; const end: number = sourceEnd !== undefined ? sourceEnd : this.length;
    return nativeCopyBytes(ref(target.__state.bytes), to, room, this.__state.bytes, this.__offset, this.length, targetStart, sourceStart, end);
  }
  static from(text: string, encoding: BufferEncoding = "utf8"): Buffer { return new Buffer(nativeEncode(text, encoding)); }
  static from(other: Buffer): Buffer { return new Buffer(other.__bytes); }
  static from(bytes: Uint8Array): Buffer { return new Buffer(bytesToRawString(bytes)); }
  static from(bytes: number[]): Buffer { return new Buffer(nativeFromNumbers(bytes)); }
  static alloc(size: number, fill: number = 0): Buffer { return new Buffer(nativeAllocFillByte(size, fill)); }
  static alloc(size: number, fill: string, encoding: BufferEncoding = "utf8"): Buffer { return new Buffer(nativeAllocBytes(size, nativeEncode(fill, encoding))); }
  static alloc(size: number, fill: Buffer): Buffer { return new Buffer(nativeAllocBytes(size, fill.__bytes)); }
  static allocUnsafe(size: number): Buffer { return new Buffer(nativeAllocFillByte(size, 0)); }
  static isBuffer(value: Buffer): boolean { return true; }
  static isBuffer<T>(value: T): boolean { return false; }
  static concat(parts: Buffer[]): Buffer { let all: string[] = []; for (const part of parts) all.push(part.__bytes); return new Buffer(all.join("")); }
  static byteLength(text: string, encoding: BufferEncoding = "utf8"): number { return nativeEncode(text, encoding).length; }
  static byteLength(buf: Buffer): number { return buf.length; }
}
export function __decode(bytes: string, encoding: string): string { return nativeDecode(bytes, encoding); }
export function __encode(text: string, encoding: string): string { return nativeEncode(text, encoding); }
