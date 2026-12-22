// Criptografía de OpenSSL en la distribución: import { sha256 } from "estatic:crypto".
//
// Los datos binarios van en string, que en el dialecto son bytes: length, substring y
// charCodeAt ya cuentan bytes. Para enseñarlos, toHex y toBase64.
//
//   const key = randomBytes(32); const iv = randomBytes(12);
//   const sealed = aesGcmEncrypt(key, iv, "hola");       // Result: cifrado + etiqueta (16 bytes)
//   const open = aesGcmDecrypt(key, iv, sealed.value());  // error si alguien lo ha tocado
//
// Lo que depende de datos de fuera (descifrar, claves de otros) devuelve Result. Con AES-GCM y
// AES-CTR no se puede repetir el iv con la misma clave.
@include("runtime/bindings/crypto/native/ets_crypto.hpp")

/** Bytes aleatorios del sistema, válidos para claves. */
@cpp_native("estatic_crypto::randomBytes")
export function randomBytes(size: number): string;

@cpp_native("estatic_crypto::hash") function nativeHash(algorithm: string, data: string): string;
@cpp_native("estatic_crypto::hmac") function nativeHmac(algorithm: string, key: string, data: string): string;
@cpp_native("estatic_crypto::pbkdf2") function nativePbkdf2(algorithm: string, password: string, salt: string, iterations: number, length: number): string;
@cpp_native("estatic_crypto::gcmEncrypt") function nativeGcmEncrypt(key: string, iv: string, data: string, aad: string): Result<string, string>;
@cpp_native("estatic_crypto::gcmDecrypt") function nativeGcmDecrypt(key: string, iv: string, data: string, aad: string): Result<string, string>;
@cpp_native("estatic_crypto::cbc") function nativeCbc(encrypt: boolean, key: string, iv: string, data: string): Result<string, string>;
@cpp_native("estatic_crypto::ctr") function nativeCtr(key: string, iv: string, data: string): Result<string, string>;

/** md5 y sha1 solo para formatos que los piden (WebSocket…): ya no son seguros. */
export function hash(algorithm: "md5" | "sha1" | "sha256" | "sha384" | "sha512", data: string): string { return nativeHash(algorithm, data); }
export function hmac(algorithm: "md5" | "sha1" | "sha256" | "sha384" | "sha512", key: string, data: string): string { return nativeHmac(algorithm, key, data); }
export function sha256(data: string): string { return nativeHash("sha256", data); }
export function sha512(data: string): string { return nativeHash("sha512", data); }
export function hmacSha256(key: string, data: string): string { return nativeHmac("sha256", key, data); }

/** HKDF-SHA256 (RFC 5869). `salt` vacío equivale a 32 ceros. `length` hasta 8160. */
export function hkdfSha256(secret: string, salt: string, info: string, length: number): string {
  const key: string = hmacSha256(salt, secret);
  let out: string = "";
  let block: string = "";
  for (let i: number = 1; out.length < length && i < 256; i++) {
    block = hmacSha256(key, block + info + fromBytes([i]));
    out = out + block;
  }
  return out.substring(0, length);
}
export function pbkdf2Sha256(password: string, salt: string, iterations: number, length: number): string { return nativePbkdf2("sha256", password, salt, iterations, length); }

/** Compara en tiempo constante: para etiquetas, firmas y contraseñas. */
@cpp_native("estatic_crypto::equal")
export function timingSafeEqual(a: string, b: string): boolean;

/** La clave son 16 o 32 bytes. `aad` se autentica, pero no se cifra. */
export function aesGcmEncrypt(key: string, iv: string, data: string, aad: string = ""): Result<string, string> { return nativeGcmEncrypt(key, iv, data, aad); }
export function aesGcmDecrypt(key: string, iv: string, data: string, aad: string = ""): Result<string, string> { return nativeGcmDecrypt(key, iv, data, aad); }
/** Con relleno PKCS#7 e iv de 16 bytes. No detecta cambios: acompáñalo de un hmac. */
export function aesCbcEncrypt(key: string, iv: string, data: string): Result<string, string> { return nativeCbc(true, key, iv, data); }
export function aesCbcDecrypt(key: string, iv: string, data: string): Result<string, string> { return nativeCbc(false, key, iv, data); }
/** Cifra y descifra (es la misma operación), con iv de 16 bytes. */
export function aesCtr(key: string, iv: string, data: string): Result<string, string> { return nativeCtr(key, iv, data); }

/** Acuerdo de claves X25519. Las claves son 32 bytes; la privada, randomBytes(32). */
@cpp_native("estatic_crypto::x25519Public")
export function x25519PublicKey(privateKey: string): Result<string, string>;
@cpp_native("estatic_crypto::x25519")
export function x25519(privateKey: string, publicKey: string): Result<string, string>;

@cpp_native("estatic_crypto::ed25519Public")
export function ed25519PublicKey(privateKey: string): Result<string, string>;
@cpp_native("estatic_crypto::ed25519Sign")
export function ed25519Sign(privateKey: string, data: string): Result<string, string>;
@cpp_native("estatic_crypto::ed25519Verify")
export function ed25519Verify(publicKey: string, data: string, signature: string): boolean;

/** Firmas con claves X25519 (XEdDSA), las del protocolo Signal. */
@cpp_native("estatic_crypto::xeddsaSign")
export function xeddsaSign(privateKey: string, data: string): Result<string, string>;
@cpp_native("estatic_crypto::xeddsaVerify")
export function xeddsaVerify(publicKey: string, data: string, signature: string): boolean;

@cpp_native("estatic_crypto::toHex")
export function toHex(data: string): string;
@cpp_native("estatic_crypto::fromHex")
export function fromHex(text: string): Result<string, string>;
@cpp_native("estatic_crypto::toBase64")
export function toBase64(data: string): string;
/** Admite también el alfabeto de URL (- y _) y que falte el relleno. */
@cpp_native("estatic_crypto::fromBase64")
export function fromBase64(text: string): Result<string, string>;
/** Un string con esos bytes (0-255). String.fromCharCode escribe UTF-8: no sirve para esto. */
@cpp_native("estatic_crypto::fromBytes")
export function fromBytes(values: number[]): string;
