// estatic:crypto: los resultados de vectors.ts, comparados con la criptografía de Node.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as node from "node:crypto";
import { buildProgram, runProcess } from "../etsc.ts";

const text = "año nuevo, clave nueva";
const key = Buffer.from("000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f", "hex");
const other = node.createHash("sha256").update("otra clave").digest();
const iv = Buffer.from("cafebabefacedbaddecaf888", "hex");
const iv16 = Buffer.from("f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff", "hex");
const privateKey = (type: "x25519" | "ed25519", raw: Buffer) => node.createPrivateKey({ key: Buffer.concat([Buffer.from(type === "x25519" ? "302e020100300506032b656e04220420" : "302e020100300506032b657004220420", "hex"), raw]), format: "der", type: "pkcs8" });
const publicRaw = (k: node.KeyObject) => node.createPublicKey(k).export({ format: "der", type: "spki" }).subarray(-32);

// Clave X25519 a Ed25519: y = (u - 1) / (u + 1), con el signo que lleva la firma.
const P = 2n ** 255n - 19n;
const power = (b: bigint, e: bigint) => { let r = 1n; b %= P; for (; e > 0n; e >>= 1n, b = b * b % P) if (e & 1n) r = r * b % P; return r; };
function xeddsaValid(publicKey: Buffer, signature: Buffer): boolean {
  const u = BigInt("0x" + Buffer.from(publicKey).reverse().toString("hex"));
  const y = (u - 1n + P) * power(u + 1n, P - 2n) % P;
  const ed = Buffer.from(y.toString(16).padStart(64, "0"), "hex").reverse();
  const plain = Buffer.from(signature); ed[31] |= plain[63] & 0x80; plain[63] &= 0x7f;
  const k = node.createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), ed]), format: "der", type: "spki" });
  return node.verify(null, Buffer.from(text), k, plain);
}

test("estatic:crypto da lo mismo que Node", async () => {
  const work = mkdtempSync(join(tmpdir(), "etsc-crypto-"));
  try {
    const binary = join(work, "vectors");
    const built = await buildProgram(join(import.meta.dirname, "vectors.ts"), join(work, "vectors.cpp"), binary, work);
    assert.equal(built.code, 0, built.stdout + built.stderr);
    const run = await runProcess(binary, [], work, 60000);
    assert.equal(run.code, 0, run.stderr);
    const lines = run.stdout.trim().split("\n");
    const got = new Map(lines.map(line => [line.slice(0, line.indexOf(" ")), line.slice(line.indexOf(" ") + 1)]));
    const same = (name: string, expected: Buffer) => assert.equal(got.get(name), expected.toString("hex"), name);
    for (const name of ["md5", "sha1", "sha256", "sha384", "sha512"]) {
      same("hash-" + name, node.createHash(name).update(text).digest());
      same("hmac-" + name, node.createHmac(name, key).update(text).digest());
    }
    same("hkdf", Buffer.from(node.hkdfSync("sha256", key, "sal", "info", 80)));
    same("hkdf-sin-sal", Buffer.from(node.hkdfSync("sha256", key, "", "", 32)));
    same("pbkdf2", node.pbkdf2Sync("contraseña", "sal", 1000, 40, "sha256"));
    const gcm = (data: string, aad: string) => { const c = node.createCipheriv("aes-256-gcm", key, iv); c.setAAD(Buffer.from(aad)); return Buffer.concat([c.update(data), c.final(), c.getAuthTag()]); };
    same("gcm", gcm(text, "aad")); same("gcm-vacio", gcm("", ""));
    const cipher = (name: string) => { const c = node.createCipheriv(name, key, iv16); return Buffer.concat([c.update(text), c.final()]); };
    same("cbc", cipher("aes-256-cbc")); same("ctr", cipher("aes-256-ctr"));
    same("x25519-publica", publicRaw(privateKey("x25519", key)));
    same("x25519", node.diffieHellman({ privateKey: privateKey("x25519", key), publicKey: node.createPublicKey(privateKey("x25519", other)) }));
    same("ed25519-publica", publicRaw(privateKey("ed25519", key)));
    same("ed25519", node.sign(null, Buffer.from(text), privateKey("ed25519", key)));
    assert.equal(got.get("base64"), [key.toString("base64"), "YQ==", "YWI=", "YWJj|"].join(" "));
    for (const name of ["gcm-abre", "gcm-vacio-abre", "cbc-abre", "x25519-igual", "ed25519-bien", "base64-vuelve", "bytes", "azar", "comparar"]) assert.equal(got.get(name), "1", name);
    for (const name of ["gcm-tocado", "gcm-otro-aad", "gcm-corto", "gcm-clave-corta", "cbc-corrupto", "x25519-cero", "x25519-corta", "ed25519-mal", "base64-mal", "hex-mal"]) assert.equal(got.get(name), "0", name);
    assert.equal(got.get("xeddsa-bien"), "20"); assert.equal(got.get("xeddsa-mal"), "0");
    const signed = lines.filter(line => line.startsWith("xeddsa ")).map(line => line.split(" ").slice(1).map(part => Buffer.from(part, "hex")));
    assert.equal(signed.length, 20);
    for (const [publicKey, signature] of signed) assert.ok(xeddsaValid(publicKey, signature), "Node no acepta la firma XEdDSA");
    assert.deepEqual([...new Set(signed.map(([, signature]) => signature[63] >> 7))].sort(), [0, 1], "los dos signos");
  } finally { rmSync(work, { recursive: true, force: true }); }
});
