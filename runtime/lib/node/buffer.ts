// Lo básico de Buffer: guardar bytes y pasarlos a texto. No se indexa (b[0]) ni se imprime.
@include("runtime/lib/node/buffer.hpp")
@cpp_native("ets_node::decode") function nativeDecode(bytes: string, encoding: string): string;
@cpp_native("ets_node::encode") function nativeEncode(text: string, encoding: string): string;

export type BufferEncoding = "utf8" | "utf-8" | "ascii" | "latin1" | "binary" | "base64" | "base64url" | "hex";

export class Buffer {
  readonly __bytes: string; readonly length: number;
  constructor(bytes: string) { this.__bytes = bytes; this.length = bytes.length; }
  toString(encoding: BufferEncoding = "utf8"): string { return nativeDecode(this.__bytes, encoding); }
  equals(other: Buffer): boolean { return this.__bytes == other.__bytes; }
  static from(text: string, encoding: BufferEncoding = "utf8"): Buffer { return new Buffer(nativeEncode(text, encoding)); }
  static concat(parts: Buffer[]): Buffer { let all: string[] = []; for (const part of parts) all.push(part.__bytes); return new Buffer(all.join("")); }
  static byteLength(text: string, encoding: BufferEncoding = "utf8"): number { return nativeEncode(text, encoding).length; }
}
export function __decode(bytes: string, encoding: string): string { return nativeDecode(bytes, encoding); }
export function __encode(text: string, encoding: string): string { return nativeEncode(text, encoding); }
