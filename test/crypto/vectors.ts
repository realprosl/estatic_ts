// Lo comprueba crypto.test.ts contra la criptografía de Node.
import { randomBytes, hash, hmac, sha256, hkdfSha256, pbkdf2Sha256, timingSafeEqual, aesGcmEncrypt, aesGcmDecrypt, aesCbcEncrypt, aesCbcDecrypt, aesCtr, x25519PublicKey, x25519, ed25519PublicKey, ed25519Sign, ed25519Verify, xeddsaSign, xeddsaVerify, toHex, fromHex, toBase64, fromBase64, fromBytes } from "estatic:crypto";

function show(name: string, bytes: string): void { print(name + " " + toHex(bytes)); }
function flag(name: string, value: boolean): void { print(name + " " + (value ? "1" : "0")); }
function flip(text: string): string { return fromBytes([(text.charCodeAt(0) + 1) % 256]) + text.substring(1); }

const key: string = fromHex("000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f").value();
const other: string = sha256("otra clave");
const iv: string = fromHex("cafebabefacedbaddecaf888").value();
const iv16: string = fromHex("f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff").value();
const text: string = "año nuevo, clave nueva";

type Algorithm = "md5" | "sha1" | "sha256" | "sha384" | "sha512";
const algorithms: Algorithm[] = ["md5", "sha1", "sha256", "sha384", "sha512"];
for (const name of algorithms) { show("hash-" + name, hash(name, text)); show("hmac-" + name, hmac(name, key, text)); }
show("hkdf", hkdfSha256(key, "sal", "info", 80));
show("hkdf-sin-sal", hkdfSha256(key, "", "", 32));
show("pbkdf2", pbkdf2Sha256("contraseña", "sal", 1000, 40));

show("gcm", aesGcmEncrypt(key, iv, text, "aad").value());
show("gcm-vacio", aesGcmEncrypt(key, iv, "").value());
const sealed: string = aesGcmEncrypt(key, iv, text, "aad").value();
flag("gcm-abre", aesGcmDecrypt(key, iv, sealed, "aad").value() == text);
flag("gcm-vacio-abre", aesGcmDecrypt(key, iv, aesGcmEncrypt(key, iv, "").value()).value() == "");
flag("gcm-tocado", aesGcmDecrypt(key, iv, flip(sealed), "aad").isOk());
flag("gcm-otro-aad", aesGcmDecrypt(key, iv, sealed, "add").isOk());
flag("gcm-corto", aesGcmDecrypt(key, iv, "corto").isOk());
flag("gcm-clave-corta", aesGcmEncrypt("corta", iv, text).isOk());
show("cbc", aesCbcEncrypt(key, iv16, text).value());
flag("cbc-abre", aesCbcDecrypt(key, iv16, aesCbcEncrypt(key, iv16, text).value()).value() == text);
flag("cbc-corrupto", aesCbcDecrypt(key, iv16, "no es un bloque").isOk());
show("ctr", aesCtr(key, iv16, text).value());

show("x25519-publica", x25519PublicKey(key).value());
show("x25519", x25519(key, x25519PublicKey(other).value()).value());
flag("x25519-igual", x25519(key, x25519PublicKey(other).value()).value() == x25519(other, x25519PublicKey(key).value()).value());
flag("x25519-cero", x25519(key, fromHex("00".repeat(32)).value()).isOk());
flag("x25519-corta", x25519PublicKey("corta").isOk());
show("ed25519-publica", ed25519PublicKey(key).value());
show("ed25519", ed25519Sign(key, text).value());
flag("ed25519-bien", ed25519Verify(ed25519PublicKey(key).value(), text, ed25519Sign(key, text).value()));
flag("ed25519-mal", ed25519Verify(ed25519PublicKey(key).value(), text + ".", ed25519Sign(key, text).value()));

// Con 20 claves salen los dos signos de la clave pública.
let good: number = 0;
let bad: number = 0;
for (let i: number = 0; i < 20; i++) {
  const secret: string = sha256("clave " + i);
  const publicKey: string = x25519PublicKey(secret).value();
  const signature: string = xeddsaSign(secret, text).value();
  if (xeddsaVerify(publicKey, text, signature)) good = good + 1;
  if (xeddsaVerify(publicKey, text + ".", signature) || xeddsaVerify(publicKey, text, flip(signature)) || xeddsaVerify(publicKey, text, "corta")) bad = bad + 1;
  print("xeddsa " + toHex(publicKey) + " " + toHex(signature));
}
print("xeddsa-bien " + good);
print("xeddsa-mal " + bad);

print("base64 " + toBase64(key) + " " + toBase64("a") + " " + toBase64("ab") + " " + toBase64("abc") + "|" + toBase64(""));
flag("base64-vuelve", fromBase64(toBase64(key)).value() == key && fromBase64("YQ").value() == "a" && fromBase64("-_-_").value() == fromBase64("+/+/").value());
flag("base64-mal", fromBase64("a").isOk() || fromBase64("ab*d").isOk() || fromBase64("a===").isOk());
flag("hex-mal", fromHex("abc").isOk() || fromHex("zz").isOk());
flag("bytes", toHex(fromBytes([0, 127, 128, 255])) == "007f80ff");
flag("azar", randomBytes(32).length == 32 && randomBytes(32) != randomBytes(32) && randomBytes(0) == "");
flag("comparar", timingSafeEqual(key, key) && !timingSafeEqual(key, other) && !timingSafeEqual(key, "corta"));
