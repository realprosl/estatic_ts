// node:crypto con --node-imports y --exceptions: hashes en streaming, HMAC,
// cifrado AES (CBC/CTR/GCM), PBKDF2, scrypt, azar criptográfico y global `crypto`.
@include("runtime/lib/node/crypto.hpp")
@link("crypto")
import { NodeError } from "./error";
import { Buffer, BufferEncoding } from "./buffer_throws";
@cpp_native("ets_node::hashKnown") function nativeKnown(name: string): boolean;
@cpp_native("ets_node::makeHasher") function nativeMakeHasher(name: string, hasKey: boolean, key: string): (chunk: string, finish: boolean) => string;
@cpp_native("ets_node::randomBytes") function nativeRandom(count: number): string;
@cpp_native("ets_node::timingSafeEqual") function nativeTimingSafeEqual(a: string, b: string): boolean;
@cpp_native("ets_node::fillRandomBytes") function nativeFillRandom(target: ref<Uint8Array>): void;
@cpp_native("ets_node::pbkdf2Sync") function nativePbkdf2(password: string, salt: string, iterations: number, keylen: number, digest: string): Result<string, string>;
@cpp_native("ets_node::scryptSync") function nativeScrypt(password: string, salt: string, keylen: number, n: number, r: number, p: number): Result<string, string>;
@cpp_native("ets_node::cipherTransform") function nativeCipherTransform(encrypt: boolean, algo: string, key: string, iv: string, data: string, aad: string, tag: string): Result<string, string>;

function algorithm(name: string): string {
  const plain: string = name.toLowerCase().replaceAll("-", "");
  if (nativeKnown(plain)) return plain;
  const error: NodeError = new NodeError("Digest method not supported");
  error.code = "ERR_CRYPTO_INVALID_DIGEST";
  throw error;
}

export class __HashState {
  step: (chunk: string, finish: boolean) => string;
  done: boolean = false;
  constructor(name: string, hasKey: boolean, key: string) {
    this.step = nativeMakeHasher(name, hasKey, key);
  }
}

export class Hash {
  readonly __state: rc<__HashState>;
  constructor(name: string, hasKey: boolean, key: string) {
    this.__state = new __HashState(name, hasKey, key);
  }
  __feed(bytes: string): void {
    if (this.__state.done) {
      const error: NodeError = new NodeError("Digest already called");
      error.code = "ERR_CRYPTO_HASH_FINALIZED";
      throw error;
    }
    this.__state.step(bytes, false);
  }
  __finish(): string {
    if (this.__state.done) {
      const error: NodeError = new NodeError("Digest already called");
      error.code = "ERR_CRYPTO_HASH_FINALIZED";
      throw error;
    }
    this.__state.done = true;
    return this.__state.step("", true);
  }
  update(data: string): Hash { this.__feed(data); return this; }
  update(data: string, encoding: BufferEncoding): Hash { this.__feed(Buffer.from(data, encoding).__bytes); return this; }
  update(data: Buffer): Hash { this.__feed(data.__bytes); return this; }
  digest(): Buffer { return new Buffer(this.__finish()); }
  digest(encoding: BufferEncoding): string { return new Buffer(this.__finish()).toString(encoding); }
}

export { Hash as Hmac };

export class __CipherState {
  encrypt: boolean;
  algo: string;
  key: string;
  iv: string;
  chunks: string[] = [];
  aad: string = "";
  tag: string = "";
  done: boolean = false;
  constructor(encrypt: boolean, algo: string, key: string, iv: string) {
    this.encrypt = encrypt;
    this.algo = algo.toLowerCase();
    this.key = key;
    this.iv = iv;
  }
}

export class Cipher {
  readonly __state: rc<__CipherState>;

  constructor(encrypt: boolean, algo: string, key: string, iv: string) {
    this.__state = new __CipherState(encrypt, algo, key, iv);
  }

  setAAD(buffer: Buffer): Cipher { this.__state.aad = buffer.__bytes; return this; }
  setAAD(text: string): Cipher { this.__state.aad = text; return this; }
  setAuthTag(tag: Buffer): Cipher { this.__state.tag = tag.__bytes; return this; }

  update(data: string, inputEncoding: BufferEncoding = "utf8"): Buffer {
    this.__state.chunks.push(Buffer.from(data, inputEncoding).__bytes);
    return new Buffer("");
  }
  update(data: Buffer): Buffer {
    this.__state.chunks.push(data.__bytes);
    return new Buffer("");
  }
  update(data: string, inputEncoding: BufferEncoding, outputEncoding: BufferEncoding): string {
    this.__state.chunks.push(Buffer.from(data, inputEncoding).__bytes);
    return "";
  }

  __finalize(): string {
    if (this.__state.done) {
      const error: NodeError = new NodeError("Cipher already finalized");
      error.code = "ERR_CRYPTO_INVALID_STATE";
      throw error;
    }
    this.__state.done = true;
    const input: string = this.__state.chunks.join("");
    this.__state.chunks = [];
    const res: Result<string, string> = nativeCipherTransform(
      this.__state.encrypt,
      this.__state.algo,
      this.__state.key,
      this.__state.iv,
      input,
      this.__state.aad,
      this.__state.tag,
    );
    if (!res.isOk()) {
      const error: NodeError = new NodeError(res.error());
      error.code = "ERR_CRYPTO_INVALID_STATE";
      throw error;
    }
    const output: string = res.value();
    if (this.__state.encrypt && this.__state.algo.endsWith("-gcm") && output.length >= 16) {
      this.__state.tag = output.slice(output.length - 16);
      return output.slice(0, output.length - 16);
    }
    return output;
  }

  final(): Buffer { return new Buffer(this.__finalize()); }
  final(encoding: BufferEncoding): string { return new Buffer(this.__finalize()).toString(encoding); }
  getAuthTag(): Buffer { return new Buffer(this.__state.tag); }
}

export { Cipher as Decipher };

export function createHash(name: string): Hash { return new Hash(algorithm(name), false, ""); }
export function createHmac(name: string, key: string): Hash { return new Hash(algorithm(name), true, key); }
export function createHmac(name: string, key: Buffer): Hash { return new Hash(algorithm(name), true, key.__bytes); }

export function createCipheriv(algo: string, key: Buffer, iv: Buffer): Cipher { return new Cipher(true, algo, key.__bytes, iv.__bytes); }
export function createCipheriv(algo: string, key: string, iv: string): Cipher { return new Cipher(true, algo, key, iv); }
export function createDecipheriv(algo: string, key: Buffer, iv: Buffer): Cipher { return new Cipher(false, algo, key.__bytes, iv.__bytes); }
export function createDecipheriv(algo: string, key: string, iv: string): Cipher { return new Cipher(false, algo, key, iv); }

export function getHashes(): string[] { return ["md5", "sha1", "sha256", "sha512"]; }
export function randomBytes(size: number): Buffer { return new Buffer(nativeRandom(size)); }

export function randomInt(max: number): number { return randomInt(0, max); }
export function randomInt(min: number, max: number): number {
  const range: number = max - min;
  if (!(range > 0) || range > 281474976710655) {
    const error: NodeError = new NodeError("The value of \"max\" is out of range.");
    error.name = "RangeError";
    error.code = "ERR_OUT_OF_RANGE";
    throw error;
  }
  const limit: number = 281474976710656 - 281474976710656 % range;
  while (true) {
    const bytes: string = nativeRandom(6);
    let value: number = 0;
    for (let at: number = 0; at < 6; at = at + 1) value = value * 256 + bytes.charCodeAt(at);
    if (value < limit) return min + value % range;
  }
}

export function randomUUID(): string {
  const hex: string = new Buffer(nativeRandom(16)).toString("hex");
  const variant: string = "89ab".charAt(randomInt(4));
  return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-4" + hex.slice(13, 16) + "-" + variant + hex.slice(17, 20) + "-" + hex.slice(20, 32);
}

export function timingSafeEqual(a: Buffer, b: Buffer): boolean {
  if (a.length != b.length) {
    const error: NodeError = new NodeError("Input buffers must have the same byte length");
    error.name = "RangeError";
    error.code = "ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH";
    throw error;
  }
  return nativeTimingSafeEqual(a.__bytes, b.__bytes);
}

export function pbkdf2Sync(password: string, salt: string, iterations: number, keylen: number, digest: string = "sha256"): Buffer {
  const res: Result<string, string> = nativePbkdf2(password, salt, iterations, keylen, algorithm(digest));
  if (!res.isOk()) throw new NodeError(res.error());
  return new Buffer(res.value());
}

export function pbkdf2Sync(password: Buffer, salt: Buffer, iterations: number, keylen: number, digest: string = "sha256"): Buffer {
  return pbkdf2Sync(password.__bytes, salt.__bytes, iterations, keylen, digest);
}

export interface ScryptOptions {
  N?: number;
  r?: number;
  p?: number;
}

export function scryptSync(password: string, salt: string, keylen: number, options?: ScryptOptions): Buffer {
  const n: number = options !== undefined && options.N !== undefined ? options.N : 16384;
  const r: number = options !== undefined && options.r !== undefined ? options.r : 8;
  const p: number = options !== undefined && options.p !== undefined ? options.p : 1;
  const res: Result<string, string> = nativeScrypt(password, salt, keylen, n, r, p);
  if (!res.isOk()) throw new NodeError(res.error());
  return new Buffer(res.value());
}

export function getRandomValues(array: ref<Uint8Array>): void {
  nativeFillRandom(array);
}

export class WebCrypto {
  constructor() {}
  randomUUID(): string { return randomUUID(); }
  getRandomValues(array: ref<Uint8Array>): void { nativeFillRandom(array); }
}

export const webcrypto: WebCrypto = new WebCrypto();
export const crypto: WebCrypto = webcrypto;
