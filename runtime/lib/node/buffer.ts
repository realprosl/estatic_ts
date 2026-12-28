// node:buffer: almacenamiento de bytes, codificaciones y lectura/escritura binaria.
@include("runtime/lib/node/buffer.hpp")
@cpp_native("ets_node::decode") function nativeDecode(bytes: string, encoding: string): string;
@cpp_native("ets_node::encode") function nativeEncode(text: string, encoding: string): string;
@cpp_native("ets_node::allocBytes") function nativeAllocBytes(size: number, fill: string): string;
@cpp_native("ets_node::allocFillByte") function nativeAllocFillByte(size: number, value: number): string;
@cpp_native("ets_node::sliceBytes") function nativeSlice(bytes: string, start: number, end: number): string;
@cpp_native("ets_node::compareBytes") function nativeCompare(a: string, b: string): number;
@cpp_native("ets_node::indexOfBytes") function nativeIndexOf(haystack: string, needle: string, offset: number): number;
@cpp_native("ets_node::byteAt") function nativeByteAt(bytes: string, index: number): number;
@cpp_native("ets_node::readInt") function nativeReadInt(bytes: string, offset: number, width: number, bigEndian: boolean, isSigned: boolean): number;
@cpp_native("ets_node::writeInt") function nativeWriteInt(bytes: string, value: number, offset: number, width: number, bigEndian: boolean): string;
@cpp_native("ets_node::copyBytes") function nativeCopyBytes(target: string, source: string, targetStart: number, sourceStart: number, sourceEnd: number): string;

export type BufferEncoding = "utf8" | "utf-8" | "ascii" | "latin1" | "binary" | "base64" | "base64url" | "hex";

export class __BufferState {
  bytes: string;
  constructor(bytes: string) { this.bytes = bytes; }
}

export class Buffer {
  readonly __state: rc<__BufferState>; readonly length: number;
  constructor(bytes: string) { this.__state = new __BufferState(bytes); this.length = bytes.length; }
  get __bytes(): string { return this.__state.bytes; }
  toString(encoding: BufferEncoding = "utf8"): string { return nativeDecode(this.__state.bytes, encoding); }
  equals(other: Buffer): boolean { return this.__state.bytes == other.__state.bytes; }
  compare(other: Buffer): number { return nativeCompare(this.__state.bytes, other.__state.bytes); }
  subarray(start: number = 0, end?: number): Buffer { return new Buffer(nativeSlice(this.__state.bytes, start, end !== undefined ? end : this.length)); }
  slice(start: number = 0, end?: number): Buffer { return this.subarray(start, end); }
  at(index: number): number | undefined { const v: number = nativeByteAt(this.__state.bytes, index); return v < 0 ? undefined : v; }
  indexOf(value: string, byteOffset: number = 0, encoding: BufferEncoding = "utf8"): number { return nativeIndexOf(this.__state.bytes, nativeEncode(value, encoding), byteOffset); }
  indexOf(value: Buffer, byteOffset: number = 0): number { return nativeIndexOf(this.__state.bytes, value.__state.bytes, byteOffset); }
  indexOf(value: number, byteOffset: number = 0): number { return nativeIndexOf(this.__state.bytes, nativeAllocFillByte(1, value), byteOffset); }
  includes(value: string, byteOffset: number = 0, encoding: BufferEncoding = "utf8"): boolean { return this.indexOf(value, byteOffset, encoding) >= 0; }
  includes(value: Buffer, byteOffset: number = 0): boolean { return this.indexOf(value, byteOffset) >= 0; }
  includes(value: number, byteOffset: number = 0): boolean { return this.indexOf(value, byteOffset) >= 0; }
  readUInt8(offset: number = 0): number { return nativeReadInt(this.__state.bytes, offset, 1, true, false); }
  readInt8(offset: number = 0): number { return nativeReadInt(this.__state.bytes, offset, 1, true, true); }
  readUInt16BE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, offset, 2, true, false); }
  readUInt16LE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, offset, 2, false, false); }
  readInt16BE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, offset, 2, true, true); }
  readInt16LE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, offset, 2, false, true); }
  readUInt32BE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, offset, 4, true, false); }
  readUInt32LE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, offset, 4, false, false); }
  readInt32BE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, offset, 4, true, true); }
  readInt32LE(offset: number = 0): number { return nativeReadInt(this.__state.bytes, offset, 4, false, true); }
  writeUInt8(value: number, offset: number = 0): number { this.__state.bytes = nativeWriteInt(this.__state.bytes, value, offset, 1, true); return offset + 1; }
  writeInt8(value: number, offset: number = 0): number { this.__state.bytes = nativeWriteInt(this.__state.bytes, value, offset, 1, true); return offset + 1; }
  writeUInt16BE(value: number, offset: number = 0): number { this.__state.bytes = nativeWriteInt(this.__state.bytes, value, offset, 2, true); return offset + 2; }
  writeUInt16LE(value: number, offset: number = 0): number { this.__state.bytes = nativeWriteInt(this.__state.bytes, value, offset, 2, false); return offset + 2; }
  writeUInt32BE(value: number, offset: number = 0): number { this.__state.bytes = nativeWriteInt(this.__state.bytes, value, offset, 4, true); return offset + 4; }
  writeUInt32LE(value: number, offset: number = 0): number { this.__state.bytes = nativeWriteInt(this.__state.bytes, value, offset, 4, false); return offset + 4; }
  copy(target: Buffer, targetStart: number = 0, sourceStart: number = 0, sourceEnd?: number): number {
    const se: number = sourceEnd !== undefined ? sourceEnd : this.length;
    if (targetStart < 0 || targetStart >= target.length || sourceStart < 0 || sourceStart >= this.length || se <= sourceStart) return 0;
    const srcAvail: number = (se < this.length ? se : this.length) - sourceStart;
    const dstAvail: number = target.length - targetStart;
    const copied: number = srcAvail < dstAvail ? srcAvail : dstAvail;
    target.__state.bytes = nativeCopyBytes(target.__state.bytes, this.__state.bytes, targetStart, sourceStart, se);
    return copied;
  }
  static from(text: string, encoding: BufferEncoding = "utf8"): Buffer { return new Buffer(nativeEncode(text, encoding)); }
  static from(other: Buffer): Buffer { return new Buffer(other.__state.bytes); }
  static from(bytes: number[]): Buffer { let out: string = ""; for (const b of bytes) out = out + nativeAllocFillByte(1, b); return new Buffer(out); }
  static alloc(size: number, fill: number = 0): Buffer { return new Buffer(nativeAllocFillByte(size, fill)); }
  static alloc(size: number, fill: string, encoding: BufferEncoding = "utf8"): Buffer { return new Buffer(nativeAllocBytes(size, nativeEncode(fill, encoding))); }
  static alloc(size: number, fill: Buffer): Buffer { return new Buffer(nativeAllocBytes(size, fill.__state.bytes)); }
  static allocUnsafe(size: number): Buffer { return new Buffer(nativeAllocFillByte(size, 0)); }
  static isBuffer(value: Buffer): boolean { return true; }
  static isBuffer<T>(value: T): boolean { return false; }
  static concat(parts: Buffer[]): Buffer { let all: string[] = []; for (const part of parts) all.push(part.__state.bytes); return new Buffer(all.join("")); }
  static byteLength(text: string, encoding: BufferEncoding = "utf8"): number { return nativeEncode(text, encoding).length; }
  static byteLength(buf: Buffer): number { return buf.length; }
}
export function __decode(bytes: string, encoding: string): string { return nativeDecode(bytes, encoding); }
export function __encode(text: string, encoding: string): string { return nativeEncode(text, encoding); }
