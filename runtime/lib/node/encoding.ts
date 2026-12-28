// Fachada Node de estatic:encoding (--node-imports + --exceptions):
// TextEncoder, TextDecoder, atob y btoa lanzando errores como Node/WHATWG.

import {
  TextEncoder,
  TextDecoder as RawTextDecoder,
  TextDecoderOptions,
  TextEncoderEncodeIntoResult,
  atob as rawAtob,
  btoa as rawBtoa,
} from "../encoding";
import { TypeError, BaseError } from "../../prelude/error";
import { NodeError } from "./error";

export { TextEncoder, TextDecoderOptions, TextEncoderEncodeIntoResult };

export class TextDecoder {
  readonly __inner: RawTextDecoder;

  constructor(label: string = "utf-8", options?: TextDecoderOptions) {
    this.__inner = new RawTextDecoder(label, options);
  }

  get encoding(): string { return this.__inner.encoding; }
  get fatal(): boolean { return this.__inner.fatal; }
  get ignoreBOM(): boolean { return this.__inner.ignoreBOM; }

  decode(input: constRef<Uint8Array>): string {
    const r: Result<string, Error> = this.__inner.decode(input);
    if (!r.isOk()) throw new TypeError(r.error().message);
    return r.value();
  }

  decode(input: string): string {
    const r: Result<string, Error> = this.__inner.decode(input);
    if (!r.isOk()) throw new TypeError(r.error().message);
    return r.value();
  }

  decode(): string {
    return "";
  }
}

export function atob(encodedData: string): string {
  const r: Result<string, Error> = rawAtob(encodedData);
  if (!r.isOk()) {
    const err: NodeError = new NodeError(r.error().message);
    err.name = "InvalidCharacterError";
    err.code = "ERR_INVALID_ARG_VALUE";
    throw err;
  }
  return r.value();
}

export function btoa(data: string): string {
  const r: Result<string, Error> = rawBtoa(data);
  if (!r.isOk()) {
    const err: NodeError = new NodeError(r.error().message);
    err.name = "InvalidCharacterError";
    err.code = "ERR_INVALID_ARG_VALUE";
    throw err;
  }
  return r.value();
}
