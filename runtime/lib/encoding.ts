// Codificación de texto y Base64 como librería del runtime:
//
//   import { TextEncoder, TextDecoder, atob, btoa } from "estatic:encoding";
//   const bytes: Uint8Array = new TextEncoder().encode("hola 🌍");
//   const text = new TextDecoder().decode(bytes); // Result<string, Error>
//
// Sin excepciones: atob, btoa y TextDecoder.decode devuelven Result<string, Error>.

@include("runtime/lib/encoding.hpp")
import { Error, BaseError, TypeError } from "../prelude/error";

@cpp_native("ets_encoding_lib::encodeUtf8")
function nativeEncodeUtf8(text: string): Uint8Array;
@cpp_native("ets_encoding_lib::encodeUtf8Into")
function nativeEncodeUtf8Into(text: string, dest: ref<Uint8Array>): number[];
@cpp_native("ets_encoding_lib::decodeUtf8Bytes")
function nativeDecodeUtf8Bytes(bytes: constRef<Uint8Array>, fatal: boolean, ignoreBOM: boolean): Result<string, string>;
@cpp_native("ets_encoding_lib::decodeUtf8String")
function nativeDecodeUtf8String(bytes: string, fatal: boolean, ignoreBOM: boolean): Result<string, string>;
@cpp_native("ets_encoding_lib::btoa")
function nativeBtoa(text: string): Result<string, string>;
@cpp_native("ets_encoding_lib::atob")
function nativeAtob(text: string): Result<string, string>;
@cpp_native("ets_encoding_lib::bytesToRawString")
function nativeBytesToRawString(bytes: constRef<Uint8Array>): string;
@cpp_native("ets_encoding_lib::rawStringToArrayBuffer")
function nativeRawStringToArrayBuffer(data: string): ArrayBuffer;
@cpp_native("ets_encoding_lib::arrayBufferToRawString")
function nativeArrayBufferToRawString(buf: constRef<ArrayBuffer>): string;

export interface TextDecoderOptions {
  fatal?: boolean;
  ignoreBOM?: boolean;
}

export interface TextEncoderEncodeIntoResult {
  read: number;
  written: number;
}

export class TextEncoder {
  readonly encoding: string = "utf-8";

  constructor() {}

  encode(input: string = ""): Uint8Array {
    return nativeEncodeUtf8(input);
  }

  encodeInto(source: string, destination: ref<Uint8Array>): TextEncoderEncodeIntoResult {
    const counts: number[] = nativeEncodeUtf8Into(source, destination);
    return { read: counts[0], written: counts[1] };
  }
}

export class TextDecoder {
  readonly encoding: string;
  readonly fatal: boolean;
  readonly ignoreBOM: boolean;

  constructor(label: string = "utf-8", options?: TextDecoderOptions) {
    const normalized: string = label.trim().toLowerCase();
    this.encoding = normalized == "utf8" || normalized == "utf-8" || normalized == "" ? "utf-8" : normalized;
    this.fatal = options !== undefined && options.fatal === true;
    this.ignoreBOM = options !== undefined && options.ignoreBOM === true;
  }

  decode(input: constRef<Uint8Array>): Result<string, Error> {
    if (this.encoding != "utf-8") {
      return resultErr<string, Error>(new TypeError("Unsupported encoding: " + this.encoding));
    }
    const decoded: Result<string, string> = nativeDecodeUtf8Bytes(input, this.fatal, this.ignoreBOM);
    if (decoded.isOk()) return resultOk<string, Error>(decoded.value());
    return resultErr<string, Error>(new TypeError(decoded.error()));
  }

  decode(input: string): Result<string, Error> {
    if (this.encoding != "utf-8") {
      return resultErr<string, Error>(new TypeError("Unsupported encoding: " + this.encoding));
    }
    const decoded: Result<string, string> = nativeDecodeUtf8String(input, this.fatal, this.ignoreBOM);
    if (decoded.isOk()) return resultOk<string, Error>(decoded.value());
    return resultErr<string, Error>(new TypeError(decoded.error()));
  }

  decode(): Result<string, Error> {
    return resultOk<string, Error>("");
  }
}

export function btoa(data: string): Result<string, Error> {
  const encoded: Result<string, string> = nativeBtoa(data);
  if (encoded.isOk()) return resultOk<string, Error>(encoded.value());
  return resultErr<string, Error>(new BaseError(encoded.error()));
}

export function atob(encodedData: string): Result<string, Error> {
  const decoded: Result<string, string> = nativeAtob(encodedData);
  if (decoded.isOk()) return resultOk<string, Error>(decoded.value());
  return resultErr<string, Error>(new BaseError(decoded.error()));
}

/** Convierte un Uint8Array a string de bytes crudos sin bucle en JS/TS. */
export function bytesToRawString(bytes: constRef<Uint8Array>): string {
  return nativeBytesToRawString(bytes);
}

/** Convierte un string de bytes crudos a Uint8Array mediante copia directa. */
export function rawStringToBytes(data: string): Uint8Array {
  return nativeEncodeUtf8(data);
}

/** Convierte un string de bytes crudos a ArrayBuffer mediante copia directa. */
export function rawStringToArrayBuffer(data: string): ArrayBuffer {
  return nativeRawStringToArrayBuffer(data);
}

/** Convierte un ArrayBuffer a string de bytes crudos mediante copia directa. */
export function arrayBufferToRawString(buffer: constRef<ArrayBuffer>): string {
  return nativeArrayBufferToRawString(buffer);
}
