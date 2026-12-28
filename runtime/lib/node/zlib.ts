// node:zlib con --node-imports y --exceptions: gzip, gunzip, deflate, inflate y raw.

@include("runtime/lib/node/zlib.hpp")
@link("z")
import { Buffer } from "./buffer";
import { NodeError } from "./error";

@cpp_native("ets_node::gzipSync")
function nativeGzip(data: string, level: number): Result<string, string>;
@cpp_native("ets_node::gunzipSync")
function nativeGunzip(data: string): Result<string, string>;
@cpp_native("ets_node::deflateSync")
function nativeDeflate(data: string, level: number): Result<string, string>;
@cpp_native("ets_node::inflateSync")
function nativeInflate(data: string): Result<string, string>;
@cpp_native("ets_node::deflateRawSync")
function nativeDeflateRaw(data: string, level: number): Result<string, string>;
@cpp_native("ets_node::inflateRawSync")
function nativeInflateRaw(data: string): Result<string, string>;

export interface ZlibOptions {
  level?: number;
}

export interface ZlibConstants {
  Z_NO_COMPRESSION: number;
  Z_BEST_SPEED: number;
  Z_BEST_COMPRESSION: number;
  Z_DEFAULT_COMPRESSION: number;
}

export const constants: ZlibConstants = {
  Z_NO_COMPRESSION: 0,
  Z_BEST_SPEED: 1,
  Z_BEST_COMPRESSION: 9,
  Z_DEFAULT_COMPRESSION: -1,
};

function unwrap(result: Result<string, string>): Buffer {
  if (!result.isOk()) {
    const err: NodeError = new NodeError(result.error());
    err.code = "Z_DATA_ERROR";
    throw err;
  }
  return new Buffer(result.value());
}

function levelOf(options?: ZlibOptions): number {
  return options !== undefined && options.level !== undefined ? options.level : -1;
}

export function gzipSync(data: string, options?: ZlibOptions): Buffer {
  return unwrap(nativeGzip(data, levelOf(options)));
}
export function gzipSync(data: Buffer, options?: ZlibOptions): Buffer {
  return unwrap(nativeGzip(data.__bytes, levelOf(options)));
}

export function gunzipSync(data: Buffer): Buffer {
  return unwrap(nativeGunzip(data.__bytes));
}
export function gunzipSync(data: string): Buffer {
  return unwrap(nativeGunzip(data));
}

export function deflateSync(data: string, options?: ZlibOptions): Buffer {
  return unwrap(nativeDeflate(data, levelOf(options)));
}
export function deflateSync(data: Buffer, options?: ZlibOptions): Buffer {
  return unwrap(nativeDeflate(data.__bytes, levelOf(options)));
}

export function inflateSync(data: Buffer): Buffer {
  return unwrap(nativeInflate(data.__bytes));
}
export function inflateSync(data: string): Buffer {
  return unwrap(nativeInflate(data));
}

export function deflateRawSync(data: string, options?: ZlibOptions): Buffer {
  return unwrap(nativeDeflateRaw(data, levelOf(options)));
}
export function deflateRawSync(data: Buffer, options?: ZlibOptions): Buffer {
  return unwrap(nativeDeflateRaw(data.__bytes, levelOf(options)));
}

export function inflateRawSync(data: Buffer): Buffer {
  return unwrap(nativeInflateRaw(data.__bytes));
}
export function inflateRawSync(data: string): Buffer {
  return unwrap(nativeInflateRaw(data));
}

export function unzipSync(data: Buffer): Buffer {
  return unwrap(nativeGunzip(data.__bytes));
}
export function unzipSync(data: string): Buffer {
  return unwrap(nativeGunzip(data));
}
