import { Buffer } from "node:buffer";
function t(n: string, f: () => string | number): void { try { console.log(n, "->", f()); } catch (e) { const x = e as NodeJS.ErrnoException; console.log(n, "!!", x.name, x.code, x.message); } }
const b = (): Buffer => Buffer.alloc(4);
t("r32 off1",()=>b().readUInt32BE(1));t("r32 small",()=>Buffer.alloc(2).readUInt32BE(0));t("r32 1.5",()=>Buffer.alloc(9).readUInt32BE(1.5));t("r32 -1",()=>b().readUInt32BE(-1));
t("r8 4",()=>b().readUInt8(4));t("r8 empty",()=>Buffer.alloc(0).readUInt8(0));t("r8 NaN",()=>b().readUInt8(NaN));t("r8 1.5",()=>b().readUInt8(1.5));t("r8 inf",()=>b().readUInt8(Infinity));
t("w8 300",()=>b().writeUInt8(300));t("w8 -1",()=>b().writeUInt8(-1));t("wi8 200",()=>b().writeInt8(200));t("w16",()=>b().writeUInt16BE(70000));t("w32",()=>b().writeUInt32LE(5e9));t("w32b",()=>b().writeUInt32LE(-1.5));t("w32-both",()=>b().writeUInt32LE(5e9,9));t("w8-both",()=>b().writeUInt8(300,9));
t("alloc-1",()=>Buffer.alloc(-1).length);t("allocNaN",()=>Buffer.alloc(NaN).length);t("alloc1.7",()=>Buffer.alloc(1.7).length);t("allocbig",()=>Buffer.alloc(1e16).length);t("allocfill",()=>Buffer.alloc(3,"").toString("hex"));
t("copy ts-1",()=>b().copy(b(),-1));t("copy ts9",()=>b().copy(b(),9));t("copy ss-1",()=>b().copy(b(),0,-1));t("copy ss9",()=>b().copy(b(),0,9));t("copy ss4",()=>b().copy(b(),0,4));t("copy se-1",()=>b().copy(b(),0,0,-1));t("copy se<ss",()=>b().copy(b(),0,2,1));t("copy se99",()=>b().copy(b(),0,0,99));
t("copy orden", () => b().copy(b(), 9, 9));
const w = b(); w.writeUInt8(255.0); w.writeUInt8(1.9, 1); w.writeUInt8(NaN, 2); w.writeInt8(-1, 3); console.log(w.toString("hex"));
const o = Buffer.from("abcdef"); o.copy(o, 2, 0, 4); console.log(o.toString());
const x = Buffer.from("abcdef"); for (const v of [x.subarray(-3, -1), x.subarray(4, 2), x.subarray(1.9, 3.9), x.subarray(NaN), x.subarray(2).subarray(1, 2), x.slice(9)]) console.log(v.toString(), v.length);
const s = x.subarray(1, 5); s.writeUInt16BE(0x4142, 1); console.log(x.toString(), s.toString(), s.at(-1), s.indexOf("AB"), s.includes("a"), s.equals(Buffer.from("bABe")), s.compare(x), Buffer.concat([s, x.slice(-1)]).toString(), Buffer.from(s).toString("base64"));
try { s.readUInt32BE(1); } catch (e) { console.log(e instanceof Error, (e as Error).message); }
console.log(Buffer.from([1, 256, -1, 2.9]).toString("hex"), Buffer.from("abab").indexOf("ab", -1), Buffer.from("abab").indexOf("", 9), Buffer.from("abab").indexOf(98, -3), Buffer.from("abab").indexOf(98, 99));
// Muchas escrituras seguidas: cada una toca solo sus bytes.
const big = Buffer.alloc(800000); for (let i = 0; i < 200000; i++) big.writeUInt32LE(i, i * 4); console.log(big.readUInt32LE(799996), big.subarray(4, 8).toString("hex"));
