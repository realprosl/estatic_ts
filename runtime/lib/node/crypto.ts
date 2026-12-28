// node:crypto con --node-imports y --exceptions: resúmenes en streaming (md5, sha1, sha256, sha512), HMAC y azar.
@include("runtime/lib/node/crypto.hpp")
@link("crypto")
import { NodeError } from "./error";
import { Buffer, BufferEncoding } from "./buffer_throws";
@cpp_native("ets_node::hashKnown") function nativeKnown(name: string): boolean;
@cpp_native("ets_node::makeHasher") function nativeMakeHasher(name: string, hasKey: boolean, key: string): (chunk: string, finish: boolean) => string;
@cpp_native("ets_node::randomBytes") function nativeRandom(count: number): string;
@cpp_native("ets_node::timingSafeEqual") function nativeTimingSafeEqual(a: string, b: string): boolean;

function algorithm(name: string): string {
  const plain: string = name.toLowerCase().replaceAll("-", ""); if (nativeKnown(plain)) return plain;
  const error: NodeError = new NodeError("Digest method not supported"); error.code = "ERR_CRYPTO_INVALID_DIGEST"; throw error;
}
// Una copia de un Hash es el mismo Hash: update actualiza el estado nativo en streaming y devuelve this.
export class __HashState {
  step: (chunk: string, finish: boolean) => string; done: boolean = false;
  constructor(name: string, hasKey: boolean, key: string) { this.step = nativeMakeHasher(name, hasKey, key); }
}
export class Hash {
  readonly __state: rc<__HashState>;
  constructor(name: string, hasKey: boolean, key: string) { this.__state = new __HashState(name, hasKey, key); }
  __feed(bytes: string): void {
    if (this.__state.done) { const error: NodeError = new NodeError("Digest already called"); error.code = "ERR_CRYPTO_HASH_FINALIZED"; throw error; }
    this.__state.step(bytes, false);
  }
  __finish(): string {
    if (this.__state.done) { const error: NodeError = new NodeError("Digest already called"); error.code = "ERR_CRYPTO_HASH_FINALIZED"; throw error; }
    this.__state.done = true; return this.__state.step("", true);
  }
  update(data: string): Hash { this.__feed(data); return this; }
  update(data: string, encoding: BufferEncoding): Hash { this.__feed(Buffer.from(data, encoding).__bytes); return this; }
  update(data: Buffer): Hash { this.__feed(data.__bytes); return this; }
  digest(): Buffer { return new Buffer(this.__finish()); }
  digest(encoding: BufferEncoding): string { return new Buffer(this.__finish()).toString(encoding); }
}
export { Hash as Hmac };
export function createHash(name: string): Hash { return new Hash(algorithm(name), false, ""); }
export function createHmac(name: string, key: string): Hash { return new Hash(algorithm(name), true, key); }
export function createHmac(name: string, key: Buffer): Hash { return new Hash(algorithm(name), true, key.__bytes); }
export function getHashes(): string[] { return ["md5", "sha1", "sha256", "sha512"]; }
export function randomBytes(size: number): Buffer { return new Buffer(nativeRandom(size)); }
export function randomInt(max: number): number { return randomInt(0, max); }
export function randomInt(min: number, max: number): number {
  const range: number = max - min; if (!(range > 0) || range > 281474976710655) { const error: NodeError = new NodeError("The value of \"max\" is out of range."); error.name = "RangeError"; error.code = "ERR_OUT_OF_RANGE"; throw error; }
  // 48 bits; los del último tramo incompleto se descartan para que todos salgan igual de veces.
  const limit: number = 281474976710656 - 281474976710656 % range;
  while (true) { const bytes: string = nativeRandom(6); let value: number = 0; for (let at: number = 0; at < 6; at = at + 1) value = value * 256 + bytes.charCodeAt(at); if (value < limit) return min + value % range; }
}
export function randomUUID(): string {
  const hex: string = new Buffer(nativeRandom(16)).toString("hex"); const variant: string = "89ab".charAt(randomInt(4));
  return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-4" + hex.slice(13, 16) + "-" + variant + hex.slice(17, 20) + "-" + hex.slice(20, 32);
}
export function timingSafeEqual(a: Buffer, b: Buffer): boolean {
  if (a.length != b.length) { const error: NodeError = new NodeError("Input buffers must have the same byte length"); error.name = "RangeError"; error.code = "ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH"; throw error; }
  return nativeTimingSafeEqual(a.__bytes, b.__bytes);
}
