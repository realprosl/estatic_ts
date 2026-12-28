import crypto, { createHash, randomUUID, randomBytes } from "node:crypto";
for (const name of ["md5", "sha1", "sha256", "sha512"]) for (const text of ["", "abc", "año €", "x".repeat(55), "x".repeat(56), "y".repeat(64), "z".repeat(111), "z".repeat(112), "z".repeat(1000)]) console.log(name, Buffer.byteLength(text), createHash(name).update(text).digest("hex"));
const h = createHash("sha256"); h.update("a"); h.update("b").update(Buffer.from("c")); console.log(h.digest("base64"));
console.log(crypto.createHmac("sha256", "clave").update("mensaje").digest("hex"), crypto.createHmac("sha512", "k".repeat(200)).update("m").digest("base64url"));
console.log(crypto.createHash("md5").update("616263", "hex").digest().toString("hex"));
const id = randomUUID(); console.log(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id), id !== randomUUID(), randomBytes(300).length, randomBytes(8).toString("hex").length);
const n = crypto.randomInt(5, 8); console.log(n >= 5 && n < 8, crypto.timingSafeEqual(Buffer.from("a"), Buffer.from("a")), crypto.timingSafeEqual(Buffer.from("abcdef"), Buffer.from("abcdef")), crypto.timingSafeEqual(Buffer.from("abcdef"), Buffer.from("xbcdef")), crypto.timingSafeEqual(Buffer.from("abcdef"), Buffer.from("abcdex")), crypto.timingSafeEqual(Buffer.from(""), Buffer.from("")));
try { crypto.timingSafeEqual(Buffer.from("ab"), Buffer.from("abc")); } catch (e) { console.log((e as Error).name, (e as any).code); }
try { createHash("nada"); } catch (e) { console.log((e as Error).message); }
try { h.digest(); } catch (e) { console.log((e as Error).message, (e as any).code); }
try { h.update("despues"); } catch (e) { console.log((e as Error).message, (e as any).code); }
const stream = createHash("sha256"); for (let i = 0; i < 64; i++) stream.update("chunk-" + i + ";"); console.log(stream.digest("hex"));
const unused = createHash("sha512"); unused.update("sin finalizar"); console.log("unused-ok");
