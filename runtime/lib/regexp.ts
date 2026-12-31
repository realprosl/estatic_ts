// Motor completo de expresiones regulares ECMAScript escrito 100 % en Estatic:
//
//   import RegExp, { compileRegex, staticRegex, defineRegex } from "estatic:regexp";
//
//   // 1. API estándar (dinámica o literales /patrón/flags):
//   const re = /(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})/g;
//   const m = re.exec("fecha: 2026-12-30");
//   re.group("year"); // "2026"
//
//   // 2. Compilación de bytecode en tiempo de compilación (@comptime):
//   const compiled = compileRegex("(\\d+)-(\\d+)", "g");
//   const fast = staticRegex(compiled); // 0 coste de parseo/compilación en runtime
//
//   // 3. Generación AOT especializada + grupos con nombre tipados (@etsgen):
//   defineRegex("Fecha", "(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})");
//   const f: FechaMatch = execFecha("hoy es 2026-12-30"); // f.year, f.month, f.day
//
// Sin std::regex, sin <regex> y sin excepciones C++:
// - Prefiltro literal / máscara de primer byte de 256 bits.
// - Camino rápido: PikeVM (Thompson NFA lineal O(n*m), inmune a ReDoS).
// - Camino completo: VM de backtracking iterativa en heap (backreferences \1/\k<name>,
//   lookahead (?=...)/(?!...) y lookbehind (?<=...)/(?<!...)).
// - Flags completos: d, g, i, m, s, u, y.

@include("runtime/lib/regexp.hpp")
import { compileError } from "estatic:meta";

@cpp_native("ets_regexp::syntaxError") function nativeSyntaxError(message: string): void;
@cpp_native("ets_regexp::missing") function nativeMissing(): string[] | undefined;
@cpp_native("ets_regexp::byteLen") function byteLen(text: constRef<string>): i32;
@cpp_native("ets_regexp::byteAt") function byteAt(text: constRef<string>, index: i32): i32;
@cpp_native("ets_regexp::ctz64") function ctz64(x: u64): i32;
@cpp_native("ets_regexp::findByte") function findByte(text: constRef<string>, byte: i32, from: i32): i32;
@cpp_native("ets_regexp::findByte2") function findByte2(text: constRef<string>, b1: i32, b2: i32, from: i32): i32;
@cpp_native("ets_regexp::findLiteral") function findLiteral(text: constRef<string>, literals: constRef<string>, off: i32, len: i32, from: i32): i32;
@cpp_native("ets_regexp::eqSlice") function eqSlice(text: constRef<string>, pos: i32, len: i32, literals: constRef<string>, off: i32, icase: boolean): boolean;
@cpp_native("ets_regexp::eqSubstr") function eqSubstr(text: constRef<string>, p1: i32, p2: i32, len: i32, icase: boolean): boolean;
@cpp_native("ets_regexp::findFirstMask") function findFirstMask(text: constRef<string>, classes: constRef<u32[]>, from: i32): i32;
@cpp_native("ets_regexp::allocI32") function allocI32(n: i32, fill: i32): i32[];
@cpp_native("ets_regexp::sliceBytes") function sliceBytes(text: constRef<string>, from: i32, to: i32): string;
@cpp_native("ets_regexp::registerEngine") function registerEngine(
  fn: (
    code: constRef<i32[]>,
    classes: constRef<u32[]>,
    literals: constRef<string>,
    meta: constRef<i32[]>,
    text: constRef<string>,
    from: i32,
    anchored: boolean,
  ) => i32[]
): void;

// ── Constantes de flags, AST y bytecode ──────────────────────────────────────

const FLAG_G: i32 = 1;
const FLAG_I: i32 = 2;
const FLAG_M: i32 = 4;
const FLAG_S: i32 = 8;
const FLAG_Y: i32 = 16;
const FLAG_U: i32 = 32;
const FLAG_D: i32 = 64;

const IN1: i32 = -1;
const I0: i32 = 0;
const I1: i32 = 1;
const I2: i32 = 2;
const I3: i32 = 3;
const I4: i32 = 4;
const I5: i32 = 5;
const I10: i32 = 10;
const I13: i32 = 13;
const I16: i32 = 16;
const I17: i32 = 17;
const I31: i32 = 31;
const I32: i32 = 32;
const I48: i32 = 48;
const I57: i32 = 57;
const I65: i32 = 65;
const I90: i32 = 90;
const I95: i32 = 95;
const I97: i32 = 97;
const I122: i32 = 122;
const U32_0: u32 = u32(0);
const U32_1: u32 = u32(1);
const U64_0: u64 = u64(0);
const U64_1: u64 = u64(1);

const AST_EMPTY: i32 = 0;
const AST_SEQ: i32 = 1;
const AST_ALT: i32 = 2;
const AST_BYTE: i32 = 3;
const AST_LIT: i32 = 4;
const AST_ANY: i32 = 5;
const AST_CLASS: i32 = 6;
const AST_ASSERT: i32 = 7;
const AST_GROUP: i32 = 8;
const AST_QUANT: i32 = 9;
const AST_BACKREF: i32 = 10;
const AST_LOOK: i32 = 11;

const ASSERT_BOS: i32 = 0;
const ASSERT_EOS: i32 = 1;
const ASSERT_BOL: i32 = 2;
const ASSERT_EOL: i32 = 3;
const ASSERT_WB: i32 = 4;
const ASSERT_NWB: i32 = 5;

const OP_MATCH: i32 = 0;
const OP_BYTE: i32 = 1;
const OP_ANY: i32 = 2;
const OP_CLASS: i32 = 3;
const OP_JMP: i32 = 4;
const OP_SPLIT: i32 = 5;
const OP_SAVE: i32 = 6;
const OP_ASSERT: i32 = 7;
const OP_CLEAR_CAPS: i32 = 8;
const OP_LIT: i32 = 9;
const OP_BACKREF: i32 = 10;
const OP_LOOK: i32 = 11;
const OP_EMPTY_MARK: i32 = 12;
const OP_EMPTY_CHECK: i32 = 13;
const OP_REP_INIT: i32 = 14;
const OP_REP_LT: i32 = 15;
const OP_REP_GE: i32 = 16;
const OP_REP_INC: i32 = 17;

// Opcodes lineales deterministas (4 i32 por instrucción: [op, a, b, c], 0 heap en test).
const LIN_SAVE: i32 = 20;
const LIN_ASSERT: i32 = 21;
const LIN_BYTE: i32 = 22;
const LIN_LIT: i32 = 23;
const LIN_ANY: i32 = 24;
const LIN_CLASS: i32 = 25;
const LIN_Q_BYTE: i32 = 26;
const LIN_Q_ANY: i32 = 27;
const LIN_Q_CLASS: i32 = 28;

/** Programa de expresión regular ya compilado (puede producirse con `@comptime`). */
export class CompiledRegex {
  source: string;
  flags: string;
  code: i32[];
  classes: u32[];
  literals: string;
  groupNames: string[];
  meta: i32[];
  error: string;
  constructor(
    source: string,
    flags: string,
    code: i32[],
    classes: u32[],
    literals: string,
    groupNames: string[],
    meta: i32[],
    error: string,
  ) {
    this.source = source;
    this.flags = flags;
    this.code = code;
    this.classes = classes;
    this.literals = literals;
    this.groupNames = groupNames;
    this.meta = meta;
    this.error = error;
  }
}

// ── Helpers puros (válidos en @comptime, @etsgen y runtime) ──────────────────

function asciiLower(c: i32): i32 { return (c >= I65 && c <= I90) ? (c + I32) : c; }
function asciiUpper(c: i32): i32 { return (c >= I97 && c <= I122) ? (c - I32) : c; }
function isWordByte(c: i32): boolean { return (c >= I48 && c <= I57) || (c >= I65 && c <= I90) || (c >= I97 && c <= I122) || c == I95; }

function hexVal(c: i32): i32 {
  if (c >= 48 && c <= 57) return c - 48;
  if (c >= 65 && c <= 70) return c - 55;
  if (c >= 97 && c <= 102) return c - 87;
  return -1;
}

function parseFlagBits(flags: string): i32 {
  let bits: i32 = 0;
  const n: i32 = i32(flags.length);
  for (let i: i32 = 0; i < n; i = i + 1) {
    const c: i32 = i32(flags.charCodeAt(i));
    let bit: i32 = 0;
    if (c == 103) bit = FLAG_G;
    else if (c == 105) bit = FLAG_I;
    else if (c == 109) bit = FLAG_M;
    else if (c == 115) bit = FLAG_S;
    else if (c == 121) bit = FLAG_Y;
    else if (c == 117) bit = FLAG_U;
    else if (c == 100) bit = FLAG_D;
    else return -1;
    if ((bits & bit) != 0) return -2;
    bits = bits | bit;
  }
  return bits;
}

function canonicalFlags(bits: i32): string {
  let out: string = "";
  if ((bits & FLAG_D) != 0) out = out + "d";
  if ((bits & FLAG_G) != 0) out = out + "g";
  if ((bits & FLAG_I) != 0) out = out + "i";
  if ((bits & FLAG_M) != 0) out = out + "m";
  if ((bits & FLAG_S) != 0) out = out + "s";
  if ((bits & FLAG_U) != 0) out = out + "u";
  if ((bits & FLAG_Y) != 0) out = out + "y";
  return out;
}

function quoteStr(s: string): string {
  let out: string = "\"";
  const n: i32 = i32(s.length);
  for (let i: i32 = 0; i < n; i = i + 1) {
    const c: i32 = i32(s.charCodeAt(i));
    if (c == 34) out = out + "\\\"";
    else if (c == 92) out = out + "\\\\";
    else if (c == 10) out = out + "\\n";
    else if (c == 13) out = out + "\\r";
    else if (c == 9) out = out + "\\t";
    else if (c == 0) out = out + "\\0";
    else out = out + s.charAt(i);
  }
  return out + "\"";
}

function i32ArrayLiteral(arr: i32[]): string {
  let out: string = "[";
  for (let i: i32 = 0; i < i32(arr.length); i = i + 1) {
    if (i > 0) out = out + ",";
    out = out + `${arr[i]}`;
  }
  return out + "]";
}

function u32ArrayLiteral(arr: u32[]): string {
  let out: string = "[";
  for (let i: i32 = 0; i < i32(arr.length); i = i + 1) {
    if (i > 0) out = out + ",";
    out = out + `u32(${arr[i]})`;
  }
  return out + "]";
}

// ── Compilador AST + Bytecode + AOT (métodos in-place en `this` para comptime y runtime) ──

class RegexCompiler {
  source: string;
  len: i32;
  pos: i32;
  flags: i32;
  canonFlags: string;
  nodes: i32[];
  extra: i32[];
  classes: u32[];
  literals: string;
  groupNames: string[];
  refNames: string[];
  groupCount: i32;
  root: i32;
  hasBackref: boolean;
  hasLook: boolean;
  error: string;
  code: i32[];
  useBacktrack: boolean;
  emptySlots: i32;
  repSlots: i32;
  aotSteps: i32[];
  aotKPrefix: string;
  aotConsts: i32[];

  constructor(pattern: string, rawFlags: string) {
    this.source = pattern;
    this.len = i32(pattern.length);
    this.pos = 0;
    const bits: i32 = parseFlagBits(rawFlags);
    this.flags = bits >= 0 ? bits : 0;
    this.canonFlags = bits >= 0 ? canonicalFlags(bits) : "";
    this.nodes = [];
    this.extra = [];
    // classes[0..7] reservado para firstByteMask; las clases empiezan en índice 1.
    this.classes = [u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(0)];
    this.literals = "";
    this.groupNames = [];
    this.refNames = [];
    this.groupCount = 0;
    this.root = -1;
    this.hasBackref = false;
    this.hasLook = false;
    this.error = bits == -2 ? ("Duplicate regular expression flags: " + rawFlags) : bits == -1 ? ("Invalid regular expression flags: " + rawFlags) : "";
    this.code = [];
    this.useBacktrack = false;
    this.emptySlots = 0;
    this.repSlots = 0;
    this.aotSteps = [];
    this.aotKPrefix = "";
    this.aotConsts = [];
  }

  kRef(val: i32): string {
    let found: boolean = false;
    for (let i: i32 = 0; i < i32(this.aotConsts.length); i = i + 1) {
      if (this.aotConsts[i] == val) { found = true; break; }
    }
    if (!found) this.aotConsts.push(val);
    return this.aotKPrefix + (val < 0 ? ("n" + (0 - val)) : ("" + val));
  }

  setClassBit(off: i32, b: i32): void {
    if (b < 0 || b > 255) return;
    const idx: i32 = off + (b >> 5);
    this.classes[idx] = this.classes[idx] | (u32(1) << u32(b & 31));
  }

  setClassRange(off: i32, lo: i32, hi: i32, icase: boolean): void {
    const a: i32 = lo < 0 ? 0 : lo;
    const b: i32 = hi > 255 ? 255 : hi;
    if (a > b) return;
    const w0: i32 = a >> 5;
    const w1: i32 = b >> 5;
    for (let w: i32 = w0; w <= w1; w = w + 1) {
      const sb: u32 = u32(w == w0 ? (a & 31) : 0);
      const eb: u32 = u32(w == w1 ? (b & 31) : 31);
      const cnt: u32 = eb - sb + u32(1);
      const mask: u32 = cnt == u32(32) ? u32(4294967295) : (((u32(1) << cnt) - u32(1)) << sb);
      this.classes[off + w] = this.classes[off + w] | mask;
    }
    if (icase) {
      const uLo: i32 = a > 65 ? a : 65;
      const uHi: i32 = b < 90 ? b : 90;
      if (uLo <= uHi) this.setClassRange(off, uLo + 32, uHi + 32, false);
      const lLo: i32 = a > 97 ? a : 97;
      const lHi: i32 = b < 122 ? b : 122;
      if (lLo <= lHi) this.setClassRange(off, lLo - 32, lHi - 32, false);
    }
  }

  orShorthand(off: i32, kind: i32): void {
    // 0=\d, 1=\D, 2=\w, 3=\W, 4=\s, 5=\S
    if (kind == 0) {
      this.classes[off + 1] = this.classes[off + 1] | u32(67043328);
    } else if (kind == 1) {
      this.classes[off + 0] = u32(4294967295);
      this.classes[off + 1] = this.classes[off + 1] | (u32(4294967295) ^ u32(67043328));
      for (let w: i32 = 2; w < 8; w = w + 1) this.classes[off + w] = u32(4294967295);
    } else if (kind == 2) {
      this.classes[off + 1] = this.classes[off + 1] | u32(67043328);
      this.classes[off + 2] = this.classes[off + 2] | u32(2281701374);
      this.classes[off + 3] = this.classes[off + 3] | u32(134217726);
    } else if (kind == 3) {
      this.classes[off + 0] = u32(4294967295);
      this.classes[off + 1] = this.classes[off + 1] | (u32(4294967295) ^ u32(67043328));
      this.classes[off + 2] = this.classes[off + 2] | (u32(4294967295) ^ u32(2281701374));
      this.classes[off + 3] = this.classes[off + 3] | (u32(4294967295) ^ u32(134217726));
      for (let w: i32 = 4; w < 8; w = w + 1) this.classes[off + w] = u32(4294967295);
    } else if (kind == 4) {
      this.classes[off + 0] = this.classes[off + 0] | u32(15872);
      this.classes[off + 1] = this.classes[off + 1] | u32(1);
    } else {
      this.classes[off + 0] = this.classes[off + 0] | (u32(4294967295) ^ u32(15872));
      this.classes[off + 1] = this.classes[off + 1] | (u32(4294967295) ^ u32(1));
      for (let w: i32 = 2; w < 8; w = w + 1) this.classes[off + w] = u32(4294967295);
    }
  }

  allocClass(): i32 {
    const idx: i32 = i32(this.classes.length) >> 3;
    for (let i: i32 = 0; i < 8; i = i + 1) this.classes.push(u32(0));
    return idx;
  }

  addNode(kind: i32, a: i32, b: i32, c: i32): i32 {
    const id: i32 = i32(this.nodes.length) >> 2;
    this.nodes.push(kind);
    this.nodes.push(a);
    this.nodes.push(b);
    this.nodes.push(c);
    return id;
  }

  emitUtf8(cp: i32): i32 {
    const s: string = String.fromCodePoint(cp);
    this.literals = this.literals + s;
    return i32(s.length);
  }

  parseEscape(): i32 {
    if (this.pos >= this.len) { this.error = "\\ at end of pattern"; return -20; }
    const c: i32 = i32(this.source.charCodeAt(this.pos));
    this.pos = this.pos + 1;
    if (c == 100) return -10;
    if (c == 68) return -11;
    if (c == 119) return -12;
    if (c == 87) return -13;
    if (c == 115) return -14;
    if (c == 83) return -15;
    if (c == 110) return 10;
    if (c == 114) return 13;
    if (c == 116) return 9;
    if (c == 102) return 12;
    if (c == 118) return 11;
    if (c == 48) return 0;
    if (c == 99) {
      if (this.pos < this.len) {
        const ch: i32 = i32(this.source.charCodeAt(this.pos));
        if ((ch >= 65 && ch <= 90) || (ch >= 97 && ch <= 122)) { this.pos = this.pos + 1; return ch & 31; }
      }
      return 99;
    }
    if (c == 120) {
      if (this.pos + 1 < this.len) {
        const h1: i32 = hexVal(i32(this.source.charCodeAt(this.pos)));
        const h2: i32 = hexVal(i32(this.source.charCodeAt(this.pos + 1)));
        if (h1 >= 0 && h2 >= 0) { this.pos = this.pos + 2; return (h1 << 4) | h2; }
      }
      if ((this.flags & FLAG_U) != 0) { this.error = "Invalid \\x escape"; return -20; }
      return 120;
    }
    if (c == 117) {
      if (this.pos < this.len && i32(this.source.charCodeAt(this.pos)) == 123) {
        this.pos = this.pos + 1;
        let val: i32 = 0;
        let digits: i32 = 0;
        while (this.pos < this.len && i32(this.source.charCodeAt(this.pos)) != 125) {
          const h: i32 = hexVal(i32(this.source.charCodeAt(this.pos)));
          if (h < 0) { this.error = "Invalid \\u{} escape"; return -20; }
          val = (val << 4) | h;
          if (val > 1114111) { this.error = "Unicode code point out of range"; return -20; }
          digits = digits + 1;
          this.pos = this.pos + 1;
        }
        if (digits == 0 || this.pos >= this.len || i32(this.source.charCodeAt(this.pos)) != 125) { this.error = "Unclosed \\u{} escape"; return -20; }
        this.pos = this.pos + 1;
        return val;
      }
      if (this.pos + 3 < this.len) {
        const h1: i32 = hexVal(i32(this.source.charCodeAt(this.pos)));
        const h2: i32 = hexVal(i32(this.source.charCodeAt(this.pos + 1)));
        const h3: i32 = hexVal(i32(this.source.charCodeAt(this.pos + 2)));
        const h4: i32 = hexVal(i32(this.source.charCodeAt(this.pos + 3)));
        if (h1 >= 0 && h2 >= 0 && h3 >= 0 && h4 >= 0) { this.pos = this.pos + 4; return (h1 << 12) | (h2 << 8) | (h3 << 4) | h4; }
      }
      if ((this.flags & FLAG_U) != 0) { this.error = "Invalid \\u escape"; return -20; }
      return 117;
    }
    return c;
  }

  parseCharClass(): i32 {
    const icase: boolean = (this.flags & FLAG_I) != 0;
    let negated: i32 = 0;
    if (this.pos < this.len && i32(this.source.charCodeAt(this.pos)) == 94) { negated = 1; this.pos = this.pos + 1; }
    const classIdx: i32 = this.allocClass();
    const off: i32 = classIdx << 3;
    while (this.pos < this.len && i32(this.source.charCodeAt(this.pos)) != 93) {
      let lo: i32 = -1;
      let isShort: boolean = false;
      const c: i32 = i32(this.source.charCodeAt(this.pos));
      this.pos = this.pos + 1;
      if (c == 92) {
        if (this.pos < this.len && i32(this.source.charCodeAt(this.pos)) == 98) { this.pos = this.pos + 1; lo = 8; }
        else {
          const esc: i32 = this.parseEscape();
          if (esc == -20) return -1;
          if (esc <= -10 && esc >= -15) { this.orShorthand(off, -10 - esc); isShort = true; }
          else lo = esc & 255;
        }
      } else { lo = c; }
      if (isShort) continue;
      if (this.pos + 1 < this.len && i32(this.source.charCodeAt(this.pos)) == 45 && i32(this.source.charCodeAt(this.pos + 1)) != 93) {
        this.pos = this.pos + 1;
        let hi: i32 = -1;
        const c2: i32 = i32(this.source.charCodeAt(this.pos));
        this.pos = this.pos + 1;
        if (c2 == 92) {
          if (this.pos < this.len && i32(this.source.charCodeAt(this.pos)) == 98) { this.pos = this.pos + 1; hi = 8; }
          else {
            const esc2: i32 = this.parseEscape();
            if (esc2 == -20) return -1;
            if (esc2 <= -10 && esc2 >= -15) { this.error = "Invalid character class range"; return -1; }
            hi = esc2 & 255;
          }
        } else { hi = c2; }
        if (hi < lo) { this.error = "Range out of order in character class"; return -1; }
        this.setClassRange(off, lo, hi, icase);
      } else {
        this.setClassBit(off, lo);
        if (icase) {
          const lo2: i32 = asciiLower(lo);
          const hi2: i32 = asciiUpper(lo);
          if (lo2 != lo) this.setClassBit(off, lo2);
          if (hi2 != lo) this.setClassBit(off, hi2);
        }
      }
    }
    if (this.pos >= this.len || i32(this.source.charCodeAt(this.pos)) != 93) { this.error = "Unterminated character class"; return -1; }
    this.pos = this.pos + 1;
    return this.addNode(AST_CLASS, classIdx, negated, 0);
  }

  parseAtom(): i32 {
    const c: i32 = i32(this.source.charCodeAt(this.pos));
    const icase: i32 = (this.flags & FLAG_I) != 0 ? 1 : 0;
    if (c == 94) { this.pos = this.pos + 1; return this.addNode(AST_ASSERT, (this.flags & FLAG_M) != 0 ? ASSERT_BOL : ASSERT_BOS, 0, 0); }
    if (c == 36) { this.pos = this.pos + 1; return this.addNode(AST_ASSERT, (this.flags & FLAG_M) != 0 ? ASSERT_EOL : ASSERT_EOS, 0, 0); }
    if (c == 46) { this.pos = this.pos + 1; return this.addNode(AST_ANY, (this.flags & FLAG_S) != 0 ? 1 : 0, (this.flags & FLAG_U) != 0 ? 1 : 0, 0); }
    if (c == 91) { this.pos = this.pos + 1; return this.parseCharClass(); }
    if (c == 40) {
      this.pos = this.pos + 1;
      let groupIdx: i32 = 0;
      let nameIdx: i32 = -1;
      let lookKind: i32 = -1;
      if (this.pos < this.len && i32(this.source.charCodeAt(this.pos)) == 63) {
        this.pos = this.pos + 1;
        if (this.pos >= this.len) { this.error = "Invalid group"; return -1; }
        const t: i32 = i32(this.source.charCodeAt(this.pos));
        if (t == 58) { this.pos = this.pos + 1; }
        else if (t == 61) { this.pos = this.pos + 1; lookKind = 0; }
        else if (t == 33) { this.pos = this.pos + 1; lookKind = 1; }
        else if (t == 60) {
          this.pos = this.pos + 1;
          if (this.pos >= this.len) { this.error = "Invalid group"; return -1; }
          const t2: i32 = i32(this.source.charCodeAt(this.pos));
          if (t2 == 61) { this.pos = this.pos + 1; lookKind = 2; }
          else if (t2 == 33) { this.pos = this.pos + 1; lookKind = 3; }
          else {
            const ns: i32 = this.pos;
            while (this.pos < this.len && i32(this.source.charCodeAt(this.pos)) != 62) {
              const nc: i32 = i32(this.source.charCodeAt(this.pos));
              if (!isWordByte(nc) && nc != 36) { this.error = "Invalid capture group name"; return -1; }
              this.pos = this.pos + 1;
            }
            if (this.pos >= this.len || this.pos == ns) { this.error = "Invalid capture group name"; return -1; }
            const gname: string = this.source.slice(ns, this.pos);
            this.pos = this.pos + 1;
            for (let k: i32 = 0; k < i32(this.groupNames.length); k = k + 1) {
              if (this.groupNames[k] == gname) { this.error = "Duplicate capture group name: " + gname; return -1; }
            }
            this.groupCount = this.groupCount + 1;
            groupIdx = this.groupCount;
            this.groupNames.push(gname);
            nameIdx = i32(this.groupNames.length) - 1;
          }
        } else { this.error = "Invalid group"; return -1; }
      } else {
        this.groupCount = this.groupCount + 1;
        groupIdx = this.groupCount;
        this.groupNames.push("");
      }
      const inner: i32 = this.parseDisjunction();
      if (this.error != "") return -1;
      if (this.pos >= this.len || i32(this.source.charCodeAt(this.pos)) != 41) { this.error = "Unterminated group"; return -1; }
      this.pos = this.pos + 1;
      if (lookKind >= 0) { this.hasLook = true; return this.addNode(AST_LOOK, inner, lookKind, 0); }
      return this.addNode(AST_GROUP, inner, groupIdx, nameIdx);
    }
    if (c == 92) {
      this.pos = this.pos + 1;
      if (this.pos >= this.len) { this.error = "\\ at end of pattern"; return -1; }
      const nx: i32 = i32(this.source.charCodeAt(this.pos));
      if (nx == 98) { this.pos = this.pos + 1; return this.addNode(AST_ASSERT, ASSERT_WB, 0, 0); }
      if (nx == 66) { this.pos = this.pos + 1; return this.addNode(AST_ASSERT, ASSERT_NWB, 0, 0); }
      if (nx == 107 && this.pos + 1 < this.len && i32(this.source.charCodeAt(this.pos + 1)) == 60) {
        this.pos = this.pos + 2;
        const ns: i32 = this.pos;
        while (this.pos < this.len && i32(this.source.charCodeAt(this.pos)) != 62) this.pos = this.pos + 1;
        if (this.pos >= this.len || this.pos == ns) { this.error = "Invalid named backreference"; return -1; }
        const rname: string = this.source.slice(ns, this.pos);
        this.pos = this.pos + 1;
        const ridx: i32 = i32(this.refNames.length);
        this.refNames.push(rname);
        this.hasBackref = true;
        return this.addNode(AST_BACKREF, -(ridx + 1), icase, 0);
      }
      if (nx >= 49 && nx <= 57) {
        let num: i32 = 0;
        let overflow: boolean = false;
        while (this.pos < this.len) {
          const d: i32 = i32(this.source.charCodeAt(this.pos));
          if (d < 48 || d > 57) break;
          if (num > 100000) overflow = true;
          else num = num * 10 + (d - 48);
          this.pos = this.pos + 1;
        }
        if (overflow) { this.error = "Invalid backreference"; return -1; }
        this.hasBackref = true;
        return this.addNode(AST_BACKREF, num, icase, 0);
      }
      const esc: i32 = this.parseEscape();
      if (esc == -20) return -1;
      if (esc <= -10 && esc >= -15) {
        const classIdx: i32 = this.allocClass();
        this.orShorthand(classIdx << 3, -10 - esc);
        return this.addNode(AST_CLASS, classIdx, 0, 0);
      }
      if (esc > 255) {
        const loff: i32 = i32(this.literals.length);
        const llen: i32 = this.emitUtf8(esc);
        return this.addNode(AST_LIT, loff, llen, icase);
      }
      return this.addNode(AST_BYTE, esc, icase, 0);
    }
    if (c == 42 || c == 43 || c == 63) { this.error = "Nothing to repeat"; return -1; }
    this.pos = this.pos + 1;
    return this.addNode(AST_BYTE, c, icase, 0);
  }

  parseTerm(): i32 {
    const atom: i32 = this.parseAtom();
    if (this.error != "" || atom < 0) return -1;
    if (this.pos >= this.len) return atom;
    const q: i32 = i32(this.source.charCodeAt(this.pos));
    let minRep: i32 = -1;
    let maxRep: i32 = -1;
    if (q == 42) { this.pos = this.pos + 1; minRep = 0; maxRep = -1; }
    else if (q == 43) { this.pos = this.pos + 1; minRep = 1; maxRep = -1; }
    else if (q == 63) { this.pos = this.pos + 1; minRep = 0; maxRep = 1; }
    else if (q == 123) {
      const saved: i32 = this.pos;
      this.pos = this.pos + 1;
      let n1: i32 = 0;
      let d1: i32 = 0;
      while (this.pos < this.len) {
        const ch: i32 = i32(this.source.charCodeAt(this.pos));
        if (ch < 48 || ch > 57) break;
        n1 = n1 * 10 + (ch - 48);
        d1 = d1 + 1;
        this.pos = this.pos + 1;
      }
      if (d1 > 0 && this.pos < this.len) {
        const sep: i32 = i32(this.source.charCodeAt(this.pos));
        if (sep == 125) { this.pos = this.pos + 1; minRep = n1; maxRep = n1; }
        else if (sep == 44) {
          this.pos = this.pos + 1;
          if (this.pos < this.len && i32(this.source.charCodeAt(this.pos)) == 125) { this.pos = this.pos + 1; minRep = n1; maxRep = -1; }
          else {
            let n2: i32 = 0;
            let d2: i32 = 0;
            while (this.pos < this.len) {
              const ch: i32 = i32(this.source.charCodeAt(this.pos));
              if (ch < 48 || ch > 57) break;
              n2 = n2 * 10 + (ch - 48);
              d2 = d2 + 1;
              this.pos = this.pos + 1;
            }
            if (d2 > 0 && this.pos < this.len && i32(this.source.charCodeAt(this.pos)) == 125) {
              this.pos = this.pos + 1;
              if (n2 < n1) { this.error = "Numbers out of order in {} quantifier"; return -1; }
              minRep = n1; maxRep = n2;
            } else { this.pos = saved; }
          }
        } else { this.pos = saved; }
      } else { this.pos = saved; }
    }
    if (minRep < 0) return atom;
    if (this.nodes[atom << 2] == AST_ASSERT) { this.error = "Nothing to repeat"; return -1; }
    let greedy: i32 = 1;
    if (this.pos < this.len && i32(this.source.charCodeAt(this.pos)) == 63) { greedy = 0; this.pos = this.pos + 1; }
    return this.addNode(AST_QUANT, atom, minRep, ((maxRep + 1) << 1) | greedy);
  }

  parseAlternative(): i32 {
    let items: i32[] = [];
    while (this.pos < this.len) {
      const c: i32 = i32(this.source.charCodeAt(this.pos));
      if (c == 124 || c == 41) break;
      const term: i32 = this.parseTerm();
      if (this.error != "") return -1;
      items.push(term);
    }
    const cnt: i32 = i32(items.length);
    if (cnt == 0) return this.addNode(AST_EMPTY, 0, 0, 0);
    if (cnt == 1) return items[0];
    let merged: i32[] = [];
    let i: i32 = 0;
    while (i < cnt) {
      const id: i32 = items[i];
      if (this.nodes[id << 2] == AST_BYTE && this.nodes[(id << 2) + 1] < 128 && i + 1 < cnt && this.nodes[items[i + 1] << 2] == AST_BYTE && this.nodes[(items[i + 1] << 2) + 1] < 128 && this.nodes[(id << 2) + 2] == this.nodes[(items[i + 1] << 2) + 2]) {
        const icase: i32 = this.nodes[(id << 2) + 2];
        const litOff: i32 = i32(this.literals.length);
        let litLen: i32 = 0;
        while (i < cnt && this.nodes[items[i] << 2] == AST_BYTE && this.nodes[(items[i] << 2) + 1] < 128 && this.nodes[(items[i] << 2) + 2] == icase) {
          this.literals = this.literals + String.fromCharCode(this.nodes[(items[i] << 2) + 1]);
          litLen = litLen + 1;
          i = i + 1;
        }
        merged.push(this.addNode(AST_LIT, litOff, litLen, icase));
      } else { merged.push(id); i = i + 1; }
    }
    if (i32(merged.length) == 1) return merged[0];
    const off: i32 = i32(this.extra.length);
    for (let k: i32 = 0; k < i32(merged.length); k = k + 1) this.extra.push(merged[k]);
    return this.addNode(AST_SEQ, off, i32(merged.length), 0);
  }

  parseDisjunction(): i32 {
    const first: i32 = this.parseAlternative();
    if (this.error != "") return -1;
    if (this.pos >= this.len || i32(this.source.charCodeAt(this.pos)) != 124) return first;
    let branches: i32[] = [first];
    while (this.pos < this.len && i32(this.source.charCodeAt(this.pos)) == 124) {
      this.pos = this.pos + 1;
      const alt: i32 = this.parseAlternative();
      if (this.error != "") return -1;
      branches.push(alt);
    }
    const off: i32 = i32(this.extra.length);
    for (let k: i32 = 0; k < i32(branches.length); k = k + 1) this.extra.push(branches[k]);
    return this.addNode(AST_ALT, off, i32(branches.length), 0);
  }

  parse(): void {
    if (this.error != "") return;
    this.root = this.parseDisjunction();
    if (this.error == "" && this.pos < this.len) this.error = "Unmatched ')'";
    if (this.error != "") return;
    const nNodes: i32 = i32(this.nodes.length) >> 2;
    for (let id: i32 = 0; id < nNodes; id = id + 1) {
      const base: i32 = id << 2;
      if (this.nodes[base] != AST_BACKREF) continue;
      const g: i32 = this.nodes[base + 1];
      if (g < 0) {
        const rname: string = this.refNames[(-g) - 1];
        let found: i32 = -1;
        for (let k: i32 = 0; k < i32(this.groupNames.length); k = k + 1) {
          if (this.groupNames[k] == rname) { found = k + 1; break; }
        }
        if (found < 0) { this.error = "Invalid named capture referenced: " + rname; return; }
        this.nodes[base + 1] = found;
      } else if (g > this.groupCount) {
        if ((this.flags & FLAG_U) != 0) { this.error = "Invalid backreference"; return; }
        this.nodes[base] = AST_BYTE;
        this.nodes[base + 1] = g & 255;
      }
    }
  }

  isAnchoredStart(id: i32): boolean {
    const base: i32 = id << 2;
    const k: i32 = this.nodes[base];
    if (k == AST_ASSERT) return this.nodes[base + 1] == ASSERT_BOS;
    if (k == AST_GROUP) return this.isAnchoredStart(this.nodes[base + 1]);
    if (k == AST_SEQ) return this.isAnchoredStart(this.extra[this.nodes[base + 1]]);
    if (k == AST_ALT) {
      const off: i32 = this.nodes[base + 1];
      const cnt: i32 = this.nodes[base + 2];
      for (let i: i32 = 0; i < cnt; i = i + 1) if (!this.isAnchoredStart(this.extra[off + i])) return false;
      return cnt > 0;
    }
    return false;
  }

  needsBacktrack(): boolean {
    if (this.hasBackref || this.hasLook) return true;
    const nNodes: i32 = i32(this.nodes.length) >> 2;
    const unicode: boolean = (this.flags & FLAG_U) != 0;
    for (let i: i32 = 0; i < nNodes; i = i + 1) {
      const base: i32 = i << 2;
      const k: i32 = this.nodes[base];
      if (k == AST_BACKREF || k == AST_LOOK) return true;
      if (k == AST_ANY && unicode) return true;
      if (k == AST_QUANT) {
        const minR: i32 = this.nodes[base + 2];
        const maxR: i32 = (this.nodes[base + 3] >> 1) - 1;
        if (minR > 32 || maxR > 32) return true;
      }
    }
    return false;
  }

  minGroup(id: i32): i32 {
    const base: i32 = id << 2;
    const k: i32 = this.nodes[base];
    if (k == AST_GROUP) {
      const g: i32 = this.nodes[base + 2];
      const sub: i32 = this.minGroup(this.nodes[base + 1]);
      return (g > 0 && (sub < 0 || g < sub)) ? g : sub;
    }
    if (k == AST_QUANT || k == AST_LOOK) return this.minGroup(this.nodes[base + 1]);
    if (k == AST_SEQ || k == AST_ALT) {
      const off: i32 = this.nodes[base + 1];
      const cnt: i32 = this.nodes[base + 2];
      let best: i32 = -1;
      for (let i: i32 = 0; i < cnt; i = i + 1) {
        const s: i32 = this.minGroup(this.extra[off + i]);
        if (s > 0 && (best < 0 || s < best)) best = s;
      }
      return best;
    }
    return -1;
  }

  maxGroup(id: i32): i32 {
    const base: i32 = id << 2;
    const k: i32 = this.nodes[base];
    if (k == AST_GROUP) {
      const g: i32 = this.nodes[base + 2];
      const sub: i32 = this.maxGroup(this.nodes[base + 1]);
      return g > sub ? g : sub;
    }
    if (k == AST_QUANT || k == AST_LOOK) return this.maxGroup(this.nodes[base + 1]);
    if (k == AST_SEQ || k == AST_ALT) {
      const off: i32 = this.nodes[base + 1];
      const cnt: i32 = this.nodes[base + 2];
      let best: i32 = -1;
      for (let i: i32 = 0; i < cnt; i = i + 1) {
        const s: i32 = this.maxGroup(this.extra[off + i]);
        if (s > best) best = s;
      }
      return best;
    }
    return -1;
  }

  canMatchEmpty(id: i32): boolean {
    const base: i32 = id << 2;
    const k: i32 = this.nodes[base];
    if (k == AST_EMPTY || k == AST_ASSERT || k == AST_LOOK || k == AST_BACKREF) return true;
    if (k == AST_BYTE || k == AST_ANY || k == AST_CLASS) return false;
    if (k == AST_LIT) return this.nodes[base + 2] == 0;
    if (k == AST_GROUP) return this.canMatchEmpty(this.nodes[base + 1]);
    if (k == AST_QUANT) return this.nodes[base + 2] == 0 || this.canMatchEmpty(this.nodes[base + 1]);
    if (k == AST_SEQ) {
      const off: i32 = this.nodes[base + 1];
      const cnt: i32 = this.nodes[base + 2];
      for (let i: i32 = 0; i < cnt; i = i + 1) if (!this.canMatchEmpty(this.extra[off + i])) return false;
      return true;
    }
    if (k == AST_ALT) {
      const off: i32 = this.nodes[base + 1];
      const cnt: i32 = this.nodes[base + 2];
      for (let i: i32 = 0; i < cnt; i = i + 1) if (this.canMatchEmpty(this.extra[off + i])) return true;
      return false;
    }
    return true;
  }

  computeFirstMask(id: i32): boolean {
    const base: i32 = id << 2;
    const k: i32 = this.nodes[base];
    if (k == AST_BYTE) {
      const b: i32 = this.nodes[base + 1];
      this.setClassBit(0, b);
      if (this.nodes[base + 2] != 0) { this.setClassBit(0, asciiLower(b)); this.setClassBit(0, asciiUpper(b)); }
      return true;
    }
    if (k == AST_LIT) {
      if (this.nodes[base + 2] <= 0) return false;
      const b: i32 = i32(this.literals.charCodeAt(this.nodes[base + 1]));
      this.setClassBit(0, b);
      if (this.nodes[base + 3] != 0) { this.setClassBit(0, asciiLower(b)); this.setClassBit(0, asciiUpper(b)); }
      return true;
    }
    if (k == AST_CLASS) {
      const cOff: i32 = this.nodes[base + 1] << 3;
      const neg: boolean = this.nodes[base + 2] != 0;
      for (let w: i32 = 0; w < 8; w = w + 1) {
        const val: u32 = neg ? (u32(4294967295) ^ this.classes[cOff + w]) : this.classes[cOff + w];
        this.classes[w] = this.classes[w] | val;
      }
      return true;
    }
    if (k == AST_GROUP) return this.computeFirstMask(this.nodes[base + 1]);
    if (k == AST_QUANT) return this.nodes[base + 2] > 0 && this.computeFirstMask(this.nodes[base + 1]);
    if (k == AST_SEQ) {
      const off: i32 = this.nodes[base + 1];
      const cnt: i32 = this.nodes[base + 2];
      for (let i: i32 = 0; i < cnt; i = i + 1) {
        const child: i32 = this.extra[off + i];
        const ck: i32 = this.nodes[child << 2];
        if (ck == AST_ASSERT || ck == AST_EMPTY) continue;
        if (!this.computeFirstMask(child)) return false;
        if (!this.canMatchEmpty(child)) return true;
      }
      return false;
    }
    if (k == AST_ALT) {
      const off: i32 = this.nodes[base + 1];
      const cnt: i32 = this.nodes[base + 2];
      for (let i: i32 = 0; i < cnt; i = i + 1) if (!this.computeFirstMask(this.extra[off + i])) return false;
      return cnt > 0;
    }
    return false;
  }

  emitOp(op: i32, a: i32, b: i32): i32 {
    const pc: i32 = i32(this.code.length) / 3;
    this.code.push(op); this.code.push(a); this.code.push(b);
    return pc;
  }
  nextPc(): i32 { return i32(this.code.length) / 3; }

  emitNode(id: i32): void {
    const base: i32 = id << 2;
    const k: i32 = this.nodes[base];
    if (k == AST_EMPTY) return;
    if (k == AST_BYTE) { this.emitOp(OP_BYTE, this.nodes[base + 1], this.nodes[base + 2]); return; }
    if (k == AST_LIT) {
      const loff: i32 = this.nodes[base + 1];
      const llen: i32 = this.nodes[base + 2];
      const ic: i32 = this.nodes[base + 3];
      if (this.useBacktrack) {
        this.emitOp(OP_LIT, loff, (llen << 1) | ic);
      } else {
        for (let i: i32 = 0; i < llen; i = i + 1) this.emitOp(OP_BYTE, i32(this.literals.charCodeAt(loff + i)), ic);
      }
      return;
    }
    if (k == AST_ANY) { this.emitOp(OP_ANY, this.nodes[base + 1], this.nodes[base + 2]); return; }
    if (k == AST_CLASS) { this.emitOp(OP_CLASS, this.nodes[base + 1], this.nodes[base + 2]); return; }
    if (k == AST_ASSERT) { this.emitOp(OP_ASSERT, this.nodes[base + 1], 0); return; }
    if (k == AST_BACKREF) { this.emitOp(OP_BACKREF, this.nodes[base + 1], this.nodes[base + 2]); return; }
    if (k == AST_GROUP) {
      const g: i32 = this.nodes[base + 2];
      if (g > 0) this.emitOp(OP_SAVE, g * 2, 0);
      this.emitNode(this.nodes[base + 1]);
      if (g > 0) this.emitOp(OP_SAVE, g * 2 + 1, 0);
      return;
    }
    if (k == AST_LOOK) {
      const lookPc: i32 = this.emitOp(OP_LOOK, this.nodes[base + 2], 0);
      this.emitNode(this.nodes[base + 1]);
      this.emitOp(OP_MATCH, 0, 0);
      this.code[lookPc * 3 + 2] = this.nextPc();
      return;
    }
    if (k == AST_SEQ) {
      const off: i32 = this.nodes[base + 1];
      const cnt: i32 = this.nodes[base + 2];
      for (let i: i32 = 0; i < cnt; i = i + 1) this.emitNode(this.extra[off + i]);
      return;
    }
    if (k == AST_ALT) {
      const off: i32 = this.nodes[base + 1];
      const cnt: i32 = this.nodes[base + 2];
      let jmps: i32[] = [];
      for (let i: i32 = 0; i < cnt; i = i + 1) {
        if (i < cnt - 1) {
          const sp: i32 = this.emitOp(OP_SPLIT, this.nextPc() + 1, 0);
          this.emitNode(this.extra[off + i]);
          jmps.push(this.emitOp(OP_JMP, 0, 0));
          this.code[sp * 3 + 2] = this.nextPc();
        } else {
          this.emitNode(this.extra[off + i]);
        }
      }
      const endPc: i32 = this.nextPc();
      for (let i: i32 = 0; i < i32(jmps.length); i = i + 1) this.code[jmps[i] * 3 + 1] = endPc;
      return;
    }
    if (k == AST_QUANT) {
      const child: i32 = this.nodes[base + 1];
      const minR: i32 = this.nodes[base + 2];
      const maxR: i32 = (this.nodes[base + 3] >> 1) - 1;
      const greedy: boolean = (this.nodes[base + 3] & 1) != 0;
      const minG: i32 = this.minGroup(child);
      const maxG: i32 = this.maxGroup(child);
      const canEmpty: boolean = this.useBacktrack && this.canMatchEmpty(child);

      if (minR > 32 || maxR > 32) {
        const rSlot: i32 = this.repSlots;
        this.repSlots = this.repSlots + 1;
        const eSlot: i32 = canEmpty ? this.emptySlots : -1;
        if (canEmpty) this.emptySlots = this.emptySlots + 1;
        this.emitOp(OP_REP_INIT, rSlot, 0);
        const loopPc: i32 = this.nextPc();
        this.emitOp(OP_REP_LT, rSlot, minR);
        const jmpBodyPc: i32 = this.emitOp(OP_JMP, 0, 0);
        let jmpAfterPc: i32 = -1;
        if (maxR >= 0) {
          this.emitOp(OP_REP_GE, rSlot, maxR);
          jmpAfterPc = this.emitOp(OP_JMP, 0, 0);
        }
        const spPc: i32 = this.emitOp(OP_SPLIT, 0, 0);
        const bodyPc: i32 = this.nextPc();
        this.code[jmpBodyPc * 3 + 1] = bodyPc;
        if (eSlot >= 0) this.emitOp(OP_EMPTY_MARK, eSlot, 0);
        if (minG > 0) this.emitOp(OP_CLEAR_CAPS, minG, maxG);
        this.emitNode(child);
        if (eSlot >= 0) this.emitOp(OP_EMPTY_CHECK, eSlot, 0);
        this.emitOp(OP_REP_INC, rSlot, loopPc);
        const afterPc: i32 = this.nextPc();
        if (jmpAfterPc >= 0) this.code[jmpAfterPc * 3 + 1] = afterPc;
        this.code[spPc * 3 + 1] = greedy ? bodyPc : afterPc;
        this.code[spPc * 3 + 2] = greedy ? afterPc : bodyPc;
        return;
      }

      for (let i: i32 = 0; i < minR; i = i + 1) {
        if (i > 0 && minG > 0) this.emitOp(OP_CLEAR_CAPS, minG, maxG);
        this.emitNode(child);
      }
      if (maxR < 0) {
        const eSlot: i32 = canEmpty ? this.emptySlots : -1;
        if (canEmpty) this.emptySlots = this.emptySlots + 1;
        const loopPc: i32 = this.nextPc();
        const spPc: i32 = this.emitOp(OP_SPLIT, 0, 0);
        const bodyPc: i32 = this.nextPc();
        if (eSlot >= 0) this.emitOp(OP_EMPTY_MARK, eSlot, 0);
        if (minG > 0) this.emitOp(OP_CLEAR_CAPS, minG, maxG);
        this.emitNode(child);
        if (eSlot >= 0) this.emitOp(OP_EMPTY_CHECK, eSlot, 0);
        this.emitOp(OP_JMP, loopPc, 0);
        const afterPc: i32 = this.nextPc();
        this.code[spPc * 3 + 1] = greedy ? bodyPc : afterPc;
        this.code[spPc * 3 + 2] = greedy ? afterPc : bodyPc;
      } else if (maxR > minR) {
        const rem: i32 = maxR - minR;
        let splits: i32[] = [];
        for (let i: i32 = 0; i < rem; i = i + 1) {
          const spPc: i32 = this.emitOp(OP_SPLIT, 0, 0);
          const bodyPc: i32 = this.nextPc();
          if (minG > 0 && (minR > 0 || i > 0)) this.emitOp(OP_CLEAR_CAPS, minG, maxG);
          this.emitNode(child);
          if (greedy) this.code[spPc * 3 + 1] = bodyPc;
          else this.code[spPc * 3 + 2] = bodyPc;
          splits.push(spPc);
        }
        const afterPc: i32 = this.nextPc();
        for (let i: i32 = 0; i < i32(splits.length); i = i + 1) {
          if (greedy) this.code[splits[i] * 3 + 2] = afterPc;
          else this.code[splits[i] * 3 + 1] = afterPc;
        }
      }
    }
  }

  compile(): CompiledRegex {
    this.parse();
    if (this.error != "") {
      return new CompiledRegex(this.source, this.canonFlags, [], [], "", [], [0, 0, 0, 0, -1, 0, 0, 0, 0], this.error);
    }
    this.useBacktrack = this.needsBacktrack();
    const anchoredStart: boolean = this.isAnchoredStart(this.root);

    let prefixOff: i32 = -1;
    let prefixLen: i32 = 0;
    let prefixIcase: boolean = false;
    let isPureLiteral: boolean = false;

    const rk: i32 = this.nodes[this.root << 2];
    if (rk == AST_BYTE && this.nodes[(this.root << 2) + 1] < 128) {
      prefixOff = i32(this.literals.length);
      this.literals = this.literals + String.fromCharCode(this.nodes[(this.root << 2) + 1]);
      prefixLen = 1;
      prefixIcase = this.nodes[(this.root << 2) + 2] != 0;
      isPureLiteral = true;
    } else if (rk == AST_LIT) {
      prefixOff = this.nodes[(this.root << 2) + 1];
      prefixLen = this.nodes[(this.root << 2) + 2];
      prefixIcase = this.nodes[(this.root << 2) + 3] != 0;
      isPureLiteral = true;
    } else if (rk == AST_SEQ) {
      const firstChild: i32 = this.extra[this.nodes[(this.root << 2) + 1]];
      const fk: i32 = this.nodes[firstChild << 2];
      if (fk == AST_BYTE && this.nodes[(firstChild << 2) + 1] < 128) {
        prefixOff = i32(this.literals.length);
        this.literals = this.literals + String.fromCharCode(this.nodes[(firstChild << 2) + 1]);
        prefixLen = 1;
        prefixIcase = this.nodes[(firstChild << 2) + 2] != 0;
      } else if (fk == AST_LIT) {
        prefixOff = this.nodes[(firstChild << 2) + 1];
        prefixLen = this.nodes[(firstChild << 2) + 2];
        prefixIcase = this.nodes[(firstChild << 2) + 3] != 0;
      }
    }

    let hasFirstMask: boolean = false;
    if (!anchoredStart && prefixLen == 0) {
      hasFirstMask = this.computeFirstMask(this.root);
      if (hasFirstMask) {
        let allOnes: boolean = true;
        for (let w: i32 = 0; w < 8; w = w + 1) if (this.classes[w] != u32(4294967295)) { allOnes = false; break; }
        if (allOnes) hasFirstMask = false;
      }
    }

    let isLinearFast: boolean = false;
    let anchorOff: i32 = -1;
    let anchorByte: i32 = -1;
    if (!isPureLiteral && !this.useBacktrack) {
      this.aotSteps = [];
      if (this.flattenAot(this.root) && this.verifyDisjointAot()) {
        isLinearFast = true;
        this.emitLinearCode();
        if (!anchoredStart && prefixLen == 0) {
          let curOff: i32 = 0;
          let bestScore: i32 = 0;
          const nSteps: i32 = i32(this.aotSteps.length) >> 1;
          for (let i: i32 = 0; i < nSteps; i = i + 1) {
            if (this.aotSteps[i * 2] != 0) continue;
            const nid: i32 = this.aotSteps[i * 2 + 1];
            const nb: i32 = nid << 2;
            const nk: i32 = this.nodes[nb];
            if (nk == AST_ASSERT) continue;
            if (nk == AST_BYTE) {
              const b: i32 = this.nodes[nb + 1];
              const ic: boolean = this.nodes[nb + 2] != 0;
              if (!ic || asciiLower(b) == asciiUpper(b)) {
                const sc: i32 = isWordByte(b) ? 1 : 2;
                if (sc > bestScore) { bestScore = sc; anchorOff = curOff; anchorByte = b; }
              }
              curOff = curOff + 1;
            } else if (nk == AST_LIT) {
              const loff: i32 = this.nodes[nb + 1];
              const llen: i32 = this.nodes[nb + 2];
              const ic: boolean = this.nodes[nb + 3] != 0;
              for (let j: i32 = 0; j < llen; j = j + 1) {
                const b: i32 = i32(this.literals.charCodeAt(loff + j));
                if (!ic || asciiLower(b) == asciiUpper(b)) {
                  const sc: i32 = isWordByte(b) ? 1 : 2;
                  if (sc > bestScore) { bestScore = sc; anchorOff = curOff + j; anchorByte = b; }
                }
              }
              curOff = curOff + llen;
            } else if (nk == AST_CLASS || nk == AST_ANY) {
              curOff = curOff + 1;
            } else if (nk == AST_QUANT) {
              const minR: i32 = this.nodes[nb + 2];
              const maxR: i32 = (this.nodes[nb + 3] >> 1) - 1;
              if (minR == maxR) curOff = curOff + minR;
              else break;
            } else {
              break;
            }
          }
        }
      }
    }
    if (!isLinearFast) {
      this.emitOp(OP_SAVE, 0, 0);
      this.emitNode(this.root);
      this.emitOp(OP_SAVE, 1, 0);
      this.emitOp(OP_MATCH, 0, 0);
    }

    let fastFlags: i32 = 0;
    if (hasFirstMask) fastFlags = fastFlags | 1;
    if (isPureLiteral) fastFlags = fastFlags | 2;
    if (prefixIcase) fastFlags = fastFlags | 4;
    if (isLinearFast) fastFlags = fastFlags | 8;
    if (anchorOff >= 0) fastFlags = fastFlags | 16;

    const meta: i32[] = [
      this.flags, this.groupCount, this.useBacktrack ? 1 : 0, anchoredStart ? 1 : 0,
      prefixOff, prefixLen, this.emptySlots, fastFlags, this.repSlots, anchorOff, anchorByte,
    ];
    return new CompiledRegex(this.source, this.canonFlags, this.code, this.classes, this.literals, this.groupNames, meta, "");
  }

  emitLin4(op: i32, a: i32, b: i32, c: i32): void {
    this.code.push(op); this.code.push(a); this.code.push(b); this.code.push(c);
  }

  emitLinearCode(): void {
    const nSteps: i32 = i32(this.aotSteps.length) >> 1;
    for (let i: i32 = 0; i < nSteps; i = i + 1) {
      const sk: i32 = this.aotSteps[i * 2];
      const arg: i32 = this.aotSteps[i * 2 + 1];
      if (sk == 1) { this.emitLin4(LIN_SAVE, arg * 2, 0, 0); continue; }
      if (sk == 2) { this.emitLin4(LIN_SAVE, arg * 2 + 1, 0, 0); continue; }
      const base: i32 = arg << 2;
      const k: i32 = this.nodes[base];
      if (k == AST_ASSERT) this.emitLin4(LIN_ASSERT, this.nodes[base + 1], 0, 0);
      else if (k == AST_BYTE) this.emitLin4(LIN_BYTE, this.nodes[base + 1], this.nodes[base + 2], 0);
      else if (k == AST_LIT) this.emitLin4(LIN_LIT, this.nodes[base + 1], this.nodes[base + 2], this.nodes[base + 3]);
      else if (k == AST_ANY) this.emitLin4(LIN_ANY, this.nodes[base + 1], 0, 0);
      else if (k == AST_CLASS) this.emitLin4(LIN_CLASS, this.nodes[base + 1], this.nodes[base + 2], 0);
      else if (k == AST_QUANT) {
        const child: i32 = this.nodes[base + 1];
        const minR: i32 = this.nodes[base + 2];
        const maxR: i32 = (this.nodes[base + 3] >> 1) - 1;
        const cBase: i32 = child << 2;
        const ck: i32 = this.nodes[cBase];
        if (ck == AST_BYTE) this.emitLin4(LIN_Q_BYTE, (this.nodes[cBase + 1] << 1) | this.nodes[cBase + 2], minR, maxR);
        else if (ck == AST_ANY) this.emitLin4(LIN_Q_ANY, this.nodes[cBase + 1], minR, maxR);
        else if (ck == AST_CLASS) this.emitLin4(LIN_Q_CLASS, (this.nodes[cBase + 1] << 1) | this.nodes[cBase + 2], minR, maxR);
      }
    }
  }

  // ── Análisis y generación AOT (@etsgen) ───────────────────────────────────

  flattenAot(id: i32): boolean {
    const base: i32 = id << 2;
    const k: i32 = this.nodes[base];
    if (k == AST_EMPTY) return true;
    if (k == AST_BYTE || k == AST_LIT || k == AST_CLASS || k == AST_ASSERT) {
      this.aotSteps.push(0); this.aotSteps.push(id);
      return true;
    }
    if (k == AST_ANY) {
      if ((this.flags & FLAG_U) != 0) return false;
      this.aotSteps.push(0); this.aotSteps.push(id);
      return true;
    }
    if (k == AST_GROUP) {
      const g: i32 = this.nodes[base + 2];
      if (g > 0) { this.aotSteps.push(1); this.aotSteps.push(g); }
      if (!this.flattenAot(this.nodes[base + 1])) return false;
      if (g > 0) { this.aotSteps.push(2); this.aotSteps.push(g); }
      return true;
    }
    if (k == AST_SEQ) {
      const off: i32 = this.nodes[base + 1];
      const cnt: i32 = this.nodes[base + 2];
      for (let i: i32 = 0; i < cnt; i = i + 1) if (!this.flattenAot(this.extra[off + i])) return false;
      return true;
    }
    if (k == AST_QUANT) {
      const child: i32 = this.nodes[base + 1];
      const ck: i32 = this.nodes[child << 2];
      if ((this.nodes[base + 3] & 1) == 0) return false;
      if (ck != AST_BYTE && ck != AST_CLASS && ck != AST_ANY) return false;
      if (ck == AST_ANY && (this.flags & FLAG_U) != 0) return false;
      this.aotSteps.push(0); this.aotSteps.push(id);
      return true;
    }
    return false;
  }

  atomMaskWords(atomId: i32): u32[] {
    let bits: u32[] = [u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(0)];
    const base: i32 = atomId << 2;
    const k: i32 = this.nodes[base];
    if (k == AST_BYTE) {
      const b: i32 = this.nodes[base + 1];
      bits[b >> 5] = bits[b >> 5] | (u32(1) << u32(b & 31));
      if (this.nodes[base + 2] != 0) {
        const lo: i32 = asciiLower(b); const hi: i32 = asciiUpper(b);
        bits[lo >> 5] = bits[lo >> 5] | (u32(1) << u32(lo & 31));
        bits[hi >> 5] = bits[hi >> 5] | (u32(1) << u32(hi & 31));
      }
      return bits;
    }
    if (k == AST_LIT) {
      if (this.nodes[base + 2] <= 0) return [];
      const b: i32 = i32(this.literals.charCodeAt(this.nodes[base + 1]));
      bits[b >> 5] = bits[b >> 5] | (u32(1) << u32(b & 31));
      if (this.nodes[base + 3] != 0) {
        const lo: i32 = asciiLower(b); const hi: i32 = asciiUpper(b);
        bits[lo >> 5] = bits[lo >> 5] | (u32(1) << u32(lo & 31));
        bits[hi >> 5] = bits[hi >> 5] | (u32(1) << u32(hi & 31));
      }
      return bits;
    }
    if (k == AST_CLASS) {
      const cOff: i32 = this.nodes[base + 1] << 3;
      const neg: boolean = this.nodes[base + 2] != 0;
      for (let w: i32 = 0; w < 8; w = w + 1) bits[w] = neg ? (u32(4294967295) ^ this.classes[cOff + w]) : this.classes[cOff + w];
      return bits;
    }
    if (k == AST_ANY) {
      for (let w: i32 = 0; w < 8; w = w + 1) bits[w] = u32(4294967295);
      if (this.nodes[base + 1] == 0) bits[0] = bits[0] ^ (u32(1) << u32(10)) ^ (u32(1) << u32(13));
      return bits;
    }
    return [];
  }

  verifyDisjointAot(): boolean {
    const nSteps: i32 = i32(this.aotSteps.length) >> 1;
    for (let i: i32 = 0; i < nSteps; i = i + 1) {
      if (this.aotSteps[i * 2] != 0) continue;
      const id: i32 = this.aotSteps[i * 2 + 1];
      const base: i32 = id << 2;
      if (this.nodes[base] != AST_QUANT) continue;
      const minR: i32 = this.nodes[base + 2];
      const maxR: i32 = (this.nodes[base + 3] >> 1) - 1;
      if (minR == maxR) continue;
      let nextNode: i32 = -1;
      for (let j: i32 = i + 1; j < nSteps; j = j + 1) {
        if (this.aotSteps[j * 2] == 0) { nextNode = this.aotSteps[j * 2 + 1]; break; }
      }
      if (nextNode < 0) continue;
      const nk: i32 = this.nodes[nextNode << 2];
      if (nk == AST_ASSERT && this.nodes[(nextNode << 2) + 1] == ASSERT_EOS) {
        let more: boolean = false;
        for (let j: i32 = i + 1; j < nSteps; j = j + 1) {
          if (this.aotSteps[j * 2] == 0 && this.aotSteps[j * 2 + 1] != nextNode) { more = true; break; }
        }
        if (!more) continue;
      }
      const m1: u32[] = this.atomMaskWords(this.nodes[base + 1]);
      if (i32(m1.length) != 8) return false;
      let m2: u32[] = [];
      if (nk == AST_QUANT) {
        if (this.nodes[(nextNode << 2) + 2] == 0) return false;
        m2 = this.atomMaskWords(this.nodes[(nextNode << 2) + 1]);
      } else {
        m2 = this.atomMaskWords(nextNode);
      }
      if (i32(m2.length) != 8) return false;
      for (let w: i32 = 0; w < 8; w = w + 1) if ((m1[w] & m2[w]) != u32(0)) return false;
    }
    return true;
  }

  emitBytePred(atomId: i32, varName: string, clsPrefix: string): string {
    const base: i32 = atomId << 2;
    const k: i32 = this.nodes[base];
    if (k == AST_BYTE) {
      const b: i32 = this.nodes[base + 1];
      if (this.nodes[base + 2] != 0) {
        const lo: i32 = asciiLower(b); const hi: i32 = asciiUpper(b);
        if (lo != hi) return `(${varName} == ${this.kRef(lo)} || ${varName} == ${this.kRef(hi)})`;
      }
      return `(${varName} == ${this.kRef(b)})`;
    }
    if (k == AST_ANY) return this.nodes[base + 1] != 0 ? `(${varName} >= ${this.kRef(0)})` : `(${varName} != ${this.kRef(10)} && ${varName} != ${this.kRef(13)})`;
    if (k == AST_CLASS) {
      const cIdx: i32 = this.nodes[base + 1];
      const cOff: i32 = cIdx << 3;
      const neg: boolean = this.nodes[base + 2] != 0;
      const w0: u32 = this.classes[cOff + 0]; const w1: u32 = this.classes[cOff + 1];
      const w2: u32 = this.classes[cOff + 2]; const w3: u32 = this.classes[cOff + 3];
      const w4: u32 = this.classes[cOff + 4]; const w5: u32 = this.classes[cOff + 5];
      const w6: u32 = this.classes[cOff + 6]; const w7: u32 = this.classes[cOff + 7];
      let expr: string = "";
      if (w0 == u32(0) && w1 == u32(67043328) && w2 == u32(0) && w3 == u32(0) && w4 == u32(0) && w5 == u32(0) && w6 == u32(0) && w7 == u32(0)) {
        expr = `(${varName} >= ${this.kRef(48)} && ${varName} <= ${this.kRef(57)})`;
      } else if (w0 == u32(0) && w1 == u32(67043328) && w2 == u32(2281701374) && w3 == u32(134217726) && w4 == u32(0) && w5 == u32(0) && w6 == u32(0) && w7 == u32(0)) {
        expr = `((${varName} >= ${this.kRef(48)} && ${varName} <= ${this.kRef(57)}) || (${varName} >= ${this.kRef(65)} && ${varName} <= ${this.kRef(90)}) || (${varName} >= ${this.kRef(97)} && ${varName} <= ${this.kRef(122)}) || ${varName} == ${this.kRef(95)})`;
      } else if (w0 == u32(15872) && w1 == u32(1) && w2 == u32(0) && w3 == u32(0) && w4 == u32(0) && w5 == u32(0) && w6 == u32(0) && w7 == u32(0)) {
        expr = `(${varName} == ${this.kRef(32)} || (${varName} >= ${this.kRef(9)} && ${varName} <= ${this.kRef(13)}))`;
      } else {
        let parts: string[] = [];
        let inRun: boolean = false;
        let runLo: i32 = 0;
        let tooMany: boolean = false;
        for (let w: i32 = 0; w < 8 && !tooMany; w = w + 1) {
          const word: u32 = this.classes[cOff + w];
          if (word == u32(0)) {
            if (inRun) {
              const runHi: i32 = (w << 5) - 1;
              parts.push(runLo == runHi ? `${varName} == ${this.kRef(runLo)}` : `(${varName} >= ${this.kRef(runLo)} && ${varName} <= ${this.kRef(runHi)})`);
              inRun = false;
              if (i32(parts.length) > 8) tooMany = true;
            }
            continue;
          }
          for (let bit: i32 = 0; bit < 32; bit = bit + 1) {
            const set: boolean = ((word >> u32(bit)) & u32(1)) != u32(0);
            const bVal: i32 = (w << 5) | bit;
            if (set && !inRun) { runLo = bVal; inRun = true; }
            else if (!set && inRun) {
              parts.push(runLo == bVal - 1 ? `${varName} == ${this.kRef(runLo)}` : `(${varName} >= ${this.kRef(runLo)} && ${varName} <= ${this.kRef(bVal - 1)})`);
              inRun = false;
              if (i32(parts.length) > 8) { tooMany = true; break; }
            }
          }
        }
        if (inRun && !tooMany) {
          parts.push(runLo == 255 ? `${varName} == ${this.kRef(255)}` : `(${varName} >= ${this.kRef(runLo)} && ${varName} <= ${this.kRef(255)})`);
          if (i32(parts.length) > 8) tooMany = true;
        }
        if (!tooMany && i32(parts.length) == 0) {
          expr = "false";
        } else if (!tooMany) {
          expr = "(" + parts.join(" || ") + ")";
        } else {
          expr = `(((${clsPrefix}${cIdx}[${varName} >> ${this.kRef(5)}] >> u32(${varName} & ${this.kRef(31)})) & u32(1)) != u32(0))`;
        }
      }
      return neg ? `(!${expr})` : expr;
    }
    return "false";
  }

  emitAotBody(captureGroups: boolean, clsPrefix: string): string {
    const nSteps: i32 = i32(this.aotSteps.length) >> 1;
    let body: string = "";
    for (let i: i32 = 0; i < nSteps; i = i + 1) {
      const sk: i32 = this.aotSteps[i * 2];
      const arg: i32 = this.aotSteps[i * 2 + 1];
      if (sk == 1) { if (captureGroups) body = body + `    c${arg * 2} = p;\n`; continue; }
      if (sk == 2) { if (captureGroups) body = body + `    c${arg * 2 + 1} = p;\n`; continue; }
      const base: i32 = arg << 2;
      const k: i32 = this.nodes[base];
      if (k == AST_ASSERT) {
        const ak: i32 = this.nodes[base + 1];
        if (ak == ASSERT_BOS) body = body + `    if (p != ${this.kRef(0)}) break;\n`;
        else if (ak == ASSERT_EOS) body = body + "    if (p != len) break;\n";
        else if (ak == ASSERT_BOL) body = body + `    if (p != ${this.kRef(0)}) { const _pb: i32 = etsDefinition("byteAt", text, p - ${this.kRef(1)}); if (_pb != ${this.kRef(10)} && _pb != ${this.kRef(13)}) break; }\n`;
        else if (ak == ASSERT_EOL) body = body + `    if (p != len) { const _nb: i32 = etsDefinition("byteAt", text, p); if (_nb != ${this.kRef(10)} && _nb != ${this.kRef(13)}) break; }\n`;
        else body = body + `    if (!etsDefinition("_checkAssert", ${this.kRef(ak)}, text, p, len)) break;\n`;
      } else if (k == AST_BYTE || k == AST_CLASS || k == AST_ANY) {
        const pred: string = this.emitBytePred(arg, "_b", clsPrefix);
        body = body + "    if (p >= len) break;\n";
        body = body + "    { const _b: i32 = etsDefinition(\"byteAt\", text, p); if (!" + pred + ") break; }\n";
        body = body + `    p = p + ${this.kRef(1)};\n`;
      } else if (k == AST_LIT) {
        const loff: i32 = this.nodes[base + 1];
        const llen: i32 = this.nodes[base + 2];
        const ic: boolean = this.nodes[base + 3] != 0;
        body = body + `    if (p + ${this.kRef(llen)} > len) break;\n`;
        for (let j: i32 = 0; j < llen; j = j + 1) {
          const b: i32 = i32(this.literals.charCodeAt(loff + j));
          const offExpr: string = j == 0 ? "p" : `p + ${this.kRef(j)}`;
          if (ic && asciiLower(b) != asciiUpper(b)) {
            body = body + `    { const _b: i32 = etsDefinition("byteAt", text, ${offExpr}); if (_b != ${this.kRef(asciiLower(b))} && _b != ${this.kRef(asciiUpper(b))}) break; }\n`;
          } else {
            body = body + `    if (etsDefinition("byteAt", text, ${offExpr}) != ${this.kRef(b)}) break;\n`;
          }
        }
        body = body + `    p = p + ${this.kRef(llen)};\n`;
      } else if (k == AST_QUANT) {
        const child: i32 = this.nodes[base + 1];
        const minR: i32 = this.nodes[base + 2];
        const maxR: i32 = (this.nodes[base + 3] >> 1) - 1;
        const pred: string = this.emitBytePred(child, "_b", clsPrefix);
        if (minR == maxR && minR <= 8) {
          body = body + `    if (p + ${this.kRef(minR)} > len) break;\n`;
          for (let r: i32 = 0; r < minR; r = r + 1) {
            const offExpr: string = r == 0 ? "p" : `p + ${this.kRef(r)}`;
            body = body + `    { const _b: i32 = etsDefinition("byteAt", text, ${offExpr}); if (!${pred}) break; }\n`;
          }
          body = body + `    p = p + ${this.kRef(minR)};\n`;
        } else {
          body = body + `    { let _cnt: i32 = ${this.kRef(0)};\n`;
          if (maxR >= 0) body = body + `      while (p < len && _cnt < ${this.kRef(maxR)}) { const _b: i32 = etsDefinition("byteAt", text, p); if (!${pred}) break; p = p + ${this.kRef(1)}; _cnt = _cnt + ${this.kRef(1)}; }\n`;
          else body = body + `      while (p < len) { const _b: i32 = etsDefinition("byteAt", text, p); if (!${pred}) break; p = p + ${this.kRef(1)}; _cnt = _cnt + ${this.kRef(1)}; }\n`;
          if (minR > 0) body = body + `      if (_cnt < ${this.kRef(minR)}) break;\n`;
          body = body + "    }\n";
        }
      }
    }
    return body;
  }
}

// ── Motor de ejecución 100 % en Estatic (Prefiltro + PikeVM + BacktrackVM) ───

function checkAssert(kind: i32, text: constRef<string>, pos: i32, len: i32): boolean {
  if (kind == ASSERT_BOS) return pos == I0;
  if (kind == ASSERT_EOS) return pos == len;
  if (kind == ASSERT_BOL) { if (pos == I0) return true; const p: i32 = byteAt(text, pos - I1); return p == I10 || p == I13; }
  if (kind == ASSERT_EOL) { if (pos == len) return true; const c: i32 = byteAt(text, pos); return c == I10 || c == I13; }
  const lw: boolean = pos > I0 && isWordByte(byteAt(text, pos - I1));
  const rw: boolean = pos < len && isWordByte(byteAt(text, pos));
  return kind == ASSERT_WB ? (lw != rw) : (lw == rw);
}

function classHasByte(classes: constRef<u32[]>, classIdx: i32, b: i32): boolean {
  return ((classes[(classIdx << I3) + (b >> I5)] >> u32(b & I31)) & U32_1) != U32_0;
}

function utf8Step(text: constRef<string>, pos: i32, len: i32): i32 {
  const b: i32 = byteAt(text, pos);
  if (b < 128) return I1;
  if ((b & 224) == 192 && pos + I1 < len) return I2;
  if ((b & 240) == 224 && pos + I2 < len) return I3;
  if ((b & 248) == 240 && pos + I3 < len) return I4;
  return I1;
}

function nextCandidate(
  text: constRef<string>,
  classes: constRef<u32[]>,
  literals: constRef<string>,
  meta: constRef<i32[]>,
  pos: i32,
  len: i32,
): i32 {
  const prefixLen: i32 = meta[5];
  const fastFlags: i32 = meta[7];
  if (prefixLen > I0) {
    const prefixOff: i32 = meta[4];
    if ((fastFlags & I4) == I0) {
      return prefixLen == I1 ? findByte(text, byteAt(literals, prefixOff), pos) : findLiteral(text, literals, prefixOff, prefixLen, pos);
    }
    const b0: i32 = byteAt(literals, prefixOff);
    const lo: i32 = asciiLower(b0);
    const hi: i32 = asciiUpper(b0);
    return lo == hi ? findByte(text, b0, pos) : findByte2(text, lo, hi, pos);
  }
  if ((fastFlags & I16) != I0) {
    const off: i32 = meta[9];
    const hit: i32 = findByte(text, meta[10], pos + off);
    return hit < I0 ? IN1 : (hit - off);
  }
  if ((fastFlags & I1) != I0) return findFirstMask(text, classes, pos);
  return pos <= len ? pos : IN1;
}

// ── Engine 1: PikeVM (Thompson NFA lineal O(n*m), inmune a ReDoS) ────────────

function pikeAddThread(
  code: constRef<i32[]>,
  text: constRef<string>,
  len: i32,
  pos: i32,
  startPc: i32,
  numSlots: i32,
  srcCaps: constRef<i32[]>,
  srcOff: i32,
  workCaps: ref<i32[]>,
  visitedGen: ref<i32[]>,
  gen: i32,
  outPc: ref<i32[]>,
  outCaps: ref<i32[]>,
  epsKind: ref<i32[]>,
  epsA: ref<i32[]>,
  epsB: ref<i32[]>,
): void {
  for (let s: i32 = 0; s < numSlots; s = s + 1) workCaps[s] = srcCaps[srcOff + s];
  epsKind[0] = 0; epsA[0] = startPc; epsB[0] = 0;
  let sp: i32 = 1;

  while (sp > 0) {
    sp = sp - 1;
    if (epsKind[sp] == 1) { workCaps[epsA[sp]] = epsB[sp]; continue; }
    const pc: i32 = epsA[sp];
    if (visitedGen[pc] == gen) continue;
    visitedGen[pc] = gen;
    const idx: i32 = pc * 3;
    const op: i32 = code[idx];
    if (op == OP_JMP) {
      epsKind[sp] = 0; epsA[sp] = code[idx + 1]; epsB[sp] = 0; sp = sp + 1;
    } else if (op == OP_SPLIT) {
      while (sp + 2 >= i32(epsKind.length)) { epsKind.push(0); epsA.push(0); epsB.push(0); }
      epsKind[sp] = 0; epsA[sp] = code[idx + 2]; epsB[sp] = 0; sp = sp + 1;
      epsKind[sp] = 0; epsA[sp] = code[idx + 1]; epsB[sp] = 0; sp = sp + 1;
    } else if (op == OP_SAVE) {
      const slot: i32 = code[idx + 1];
      while (sp + 2 >= i32(epsKind.length)) { epsKind.push(0); epsA.push(0); epsB.push(0); }
      epsKind[sp] = 1; epsA[sp] = slot; epsB[sp] = workCaps[slot]; sp = sp + 1;
      workCaps[slot] = pos;
      epsKind[sp] = 0; epsA[sp] = pc + 1; epsB[sp] = 0; sp = sp + 1;
    } else if (op == OP_CLEAR_CAPS) {
      const g1: i32 = code[idx + 1];
      const g2: i32 = code[idx + 2];
      const need: i32 = (g2 - g1 + 1) * 2 + 2;
      while (sp + need >= i32(epsKind.length)) { epsKind.push(0); epsA.push(0); epsB.push(0); }
      for (let g: i32 = g1; g <= g2; g = g + 1) {
        const s0: i32 = g * 2; const s1: i32 = s0 + 1;
        epsKind[sp] = 1; epsA[sp] = s0; epsB[sp] = workCaps[s0]; sp = sp + 1;
        epsKind[sp] = 1; epsA[sp] = s1; epsB[sp] = workCaps[s1]; sp = sp + 1;
        workCaps[s0] = -1; workCaps[s1] = -1;
      }
      epsKind[sp] = 0; epsA[sp] = pc + 1; epsB[sp] = 0; sp = sp + 1;
    } else if (op == OP_ASSERT) {
      if (checkAssert(code[idx + 1], text, pos, len)) {
        epsKind[sp] = 0; epsA[sp] = pc + 1; epsB[sp] = 0; sp = sp + 1;
      }
    } else {
      outPc.push(pc);
      for (let s: i32 = 0; s < numSlots; s = s + 1) outCaps.push(workCaps[s]);
    }
  }
}

function runPikeVM(
  code: constRef<i32[]>,
  classes: constRef<u32[]>,
  literals: constRef<string>,
  meta: constRef<i32[]>,
  text: constRef<string>,
  from: i32,
  anchored: boolean,
): i32[] {
  const len: i32 = byteLen(text);
  const numIns: i32 = i32(code.length) / 3;
  const numSlots: i32 = (meta[1] + 1) * 2;
  const anchoredStart: boolean = meta[3] != 0;

  let visitedGen: i32[] = [];
  for (let i: i32 = 0; i < numIns; i = i + 1) visitedGen.push(0);
  let gen: i32 = 1;

  let workCaps: i32[] = [];
  let initCaps: i32[] = [];
  let bestCaps: i32[] = [];
  for (let s: i32 = 0; s < numSlots; s = s + 1) { workCaps.push(-1); initCaps.push(-1); bestCaps.push(-1); }
  let bestFound: boolean = false;

  const epsCap: i32 = numIns * 2 + 16;
  let epsKind: i32[] = [];
  let epsA: i32[] = [];
  let epsB: i32[] = [];
  for (let i: i32 = 0; i < epsCap; i = i + 1) { epsKind.push(0); epsA.push(0); epsB.push(0); }

  let currPc: i32[] = [];
  let currCaps: i32[] = [];
  let nextPcList: i32[] = [];
  let nextCapsList: i32[] = [];

  let pos: i32 = from;
  if (!anchored && !anchoredStart) {
    const jump: i32 = nextCandidate(text, classes, literals, meta, pos, len);
    if (jump < 0) return [];
    pos = jump;
  }

  if (!anchoredStart || pos == 0) {
    gen = gen + 1;
    pikeAddThread(
      code, text, len, pos, 0, numSlots, constRef(initCaps), 0,
      ref(workCaps), ref(visitedGen), gen, ref(currPc), ref(currCaps),
      ref(epsKind), ref(epsA), ref(epsB),
    );
  }

  while (pos <= len) {
    if (i32(currPc.length) == 0) {
      if (bestFound || anchored || anchoredStart) break;
      const jump: i32 = nextCandidate(text, classes, literals, meta, pos, len);
      if (jump < 0) break;
      pos = jump;
      gen = gen + 1;
      pikeAddThread(
        code, text, len, pos, 0, numSlots, constRef(initCaps), 0,
        ref(workCaps), ref(visitedGen), gen, ref(currPc), ref(currCaps),
        ref(epsKind), ref(epsA), ref(epsB),
      );
      if (i32(currPc.length) == 0) { pos = pos + 1; continue; }
    }

    const ch: i32 = pos < len ? byteAt(text, pos) : -1;
    nextPcList = [];
    nextCapsList = [];
    gen = gen + 1;

    const nThreads: i32 = i32(currPc.length);
    for (let t: i32 = 0; t < nThreads; t = t + 1) {
      const pc: i32 = currPc[t];
      const cOff: i32 = t * numSlots;
      const idx: i32 = pc * 3;
      const op: i32 = code[idx];

      if (op == OP_MATCH) {
        for (let s: i32 = 0; s < numSlots; s = s + 1) bestCaps[s] = currCaps[cOff + s];
        bestFound = true;
        break;
      }
      if (ch < 0) continue;

      let ok: boolean = false;
      if (op == OP_BYTE) {
        const target: i32 = code[idx + 1];
        ok = code[idx + 2] != 0 ? (asciiLower(ch) == asciiLower(target)) : (ch == target);
      } else if (op == OP_ANY) {
        ok = code[idx + 1] != 0 || (ch != 10 && ch != 13);
      } else if (op == OP_CLASS) {
        const hit: boolean = classHasByte(classes, code[idx + 1], ch);
        ok = code[idx + 2] != 0 ? !hit : hit;
      }
      if (ok) {
        pikeAddThread(
          code, text, len, pos + 1, pc + 1, numSlots, constRef(currCaps), cOff,
          ref(workCaps), ref(visitedGen), gen, ref(nextPcList), ref(nextCapsList),
          ref(epsKind), ref(epsA), ref(epsB),
        );
      }
    }

    if (pos == len) break;
    pos = pos + 1;
    if (!bestFound && !anchored && !anchoredStart) {
      pikeAddThread(
        code, text, len, pos, 0, numSlots, constRef(initCaps), 0,
        ref(workCaps), ref(visitedGen), gen, ref(nextPcList), ref(nextCapsList),
        ref(epsKind), ref(epsA), ref(epsB),
      );
    }
    currPc = nextPcList;
    currCaps = nextCapsList;
  }

  return bestFound ? bestCaps : [];
}

// ── Engine 2: VM de backtracking iterativa en heap (backrefs + lookaround) ───

function btMatchAt(
  code: constRef<i32[]>,
  classes: constRef<u32[]>,
  literals: constRef<string>,
  text: constRef<string>,
  len: i32,
  startPc: i32,
  startPos: i32,
  requireEnd: i32,
  numSlots: i32,
  emptySlots: i32,
  repSlots: i32,
  caps: ref<i32[]>,
  depth: i32,
  budget: ref<i32[]>,
): boolean {
  if (depth > 32) { budget[1] = 1; return false; }
  let emptyPos: i32[] = [];
  for (let i: i32 = 0; i < emptySlots; i = i + 1) emptyPos.push(-1);
  let repCount: i32[] = [];
  for (let i: i32 = 0; i < repSlots; i = i + 1) repCount.push(0);

  let btPc: i32[] = [];
  let btPos: i32[] = [];
  let btMark: i32[] = [];
  let undoKind: i32[] = [];
  let undoIdx: i32[] = [];
  let undoVal: i32[] = [];

  let pc: i32 = startPc;
  let pos: i32 = startPos;

  while (true) {
    if (budget[1] != 0) return false;
    budget[0] = budget[0] - 1;
    if (budget[0] < 0) { budget[1] = 1; return false; }
    const idx: i32 = pc * 3;
    const op: i32 = code[idx];
    let failed: boolean = false;

    if (op == OP_MATCH) {
      if (requireEnd < 0 || pos == requireEnd) return true;
      failed = true;
    } else if (op == OP_BYTE) {
      if (pos >= len) failed = true;
      else {
        const ch: i32 = byteAt(text, pos);
        const target: i32 = code[idx + 1];
        if (code[idx + 2] != 0 ? (asciiLower(ch) == asciiLower(target)) : (ch == target)) { pos = pos + 1; pc = pc + 1; }
        else failed = true;
      }
    } else if (op == OP_LIT) {
      const loff: i32 = code[idx + 1];
      const packed: i32 = code[idx + 2];
      const llen: i32 = packed >> 1;
      if (eqSlice(text, pos, llen, literals, loff, (packed & 1) != 0)) { pos = pos + llen; pc = pc + 1; }
      else failed = true;
    } else if (op == OP_ANY) {
      if (pos >= len) failed = true;
      else {
        const ch: i32 = byteAt(text, pos);
        if (code[idx + 1] == 0 && (ch == 10 || ch == 13)) failed = true;
        else { pos = pos + (code[idx + 2] != 0 ? utf8Step(text, pos, len) : 1); pc = pc + 1; }
      }
    } else if (op == OP_CLASS) {
      if (pos >= len) failed = true;
      else {
        const hit: boolean = classHasByte(classes, code[idx + 1], byteAt(text, pos));
        if (code[idx + 2] != 0 ? !hit : hit) { pos = pos + 1; pc = pc + 1; } else failed = true;
      }
    } else if (op == OP_JMP) {
      pc = code[idx + 1];
    } else if (op == OP_SPLIT) {
      btPc.push(code[idx + 2]); btPos.push(pos); btMark.push(i32(undoKind.length));
      pc = code[idx + 1];
    } else if (op == OP_SAVE) {
      const slot: i32 = code[idx + 1];
      undoKind.push(0); undoIdx.push(slot); undoVal.push(caps[slot]);
      caps[slot] = pos; pc = pc + 1;
    } else if (op == OP_CLEAR_CAPS) {
      const g1: i32 = code[idx + 1]; const g2: i32 = code[idx + 2];
      for (let g: i32 = g1; g <= g2; g = g + 1) {
        const s0: i32 = g * 2; const s1: i32 = s0 + 1;
        undoKind.push(0); undoIdx.push(s0); undoVal.push(caps[s0]);
        undoKind.push(0); undoIdx.push(s1); undoVal.push(caps[s1]);
        caps[s0] = -1; caps[s1] = -1;
      }
      pc = pc + 1;
    } else if (op == OP_ASSERT) {
      if (checkAssert(code[idx + 1], text, pos, len)) pc = pc + 1; else failed = true;
    } else if (op == OP_BACKREF) {
      const g: i32 = code[idx + 1];
      const gs: i32 = caps[g * 2]; const ge: i32 = caps[g * 2 + 1];
      if (gs < 0 || ge < 0) pc = pc + 1;
      else if (eqSubstr(text, pos, gs, ge - gs, code[idx + 2] != 0)) { pos = pos + (ge - gs); pc = pc + 1; }
      else failed = true;
    } else if (op == OP_LOOK) {
      const lookKind: i32 = code[idx + 1];
      const afterPc: i32 = code[idx + 2];
      let subCaps: i32[] = [];
      for (let s: i32 = 0; s < numSlots; s = s + 1) subCaps.push(caps[s]);
      let matched: boolean = false;
      if (lookKind == 0 || lookKind == 1) {
        matched = btMatchAt(code, classes, literals, text, len, pc + 1, pos, -1, numSlots, emptySlots, repSlots, ref(subCaps), depth + 1, budget);
        if (budget[1] != 0) return false;
      } else {
        for (let lbStart: i32 = pos; lbStart >= 0; lbStart = lbStart - 1) {
          for (let s: i32 = 0; s < numSlots; s = s + 1) subCaps[s] = caps[s];
          const hit: boolean = btMatchAt(code, classes, literals, text, len, pc + 1, lbStart, pos, numSlots, emptySlots, repSlots, ref(subCaps), depth + 1, budget);
          if (budget[1] != 0) return false;
          if (hit) {
            matched = true; break;
          }
        }
      }
      const want: boolean = lookKind == 0 || lookKind == 2;
      if (matched == want) {
        if (want) {
          for (let s: i32 = 0; s < numSlots; s = s + 1) {
            if (subCaps[s] != caps[s]) { undoKind.push(0); undoIdx.push(s); undoVal.push(caps[s]); caps[s] = subCaps[s]; }
          }
        }
        pc = afterPc;
      } else failed = true;
    } else if (op == OP_EMPTY_MARK) {
      const slot: i32 = code[idx + 1];
      undoKind.push(1); undoIdx.push(slot); undoVal.push(emptyPos[slot]);
      emptyPos[slot] = pos; pc = pc + 1;
    } else if (op == OP_EMPTY_CHECK) {
      if (emptyPos[code[idx + 1]] == pos) failed = true; else pc = pc + 1;
    } else if (op == OP_REP_INIT) {
      const slot: i32 = code[idx + 1];
      undoKind.push(2); undoIdx.push(slot); undoVal.push(repCount[slot]);
      repCount[slot] = 0; pc = pc + 1;
    } else if (op == OP_REP_LT) {
      pc = repCount[code[idx + 1]] < code[idx + 2] ? (pc + 1) : (pc + 2);
    } else if (op == OP_REP_GE) {
      pc = repCount[code[idx + 1]] >= code[idx + 2] ? (pc + 1) : (pc + 2);
    } else if (op == OP_REP_INC) {
      const slot: i32 = code[idx + 1];
      undoKind.push(2); undoIdx.push(slot); undoVal.push(repCount[slot]);
      repCount[slot] = repCount[slot] + 1; pc = code[idx + 2];
    } else failed = true;

    if (failed) {
      if (i32(btPc.length) == 0) return false;
      pc = btPc[i32(btPc.length) - 1]; btPc.pop();
      pos = btPos[i32(btPos.length) - 1]; btPos.pop();
      const mark: i32 = btMark[i32(btMark.length) - 1]; btMark.pop();
      while (i32(undoKind.length) > mark) {
        const last: i32 = i32(undoKind.length) - 1;
        const uk: i32 = undoKind[last]; const ui: i32 = undoIdx[last]; const uv: i32 = undoVal[last];
        undoKind.pop(); undoIdx.pop(); undoVal.pop();
        if (uk == 0) caps[ui] = uv; else if (uk == 1) emptyPos[ui] = uv; else repCount[ui] = uv;
      }
    }
  }
}

function runBacktrackVM(
  code: constRef<i32[]>,
  classes: constRef<u32[]>,
  literals: constRef<string>,
  meta: constRef<i32[]>,
  text: constRef<string>,
  from: i32,
  anchored: boolean,
): i32[] {
  const len: i32 = byteLen(text);
  const numSlots: i32 = (meta[1] + 1) * 2;
  const anchoredStart: boolean = meta[3] != 0;
  const emptySlots: i32 = meta[6];
  const repSlots: i32 = i32(meta.length) > 8 ? meta[8] : 0;

  let caps: i32[] = allocI32(numSlots, i32(-1));
  let budget: i32[] = [i32(2000000), i32(0)];

  if (anchored || anchoredStart) {
    if (anchoredStart && from != i32(0)) return [];
    const ok: boolean = btMatchAt(code, classes, literals, text, len, i32(0), from, i32(-1), numSlots, emptySlots, repSlots, ref(caps), i32(0), ref(budget));
    return (ok && budget[1] == i32(0)) ? caps : [];
  }

  let pos: i32 = from;
  while (pos <= len) {
    if (budget[1] != i32(0)) return [];
    const cand: i32 = nextCandidate(text, classes, literals, meta, pos, len);
    if (cand < i32(0) || cand > len) return [];
    pos = cand;
    for (let s: i32 = i32(0); s < numSlots; s = s + i32(1)) caps[s] = i32(-1);
    const ok: boolean = btMatchAt(code, classes, literals, text, len, i32(0), pos, i32(-1), numSlots, emptySlots, repSlots, ref(caps), i32(0), ref(budget));
    if (budget[1] != i32(0)) return [];
    if (ok) return caps;
    pos = pos + i32(1);
  }
  return [];
}

// ── Engine 0: Intérprete lineal determinista (0 heap en test, sin NFA) ──────

function runLinearTest(
  code: constRef<i32[]>,
  classes: constRef<u32[]>,
  literals: constRef<string>,
  meta: constRef<i32[]>,
  text: constRef<string>,
  from: i32,
  anchored: boolean,
): boolean {
  const len: i32 = byteLen(text);
  const anchoredStart: boolean = meta[3] != I0;
  if (anchoredStart && from != I0) return false;
  const limit: i32 = (anchored || anchoredStart) ? from : len;
  const nIns: i32 = i32(code.length) >> I2;
  const usePrefilter: boolean = !anchored && !anchoredStart && (meta[5] > I0 || (meta[7] & I17) != I0);

  let start: i32 = from;
  while (start <= limit) {
    if (usePrefilter) {
      const cand: i32 = nextCandidate(text, classes, literals, meta, start, len);
      if (cand < I0 || cand > limit) return false;
      start = cand;
    }
    let p: i32 = start;
    let ok: boolean = true;
    for (let ip: i32 = I0; ip < nIns; ip = ip + I1) {
      const idx: i32 = ip << I2;
      const op: i32 = code[idx];
      if (op == LIN_SAVE) continue;
      if (op == LIN_ASSERT) {
        if (!checkAssert(code[idx + I1], text, p, len)) { ok = false; break; }
      } else if (op == LIN_BYTE) {
        if (p >= len) { ok = false; break; }
        const ch: i32 = byteAt(text, p);
        const tgt: i32 = code[idx + I1];
        if (code[idx + I2] != I0 ? (asciiLower(ch) != asciiLower(tgt)) : (ch != tgt)) { ok = false; break; }
        p = p + I1;
      } else if (op == LIN_LIT) {
        const llen: i32 = code[idx + I2];
        if (!eqSlice(text, p, llen, literals, code[idx + I1], code[idx + I3] != I0)) { ok = false; break; }
        p = p + llen;
      } else if (op == LIN_ANY) {
        if (p >= len) { ok = false; break; }
        const ch: i32 = byteAt(text, p);
        if (code[idx + I1] == I0 && (ch == I10 || ch == I13)) { ok = false; break; }
        p = p + I1;
      } else if (op == LIN_CLASS) {
        if (p >= len) { ok = false; break; }
        const hit: boolean = classHasByte(classes, code[idx + I1], byteAt(text, p));
        if (code[idx + I2] != I0 ? hit : !hit) { ok = false; break; }
        p = p + I1;
      } else if (op == LIN_Q_BYTE) {
        const packed: i32 = code[idx + I1];
        const tgt: i32 = packed >> I1;
        const ic: boolean = (packed & I1) != I0;
        const minR: i32 = code[idx + I2];
        const maxR: i32 = code[idx + I3];
        let cnt: i32 = I0;
        const endP: i32 = (maxR >= I0 && p + maxR < len) ? (p + maxR) : len;
        if (!ic) {
          while (p < endP && byteAt(text, p) == tgt) { p = p + I1; cnt = cnt + I1; }
        } else {
          const lo: i32 = asciiLower(tgt); const hi: i32 = asciiUpper(tgt);
          while (p < endP) { const ch: i32 = byteAt(text, p); if (ch != lo && ch != hi) break; p = p + I1; cnt = cnt + I1; }
        }
        if (cnt < minR) { ok = false; break; }
      } else if (op == LIN_Q_ANY) {
        const dotAll: boolean = code[idx + I1] != I0;
        const minR: i32 = code[idx + I2];
        const maxR: i32 = code[idx + I3];
        let cnt: i32 = I0;
        const endP: i32 = (maxR >= I0 && p + maxR < len) ? (p + maxR) : len;
        if (dotAll) {
          cnt = endP - p; p = endP;
        } else {
          while (p < endP) { const ch: i32 = byteAt(text, p); if (ch == I10 || ch == I13) break; p = p + I1; cnt = cnt + I1; }
        }
        if (cnt < minR) { ok = false; break; }
      } else if (op == LIN_Q_CLASS) {
        const packed: i32 = code[idx + I1];
        const cIdx: i32 = packed >> I1;
        const neg: boolean = (packed & I1) != I0;
        const minR: i32 = code[idx + I2];
        const maxR: i32 = code[idx + I3];
        let cnt: i32 = I0;
        const endP: i32 = (maxR >= I0 && p + maxR < len) ? (p + maxR) : len;
        if (!neg) {
          while (p < endP && classHasByte(classes, cIdx, byteAt(text, p))) { p = p + I1; cnt = cnt + I1; }
        } else {
          while (p < endP && !classHasByte(classes, cIdx, byteAt(text, p))) { p = p + I1; cnt = cnt + I1; }
        }
        if (cnt < minR) { ok = false; break; }
      }
    }
    if (ok) return true;
    start = start + I1;
  }
  return false;
}

function runLinearExec(
  code: constRef<i32[]>,
  classes: constRef<u32[]>,
  literals: constRef<string>,
  meta: constRef<i32[]>,
  text: constRef<string>,
  from: i32,
  anchored: boolean,
): i32[] {
  const len: i32 = byteLen(text);
  const anchoredStart: boolean = meta[3] != I0;
  if (anchoredStart && from != I0) return [];
  const limit: i32 = (anchored || anchoredStart) ? from : len;
  const nIns: i32 = i32(code.length) >> I2;
  const numSlots: i32 = (meta[1] + I1) * I2;
  const usePrefilter: boolean = !anchored && !anchoredStart && (meta[5] > I0 || (meta[7] & I17) != I0);

  let caps: i32[] = allocI32(numSlots, IN1);

  let start: i32 = from;
  while (start <= limit) {
    if (usePrefilter) {
      const cand: i32 = nextCandidate(text, classes, literals, meta, start, len);
      if (cand < I0 || cand > limit) return [];
      start = cand;
    }
    let p: i32 = start;
    let ok: boolean = true;
    for (let ip: i32 = I0; ip < nIns; ip = ip + I1) {
      const idx: i32 = ip << I2;
      const op: i32 = code[idx];
      if (op == LIN_SAVE) {
        caps[code[idx + I1]] = p;
      } else if (op == LIN_ASSERT) {
        if (!checkAssert(code[idx + I1], text, p, len)) { ok = false; break; }
      } else if (op == LIN_BYTE) {
        if (p >= len) { ok = false; break; }
        const ch: i32 = byteAt(text, p);
        const tgt: i32 = code[idx + I1];
        if (code[idx + I2] != I0 ? (asciiLower(ch) != asciiLower(tgt)) : (ch != tgt)) { ok = false; break; }
        p = p + I1;
      } else if (op == LIN_LIT) {
        const llen: i32 = code[idx + I2];
        if (!eqSlice(text, p, llen, literals, code[idx + I1], code[idx + I3] != I0)) { ok = false; break; }
        p = p + llen;
      } else if (op == LIN_ANY) {
        if (p >= len) { ok = false; break; }
        const ch: i32 = byteAt(text, p);
        if (code[idx + I1] == I0 && (ch == I10 || ch == I13)) { ok = false; break; }
        p = p + I1;
      } else if (op == LIN_CLASS) {
        if (p >= len) { ok = false; break; }
        const hit: boolean = classHasByte(classes, code[idx + I1], byteAt(text, p));
        if (code[idx + I2] != I0 ? hit : !hit) { ok = false; break; }
        p = p + I1;
      } else if (op == LIN_Q_BYTE) {
        const packed: i32 = code[idx + I1];
        const tgt: i32 = packed >> I1;
        const ic: boolean = (packed & I1) != I0;
        const minR: i32 = code[idx + I2];
        const maxR: i32 = code[idx + I3];
        let cnt: i32 = I0;
        const endP: i32 = (maxR >= I0 && p + maxR < len) ? (p + maxR) : len;
        if (!ic) {
          while (p < endP && byteAt(text, p) == tgt) { p = p + I1; cnt = cnt + I1; }
        } else {
          const lo: i32 = asciiLower(tgt); const hi: i32 = asciiUpper(tgt);
          while (p < endP) { const ch: i32 = byteAt(text, p); if (ch != lo && ch != hi) break; p = p + I1; cnt = cnt + I1; }
        }
        if (cnt < minR) { ok = false; break; }
      } else if (op == LIN_Q_ANY) {
        const dotAll: boolean = code[idx + I1] != I0;
        const minR: i32 = code[idx + I2];
        const maxR: i32 = code[idx + I3];
        let cnt: i32 = I0;
        const endP: i32 = (maxR >= I0 && p + maxR < len) ? (p + maxR) : len;
        if (dotAll) {
          cnt = endP - p; p = endP;
        } else {
          while (p < endP) { const ch: i32 = byteAt(text, p); if (ch == I10 || ch == I13) break; p = p + I1; cnt = cnt + I1; }
        }
        if (cnt < minR) { ok = false; break; }
      } else if (op == LIN_Q_CLASS) {
        const packed: i32 = code[idx + I1];
        const cIdx: i32 = packed >> I1;
        const neg: boolean = (packed & I1) != I0;
        const minR: i32 = code[idx + I2];
        const maxR: i32 = code[idx + I3];
        let cnt: i32 = I0;
        const endP: i32 = (maxR >= I0 && p + maxR < len) ? (p + maxR) : len;
        if (!neg) {
          while (p < endP && classHasByte(classes, cIdx, byteAt(text, p))) { p = p + I1; cnt = cnt + I1; }
        } else {
          while (p < endP && !classHasByte(classes, cIdx, byteAt(text, p))) { p = p + I1; cnt = cnt + I1; }
        }
        if (cnt < minR) { ok = false; break; }
      }
    }
    if (ok) {
      caps[0] = start;
      caps[1] = p;
      return move(caps);
    }
    start = start + I1;
  }
  return [];
}

// ── Engine 1B: Bitmask Thompson NFA en registros u64 (0 heap, O(n) lineal) ───

function bitNfaEpsilon(
  code: constRef<i32[]>,
  text: constRef<string>,
  len: i32,
  pos: i32,
  seed: u64,
): u64 {
  let reach: u64 = seed;
  let frontier: u64 = seed;
  while (frontier != U64_0) {
    const bit: u64 = frontier & (U64_0 - frontier);
    frontier = frontier ^ bit;
    const pc: i32 = ctz64(bit);
    const idx: i32 = pc * I3;
    const op: i32 = code[idx];
    let add: u64 = U64_0;
    if (op == OP_JMP) {
      add = U64_1 << u64(code[idx + I1]);
    } else if (op == OP_SPLIT) {
      add = (U64_1 << u64(code[idx + I1])) | (U64_1 << u64(code[idx + I2]));
    } else if (op == OP_SAVE || op == OP_CLEAR_CAPS) {
      add = U64_1 << u64(pc + I1);
    } else if (op == OP_ASSERT) {
      if (checkAssert(code[idx + I1], text, pos, len)) add = U64_1 << u64(pc + I1);
    }
    const fresh: u64 = add & ((U64_0 - U64_1) ^ reach);
    reach = reach | fresh;
    frontier = frontier | fresh;
  }
  return reach;
}

function runBitNfaTest(
  code: constRef<i32[]>,
  classes: constRef<u32[]>,
  literals: constRef<string>,
  meta: constRef<i32[]>,
  text: constRef<string>,
  from: i32,
  anchored: boolean,
): boolean {
  const len: i32 = byteLen(text);
  const numIns: i32 = i32(code.length) / I3;
  const anchoredStart: boolean = meta[3] != I0;
  if (anchoredStart && from != I0) return false;
  const matchMask: u64 = U64_1 << u64(numIns - I1);
  const usePrefilter: boolean = !anchored && !anchoredStart && (meta[5] > I0 || (meta[7] & I17) != I0);

  let pos: i32 = from;
  if (usePrefilter) {
    const jump: i32 = nextCandidate(text, classes, literals, meta, pos, len);
    if (jump < I0) return false;
    pos = jump;
  }

  let curr: u64 = bitNfaEpsilon(code, text, len, pos, U64_1);
  if ((curr & matchMask) != U64_0) return true;

  while (pos < len) {
    if (curr == U64_0) {
      if (anchored || anchoredStart) return false;
      if (usePrefilter) {
        const jump: i32 = nextCandidate(text, classes, literals, meta, pos, len);
        if (jump < I0) return false;
        pos = jump;
      }
      curr = bitNfaEpsilon(code, text, len, pos, U64_1);
      if ((curr & matchMask) != U64_0) return true;
      if (curr == U64_0) { pos = pos + I1; continue; }
    }

    const ch: i32 = byteAt(text, pos);
    let next: u64 = U64_0;
    let active: u64 = curr;
    while (active != U64_0) {
      const bit: u64 = active & (U64_0 - active);
      active = active ^ bit;
      const pc: i32 = ctz64(bit);
      const idx: i32 = pc * I3;
      const op: i32 = code[idx];
      let ok: boolean = false;
      if (op == OP_BYTE) {
        const tgt: i32 = code[idx + I1];
        ok = code[idx + I2] != I0 ? (asciiLower(ch) == asciiLower(tgt)) : (ch == tgt);
      } else if (op == OP_ANY) {
        ok = code[idx + I1] != I0 || (ch != I10 && ch != I13);
      } else if (op == OP_CLASS) {
        const hit: boolean = classHasByte(classes, code[idx + I1], ch);
        ok = code[idx + I2] != I0 ? !hit : hit;
      }
      if (ok) next = next | (U64_1 << u64(pc + I1));
    }

    pos = pos + I1;
    const seed: u64 = (!anchored && !anchoredStart) ? (next | U64_1) : next;
    curr = seed == U64_0 ? U64_0 : bitNfaEpsilon(code, text, len, pos, seed);
    if ((curr & matchMask) != U64_0) return true;
  }
  return false;
}

function _testCompiled(
  code: constRef<i32[]>,
  classes: constRef<u32[]>,
  literals: constRef<string>,
  meta: constRef<i32[]>,
  text: constRef<string>,
  from: i32,
  anchored: boolean,
): boolean {
  const len: i32 = byteLen(text);
  if (from < 0 || from > len) return false;
  const fastFlags: i32 = meta[7];
  if ((fastFlags & 8) != 0) return runLinearTest(code, classes, literals, meta, text, from, anchored);
  if ((fastFlags & 2) != 0) {
    const loff: i32 = meta[4];
    const llen: i32 = meta[5];
    const icase: boolean = (fastFlags & 4) != 0;
    if (anchored) return eqSlice(text, from, llen, literals, loff, icase);
    if (!icase) {
      const hit: i32 = llen == 1 ? findByte(text, byteAt(literals, loff), from) : findLiteral(text, literals, loff, llen, from);
      return hit >= 0;
    }
  }
  if (meta[2] == 0 && (i32(code.length) / 3) <= 64) {
    return runBitNfaTest(code, classes, literals, meta, text, from, anchored);
  }
  const off: i32[] = _execCompiled(code, classes, literals, meta, text, from, anchored);
  return i32(off.length) > 0;
}

function _execCompiled(
  code: constRef<i32[]>,
  classes: constRef<u32[]>,
  literals: constRef<string>,
  meta: constRef<i32[]>,
  text: constRef<string>,
  from: i32,
  anchored: boolean,
): i32[] {
  const len: i32 = byteLen(text);
  if (from < 0 || from > len) return [];

  const fastFlags: i32 = meta[7];
  if ((fastFlags & 8) != 0) {
    return runLinearExec(code, classes, literals, meta, text, from, anchored);
  }
  if ((fastFlags & 2) != 0) {
    const loff: i32 = meta[4];
    const llen: i32 = meta[5];
    const icase: boolean = (fastFlags & 4) != 0;
    if (anchored) return eqSlice(text, from, llen, literals, loff, icase) ? [from, from + llen] : [];
    if (!icase) {
      const hit: i32 = llen == 1 ? findByte(text, byteAt(literals, loff), from) : findLiteral(text, literals, loff, llen, from);
      return hit >= 0 ? [hit, hit + llen] : [];
    }
    const b0: i32 = byteAt(literals, loff);
    const lo: i32 = asciiLower(b0); const hi: i32 = asciiUpper(b0);
    let p: i32 = from;
    while (p <= len - llen) {
      const hit: i32 = lo == hi ? findByte(text, b0, p) : findByte2(text, lo, hi, p);
      if (hit < 0 || hit > len - llen) return [];
      if (llen == 1 || eqSlice(text, hit, llen, literals, loff, true)) return [hit, hit + llen];
      p = hit + 1;
    }
    return [];
  }

  return meta[2] != 0
    ? runBacktrackVM(code, classes, literals, meta, text, from, anchored)
    : runPikeVM(code, classes, literals, meta, text, from, anchored);
}

// ── API @comptime y generador AOT @etsgen ────────────────────────────────────

/** Compila un patrón de expresión regular en tiempo de compilación (`@comptime`). */
@comptime
export function compileRegex(pattern: string, flags: string = ""): CompiledRegex {
  let compiler: RegexCompiler = new RegexCompiler(pattern, flags);
  return compiler.compile();
}

function _byteLen(text: constRef<string>): i32 { return byteLen(text); }
function _byteAt(text: constRef<string>, idx: i32): i32 { return byteAt(text, idx); }
function _sliceBytes(text: constRef<string>, from: i32, to: i32): string { return sliceBytes(text, from, to); }
function _checkAssert(kind: i32, text: constRef<string>, pos: i32, len: i32): boolean { return checkAssert(kind, text, pos, len); }
function _findByte(text: constRef<string>, b: i32, from: i32): i32 { return findByte(text, b, from); }
function _findLiteral(text: constRef<string>, lit: constRef<string>, off: i32, len: i32, from: i32): i32 { return findLiteral(text, lit, off, len, from); }
function _findFirstMask(text: constRef<string>, classes: constRef<u32[]>, from: i32): i32 { return findFirstMask(text, classes, from); }

/**
 * Generador AOT en tiempo de compilación (`@etsgen`):
 * valida el patrón al compilar, emite código Estatic especializado (desenrollado
 * estilo CTRE cuando es determinista, NFA bit-paralelo u64 cuando es NFA <= 64 estados,
 * o bytecode precompilado cuando es general) y publica `<Name>Match` (con campos tipados
 * por grupo `(?<x>...)`), `test<Name>`, `exec<Name>`, `forEach<Name>`, `matchAll<Name>` y `replace<Name>`.
 */
@etsgen
export function defineRegex(name: string, pattern: string, flags: string = ""): string {
  let compiler: RegexCompiler = new RegexCompiler(pattern, flags);
  const comp: CompiledRegex = compiler.compile();
  if (comp.error != "") {
    return "etsDefinition(\"compileError\", " + quoteStr("Invalid regular expression in defineRegex(" + name + "): " + comp.error) + ");";
  }

  const gCount: i32 = compiler.groupCount;
  const anchoredStart: boolean = comp.meta[3] != 0;
  const sticky: boolean = (compiler.flags & FLAG_Y) != 0;
  const global: boolean = (compiler.flags & FLAG_G) != 0;
  const prefixOff: i32 = comp.meta[4];
  const prefixLen: i32 = comp.meta[5];
  const fastFlags: i32 = comp.meta[7];
  const anchorOff: i32 = i32(comp.meta.length) > 9 ? comp.meta[9] : -1;
  const anchorByte: i32 = i32(comp.meta.length) > 10 ? comp.meta[10] : -1;
  compiler.aotSteps = [];
  compiler.aotKPrefix = "_rk_" + name + "_";
  compiler.aotConsts = [];
  const isAotLinear: boolean = compiler.flattenAot(compiler.root) && compiler.verifyDisjointAot();

  // Si todos los grupos de captura tienen nombre (o no hay grupos), omitimos el vector `groups`
  // almacenado (0 asignaciones en heap por match con SSO) y exponemos `get groups(): string[]` bajo demanda.
  let allNamed: boolean = true;
  for (let g: i32 = 0; g < gCount; g = g + 1) {
    if (g >= i32(compiler.groupNames.length) || compiler.groupNames[g] == "") { allNamed = false; break; }
  }

  const execRefFn: string = "_execRef_" + name;
  const testRefFn: string = "_testRef_" + name;
  const k0: string = compiler.kRef(0);
  const k1: string = compiler.kRef(1);
  const kn1: string = compiler.kRef(-1);

  const matchClass: string = name + "Match";
  let clsDecl: string = "@etsPublish class " + matchClass + " {\n";
  clsDecl = clsDecl + "  matched: boolean;\n  full: string;\n  index: i32;\n  end: i32;\n";
  if (!allNamed) clsDecl = clsDecl + "  groups: string[];\n";
  for (let g: i32 = 0; g < i32(compiler.groupNames.length); g = g + 1) {
    if (compiler.groupNames[g] != "") clsDecl = clsDecl + "  " + compiler.groupNames[g] + ": string;\n";
  }
  clsDecl = clsDecl + "  constructor(matched: boolean, full: string, index: i32, end: i32";
  if (!allNamed) clsDecl = clsDecl + ", groups: string[]";
  for (let g: i32 = 0; g < i32(compiler.groupNames.length); g = g + 1) {
    if (compiler.groupNames[g] != "") clsDecl = clsDecl + ", " + compiler.groupNames[g] + ": string";
  }
  clsDecl = clsDecl + ") {\n    this.matched = matched; this.full = full; this.index = index; this.end = end;\n";
  if (!allNamed) clsDecl = clsDecl + "    this.groups = groups;\n";
  for (let g: i32 = 0; g < i32(compiler.groupNames.length); g = g + 1) {
    const gn: string = compiler.groupNames[g];
    if (gn != "") clsDecl = clsDecl + "    this." + gn + " = " + gn + ";\n";
  }
  clsDecl = clsDecl + "  }\n";
  if (allNamed) {
    let items: string = "this.full";
    for (let g: i32 = 0; g < gCount; g = g + 1) items = items + ", this." + compiler.groupNames[g];
    clsDecl = clsDecl + `  get groups(): string[] { if (!this.matched) return []; return [${items}]; }\n`;
  }
  clsDecl = clsDecl + "}\n";

  let out: string = "";

  let emptyArgs: string = allNamed ? `false, "", ${kn1}, ${kn1}` : `false, "", ${kn1}, ${kn1}, []`;
  for (let g: i32 = 0; g < i32(compiler.groupNames.length); g = g + 1) {
    if (compiler.groupNames[g] != "") emptyArgs = emptyArgs + ", \"\"";
  }

  if (isAotLinear) {
    const clsPrefix: string = "_re_c_" + name + "_";
    const numClasses: i32 = i32(comp.classes.length) >> 3;
    const testBody: string = compiler.emitAotBody(false, clsPrefix);
    const execBody: string = compiler.emitAotBody(true, clsPrefix);
    for (let c: i32 = 1; c < numClasses; c = c + 1) {
      if (testBody.includes(`${clsPrefix}${c}`)) {
        let words: u32[] = [];
        for (let w: i32 = 0; w < 8; w = w + 1) words.push(comp.classes[(c << 3) + w]);
        out = out + `const ${clsPrefix}${c}: u32[] = ${u32ArrayLiteral(words)};\n`;
      }
    }

    let prefilter: string = "";
    let prefilterKind: i32 = 0;
    if (!anchoredStart && !sticky) {
      if (prefixLen > 0 && (fastFlags & 4) == 0) {
        prefilterKind = 1;
        if (prefixLen == 1) {
          prefilter = `    const _cand: i32 = etsDefinition("findByte", text, ${compiler.kRef(i32(comp.literals.charCodeAt(prefixOff)))}, start);\n    if (_cand < ${k0}) return `;
        } else {
          const litVar: string = "_re_lit_" + name;
          const lit: string = comp.literals.slice(prefixOff, prefixOff + prefixLen);
          out = out + `const ${litVar}: string = ${quoteStr(lit)};\n`;
          prefilter = `    const _cand: i32 = etsDefinition("findLiteral", text, constRef(${litVar}), ${k0}, ${compiler.kRef(prefixLen)}, start);\n    if (_cand < ${k0}) return `;
        }
      } else if ((fastFlags & 16) != 0 && anchorOff >= 0 && anchorByte >= 0) {
        prefilterKind = 2;
        prefilter = `    const _hit: i32 = etsDefinition("findByte", text, ${compiler.kRef(anchorByte)}, start + ${compiler.kRef(anchorOff)});\n    if (_hit < ${k0}) return `;
      } else if ((fastFlags & 1) != 0) {
        prefilterKind = 1;
        const fmVar: string = "_re_fm_" + name;
        let first8: u32[] = [];
        for (let w: i32 = 0; w < 8; w = w + 1) first8.push(comp.classes[w]);
        out = out + `const ${fmVar}: u32[] = ${u32ArrayLiteral(first8)};\n`;
        prefilter = `    const _cand: i32 = etsDefinition("findFirstMask", text, constRef(${fmVar}), start);\n    if (_cand < ${k0}) return `;
      }
    }
    const setStart: string = prefilterKind == 2 ? `    start = _hit - ${compiler.kRef(anchorOff)};\n` : (prefilterKind == 1 ? "    start = _cand;\n" : "");

    out = out + `function ${testRefFn}(text: constRef<string>): boolean {\n`;
    out = out + `  const len: i32 = etsDefinition("byteLen", text);\n  let start: i32 = ${k0};\n`;
    out = out + ((anchoredStart || sticky) ? `  const limit: i32 = ${k0};\n` : "  const limit: i32 = len;\n");
    out = out + "  while (start <= limit) {\n";
    if (prefilter != "") out = out + prefilter + "false;\n" + setStart;
    out = out + "    let p: i32 = start;\n    let _ok: boolean = false;\n    while (true) {\n" + testBody + "      _ok = true;\n      break;\n    }\n";
    out = out + `    if (_ok) return true;\n    start = start + ${k1};\n  }\n  return false;\n}\n`;

    out = out + `function ${execRefFn}(text: constRef<string>, from: i32): ${matchClass} {\n`;
    out = out + `  const len: i32 = etsDefinition("byteLen", text);\n  let start: i32 = from;\n`;
    out = out + `  if (start < ${k0} || start > len) return new ${matchClass}(${emptyArgs});\n`;
    if (anchoredStart) out = out + `  if (start != ${k0}) return new ${matchClass}(${emptyArgs});\n  const limit: i32 = ${k0};\n`;
    else if (sticky) out = out + "  const limit: i32 = start;\n";
    else out = out + "  const limit: i32 = len;\n";
    out = out + "  while (start <= limit) {\n";
    if (prefilter != "") out = out + prefilter + `new ${matchClass}(${emptyArgs});\n` + setStart;
    out = out + "    let p: i32 = start;\n";
    for (let g: i32 = 1; g <= gCount; g = g + 1) out = out + `    let c${g * 2}: i32 = ${kn1}; let c${g * 2 + 1}: i32 = ${kn1};\n`;
    out = out + "    let _ok: boolean = false;\n    while (true) {\n" + execBody + "      _ok = true;\n      break;\n    }\n";
    out = out + "    if (_ok) {\n      let full: string = etsDefinition(\"sliceBytes\", text, start, p);\n";
    let grpItems: string = "full";
    for (let g: i32 = 1; g <= gCount; g = g + 1) {
      out = out + `      let g${g}: string = etsDefinition("sliceBytes", text, c${g * 2}, c${g * 2 + 1});\n`;
      grpItems = grpItems + `, g${g}`;
    }
    if (allNamed) {
      let ctorArgs: string = "true, move(full), start, p";
      for (let g: i32 = 1; g <= gCount; g = g + 1) ctorArgs = ctorArgs + `, move(g${g})`;
      out = out + `      return new ${matchClass}(${ctorArgs});\n    }\n    start = start + ${k1};\n  }\n`;
    } else {
      out = out + `      let groups: string[] = [${grpItems}];\n`;
      let ctorArgs: string = "true, move(full), start, p, move(groups)";
      for (let g: i32 = 0; g < i32(compiler.groupNames.length); g = g + 1) {
        if (compiler.groupNames[g] != "") ctorArgs = ctorArgs + `, move(g${g + 1})`;
      }
      out = out + `      return new ${matchClass}(${ctorArgs});\n    }\n    start = start + ${k1};\n  }\n`;
    }
    out = out + `  return new ${matchClass}(${emptyArgs});\n}\n`;
  } else {
    const codeVar: string = "_re_code_" + name;
    const clsVar: string = "_re_cls_" + name;
    const litVar: string = "_re_lit_" + name;
    const metaVar: string = "_re_meta_" + name;
    out = out + `const ${codeVar}: i32[] = ${i32ArrayLiteral(comp.code)};\n`;
    out = out + `const ${clsVar}: u32[] = ${u32ArrayLiteral(comp.classes)};\n`;
    out = out + `const ${litVar}: string = ${quoteStr(comp.literals)};\n`;
    out = out + `const ${metaVar}: i32[] = ${i32ArrayLiteral(comp.meta)};\n`;

    // Camino AOT Bit-Parallel NFA en u64 (0 heap, 0 lectura de bytecode, 0 casts double) para patrones NFA <= 64 estados!
    const numIns: i32 = i32(comp.code.length) / 3;
    let canBitAot: boolean = comp.meta[2] == 0 && (fastFlags & 8) == 0 && (fastFlags & 2) == 0 && numIns <= 64 && !sticky;
    if (canBitAot) {
      for (let pc: i32 = 0; pc < numIns; pc = pc + 1) {
        const op: i32 = comp.code[pc * 3];
        if (op == OP_ASSERT) {
          const ak: i32 = comp.code[pc * 3 + 1];
          if (ak != ASSERT_BOS && ak != ASSERT_EOS) { canBitAot = false; break; }
        }
      }
    }
    if (canBitAot) {
      let epsClosed: u64[] = [];
      for (let startPc: i32 = 0; startPc < numIns; startPc = startPc + 1) {
        let reach: u64 = u64(1) << u64(startPc);
        let changed: boolean = true;
        while (changed) {
          changed = false;
          for (let pc: i32 = 0; pc < numIns; pc = pc + 1) {
            if (((reach >> u64(pc)) & u64(1)) == u64(0)) continue;
            const op: i32 = comp.code[pc * 3];
            let add: u64 = u64(0);
            if (op == OP_JMP) add = u64(1) << u64(comp.code[pc * 3 + 1]);
            else if (op == OP_SPLIT) add = (u64(1) << u64(comp.code[pc * 3 + 1])) | (u64(1) << u64(comp.code[pc * 3 + 2]));
            else if (op == OP_SAVE || op == OP_CLEAR_CAPS) add = u64(1) << u64(pc + 1);
            const fresh: u64 = add & (u64(18446744073709551615) ^ reach);
            if (fresh != u64(0)) { reach = reach | fresh; changed = true; }
          }
        }
        epsClosed.push(reach);
      }
      let initAt0: u64 = epsClosed[0];
      let ch0: boolean = true;
      while (ch0) {
        ch0 = false;
        for (let pc: i32 = 0; pc < numIns; pc = pc + 1) {
          if (((initAt0 >> u64(pc)) & u64(1)) != u64(0) && comp.code[pc * 3] == OP_ASSERT && comp.code[pc * 3 + 1] == ASSERT_BOS) {
            const fresh: u64 = epsClosed[pc + 1] & (u64(18446744073709551615) ^ initAt0);
            if (fresh != u64(0)) { initAt0 = initAt0 | fresh; ch0 = true; }
          }
        }
      }
      const matchBit: u64 = u64(1) << u64(numIns - 1);
      let eosChecks: string = "";
      for (let pc: i32 = 0; pc < numIns; pc = pc + 1) {
        if (comp.code[pc * 3] == OP_ASSERT && comp.code[pc * 3 + 1] == ASSERT_EOS) {
          eosChecks = eosChecks + `  if ((curr & u64(${u64(1) << u64(pc)})) != u64(0)) curr = curr | u64(${epsClosed[pc + 1]});\n`;
        }
      }
      let transCode: string = "";
      for (let pc: i32 = 0; pc < numIns; pc = pc + 1) {
        const op: i32 = comp.code[pc * 3];
        if (op != OP_BYTE && op != OP_ANY && op != OP_CLASS) continue;
        const bit: u64 = u64(1) << u64(pc);
        const nxt: u64 = epsClosed[pc + 1];
        let pred: string = "";
        if (op == OP_BYTE) {
          const b: i32 = comp.code[pc * 3 + 1];
          const ic: boolean = comp.code[pc * 3 + 2] != 0;
          if (ic && asciiLower(b) != asciiUpper(b)) pred = `(_b == ${compiler.kRef(asciiLower(b))} || _b == ${compiler.kRef(asciiUpper(b))})`;
          else pred = `(_b == ${compiler.kRef(b)})`;
        } else if (op == OP_ANY) {
          pred = comp.code[pc * 3 + 1] != 0 ? `(_b >= ${k0})` : `(_b != ${compiler.kRef(10)} && _b != ${compiler.kRef(13)})`;
        } else {
          const tmpNode: i32 = compiler.addNode(AST_CLASS, comp.code[pc * 3 + 1], comp.code[pc * 3 + 2], 0);
          pred = compiler.emitBytePred(tmpNode, "_b", "_re_bc_" + name + "_");
        }
        transCode = transCode + `    if ((curr & u64(${bit})) != u64(0) && ${pred}) next = next | u64(${nxt});\n`;
      }
      const numCls: i32 = i32(comp.classes.length) >> 3;
      for (let c: i32 = 1; c < numCls; c = c + 1) {
        if (transCode.includes(`_re_bc_${name}_${c}`)) {
          let words: u32[] = [];
          for (let w: i32 = 0; w < 8; w = w + 1) words.push(comp.classes[(c << 3) + w]);
          out = out + `const _re_bc_${name}_${c}: u32[] = ${u32ArrayLiteral(words)};\n`;
        }
      }
      out = out + `function ${testRefFn}(text: constRef<string>): boolean {\n`;
      out = out + "  const len: i32 = etsDefinition(\"byteLen\", text);\n";
      out = out + `  let curr: u64 = u64(${initAt0});\n`;
      if (eosChecks != "") out = out + `  if (len == ${k0}) {\n  ${eosChecks}  return (curr & u64(${matchBit})) != u64(0);\n  }\n`;
      out = out + `  if ((curr & u64(${matchBit})) != u64(0)) return true;\n`;
      out = out + `  for (let pos: i32 = ${k0}; pos < len; pos = pos + ${k1}) {\n`;
      if (anchoredStart) out = out + "    if (curr == u64(0)) return false;\n";
      out = out + "    const _b: i32 = etsDefinition(\"byteAt\", text, pos);\n";
      out = out + `    let next: u64 = ${anchoredStart ? "u64(0)" : `u64(${epsClosed[0]})`};\n`;
      out = out + transCode;
      out = out + `    if ((next & u64(${matchBit})) != u64(0)) return true;\n`;
      out = out + "    curr = next;\n  }\n";
      out = out + eosChecks;
      out = out + `  return (curr & u64(${matchBit})) != u64(0);\n}\n`;
    } else {
      out = out + `function ${testRefFn}(text: constRef<string>): boolean {\n`;
      out = out + `  return etsDefinition("_testCompiled", constRef(${codeVar}), constRef(${clsVar}), constRef(${litVar}), constRef(${metaVar}), text, ${k0}, ${sticky ? "true" : "false"});\n}\n`;
    }

    out = out + `function ${execRefFn}(text: constRef<string>, from: i32): ${matchClass} {\n`;
    out = out + `  const off: i32[] = etsDefinition("_execCompiled", constRef(${codeVar}), constRef(${clsVar}), constRef(${litVar}), constRef(${metaVar}), text, from, ${sticky ? "true" : "false"});\n`;
    out = out + `  if (i32(off.length) == ${k0}) return new ${matchClass}(${emptyArgs});\n`;
    out = out + "  let full: string = etsDefinition(\"sliceBytes\", text, off[0], off[1]);\n";
    let grpItems: string = "full";
    for (let g: i32 = 1; g <= gCount; g = g + 1) {
      out = out + `  let g${g}: string = etsDefinition("sliceBytes", text, off[${g * 2}], off[${g * 2 + 1}]);\n`;
      grpItems = grpItems + `, g${g}`;
    }
    if (allNamed) {
      let ctorArgs: string = "true, move(full), off[0], off[1]";
      for (let g: i32 = 1; g <= gCount; g = g + 1) ctorArgs = ctorArgs + `, move(g${g})`;
      out = out + `  return new ${matchClass}(${ctorArgs});\n}\n`;
    } else {
      out = out + `  let groups: string[] = [${grpItems}];\n`;
      let ctorArgs: string = "true, move(full), off[0], off[1], move(groups)";
      for (let g: i32 = 0; g < i32(compiler.groupNames.length); g = g + 1) {
        if (compiler.groupNames[g] != "") ctorArgs = ctorArgs + `, move(g${g + 1})`;
      }
      out = out + `  return new ${matchClass}(${ctorArgs});\n}\n`;
    }
  }

  out = out + `@etsPublish function test${name}(text: string): boolean { return ${testRefFn}(constRef(text)); }\n`;
  out = out + `@etsPublish function exec${name}(text: string, from: number = 0): ${matchClass} { return ${execRefFn}(constRef(text), i32(from)); }\n`;
  out = out + `@etsPublish function exec${name}Ref(text: constRef<string>, from: i32): ${matchClass} { return ${execRefFn}(text, from); }\n`;

  out = out + `@etsPublish function forEach${name}(text: string, cb: (m: ${matchClass}) => void): void {\n`;
  out = out + `  const len: i32 = etsDefinition("byteLen", constRef(text));\n  let pos: i32 = ${k0};\n`;
  out = out + `  while (pos <= len) {\n    let m: ${matchClass} = ${execRefFn}(constRef(text), pos);\n    if (!m.matched) break;\n`;
  out = out + `    const nxt: i32 = m.end == m.index ? (m.end + ${k1}) : m.end;\n    cb(move(m));\n    pos = nxt;\n  }\n}\n`;

  out = out + `@etsPublish function matchAll${name}(text: string): ${matchClass}[] {\n`;
  out = out + `  let results: ${matchClass}[] = [];\n  const len: i32 = etsDefinition("byteLen", constRef(text));\n  let pos: i32 = ${k0};\n`;
  out = out + `  while (pos <= len) {\n    let m: ${matchClass} = ${execRefFn}(constRef(text), pos);\n    if (!m.matched) break;\n`;
  out = out + `    const nxt: i32 = m.end == m.index ? (m.end + ${k1}) : m.end;\n    results.push(move(m));\n    pos = nxt;\n  }\n  return move(results);\n}\n`;

  out = out + `@etsPublish function replace${name}(text: string, replacement: string): string {\n`;
  out = out + `  let out: string = "";\n  let last: i32 = ${k0};\n  let pos: i32 = ${k0};\n  const len: i32 = etsDefinition("byteLen", constRef(text));\n`;
  out = out + `  while (pos <= len) {\n    const m: ${matchClass} = ${execRefFn}(constRef(text), pos);\n    if (!m.matched) break;\n`;
  out = out + `    out = out + etsDefinition("sliceBytes", constRef(text), last, m.index) + etsDefinition("_expandReplacement", text, m.index, m.end, m.groups, ${quoteStr(compiler.groupNames.join("\x1f"))}, replacement);\n`;
  out = out + `    last = m.end;\n` + (global ? `    pos = m.end == m.index ? (m.end + ${k1}) : m.end;\n` : "    break;\n");
  out = out + "  }\n  return out + etsDefinition(\"sliceBytes\", constRef(text), last, len);\n}\n";

  // Emitir todas las constantes i32 elevadas al inicio (inicializadas una sola vez en _init, 0 casts en bucles).
  let constDecls: string = "";
  for (let i: i32 = 0; i < i32(compiler.aotConsts.length); i = i + 1) {
    const v: i32 = compiler.aotConsts[i];
    const tag: string = v < 0 ? ("n" + (0 - v)) : ("" + v);
    constDecls = constDecls + `const ${compiler.aotKPrefix}${tag}: i32 = ${v};\n`;
  }
  return clsDecl + constDecls + out;
}

function _expandReplacement(
  text: string,
  start: i32,
  end: i32,
  groups: string[],
  joinedNames: string,
  replacement: string,
): string {
  const names: string[] = joinedNames == "" ? [] : joinedNames.split("\x1f");
  let hasNamed: boolean = false;
  for (let i: i32 = 0; i < i32(names.length); i = i + 1) if (names[i] != "") { hasNamed = true; break; }
  let out: string = "";
  const rlen: i32 = i32(replacement.length);
  const numGroups: i32 = i32(groups.length);
  for (let at: i32 = 0; at < rlen; at = at + 1) {
    const ch: i32 = i32(replacement.charCodeAt(at));
    if (ch == 36 && at + 1 < rlen) {
      const nx: i32 = i32(replacement.charCodeAt(at + 1));
      if (nx == 36) { out = out + "$"; at = at + 1; continue; }
      if (nx == 38) { out = out + groups[0]; at = at + 1; continue; }
      if (nx == 96) { out = out + text.slice(0, start); at = at + 1; continue; }
      if (nx == 39) { out = out + text.slice(end, text.length); at = at + 1; continue; }
      if (nx == 60 && hasNamed) {
        const close: i32 = i32(replacement.indexOf(">", at + 2));
        if (close >= 0) {
          const gname: string = replacement.slice(at + 2, close);
          for (let gi: i32 = 0; gi < i32(names.length); gi = gi + 1) {
            if (names[gi] == gname && gi + 1 < numGroups) { out = out + groups[gi + 1]; break; }
          }
          at = close;
          continue;
        }
      }
      if (nx >= 48 && nx <= 57) {
        let grp: i32 = nx - 48;
        let sz: i32 = 1;
        if (at + 2 < rlen) {
          const d2: i32 = i32(replacement.charCodeAt(at + 2));
          if (d2 >= 48 && d2 <= 57) {
            const two: i32 = grp * 10 + (d2 - 48);
            if (two >= 1 && two < numGroups) { grp = two; sz = 2; }
          }
        }
        if (grp >= 1 && grp < numGroups) { out = out + groups[grp]; at = at + sz; continue; }
      }
    }
    out = out + replacement.charAt(at);
  }
  return out;
}

registerEngine(_execCompiled);

// ── Clase RegExp estándar (drop-in compatible + grupos con nombre + índices) ─

export default class RegExp {
  source: string;
  flags: string;
  lastIndex: number;
  global: boolean;
  ignoreCase: boolean;
  multiline: boolean;
  dotAll: boolean;
  sticky: boolean;
  unicode: boolean;
  hasIndices: boolean;
  lastMatchIndex: number;
  code: i32[];
  classes: u32[];
  literals: string;
  groupNames: string[];
  meta: i32[];
  lastOffsets: i32[];
  lastGroups: string[];

  constructor(pattern: string, flags?: string) {
    const rawFlags: string = flags ?? "";
    let compiler: RegexCompiler = new RegexCompiler(pattern, rawFlags);
    const comp: CompiledRegex = compiler.compile();
    if (comp.error != "") {
      nativeSyntaxError("Invalid regular expression: /" + pattern + "/" + rawFlags + ": " + comp.error);
    }
    this.source = comp.source;
    this.flags = comp.flags;
    this.lastIndex = 0;
    this.global = this.flags.includes("g");
    this.ignoreCase = this.flags.includes("i");
    this.multiline = this.flags.includes("m");
    this.dotAll = this.flags.includes("s");
    this.sticky = this.flags.includes("y");
    this.unicode = this.flags.includes("u");
    this.hasIndices = this.flags.includes("d");
    this.lastMatchIndex = -1;
    this.code = comp.code;
    this.classes = comp.classes;
    this.literals = comp.literals;
    this.groupNames = comp.groupNames;
    this.meta = comp.meta;
    this.lastOffsets = [];
    this.lastGroups = [];
  }

  /** Construye un `RegExp` a partir de un `CompiledRegex` generado en `@comptime` (0 coste de compilación). */
  static fromCompiled(comp: CompiledRegex): RegExp {
    if (comp.error != "") {
      nativeSyntaxError("Invalid regular expression: /" + comp.source + "/" + comp.flags + ": " + comp.error);
    }
    let re: RegExp = new RegExp("", "");
    re.source = comp.source;
    re.flags = comp.flags;
    re.lastIndex = 0;
    re.global = re.flags.includes("g");
    re.ignoreCase = re.flags.includes("i");
    re.multiline = re.flags.includes("m");
    re.dotAll = re.flags.includes("s");
    re.sticky = re.flags.includes("y");
    re.unicode = re.flags.includes("u");
    re.hasIndices = re.flags.includes("d");
    re.lastMatchIndex = -1;
    re.code = comp.code;
    re.classes = comp.classes;
    re.literals = comp.literals;
    re.groupNames = comp.groupNames;
    re.meta = comp.meta;
    re.lastOffsets = [];
    re.lastGroups = [];
    return re;
  }

  exec(text: string): string[] | undefined {
    const from: i32 = i32(this.global || this.sticky ? this.lastIndex : 0);
    let offsets: i32[] = _execCompiled(
      constRef(this.code),
      constRef(this.classes),
      constRef(this.literals),
      constRef(this.meta),
      constRef(text),
      from,
      this.sticky,
    );
    if (i32(offsets.length) == 0) {
      if (this.global || this.sticky) this.lastIndex = 0;
      this.lastMatchIndex = -1;
      this.lastOffsets = [];
      this.lastGroups = [];
      return nativeMissing();
    }
    let groups: string[] = [];
    for (let at: i32 = i32(0); at < i32(offsets.length); at = at + i32(2)) {
      groups.push(sliceBytes(constRef(text), offsets[at], offsets[at + i32(1)]));
    }
    this.lastMatchIndex = offsets[0];
    if (this.global || this.sticky) {
      this.lastIndex = offsets[1] == offsets[0] ? (offsets[1] + i32(1)) : offsets[1];
    }
    this.lastOffsets = move(offsets);
    if (i32(this.groupNames.length) > i32(0)) {
      this.lastGroups = groups;
      return move(groups);
    }
    this.lastGroups = [];
    return move(groups);
  }

  test(text: string): boolean {
    if (!this.global && !this.sticky) {
      return _testCompiled(
        constRef(this.code),
        constRef(this.classes),
        constRef(this.literals),
        constRef(this.meta),
        constRef(text),
        0,
        false,
      );
    }
    return this.exec(text) !== undefined;
  }

  /** Devuelve el índice (1-based) de un grupo de captura con nombre `(?<name>...)`, o -1. */
  groupIndex(name: string): number {
    for (let i: i32 = 0; i < i32(this.groupNames.length); i = i + 1) {
      if (this.groupNames[i] == name) return i + 1;
    }
    return -1;
  }

  /** Devuelve el texto capturado del grupo con nombre `(?<name>...)` en el último `exec()`. */
  group(name: string): string {
    const idx: i32 = i32(this.groupIndex(name));
    if (idx <= 0 || idx >= i32(this.lastGroups.length)) return "";
    return this.lastGroups[idx];
  }

  /** Pares `[inicio, fin]` del último match y cada grupo (equivalente al flag `d` / `indices`). */
  lastIndices(): number[] {
    let out: number[] = [];
    for (let i: i32 = 0; i < i32(this.lastOffsets.length); i = i + 1) out.push(this.lastOffsets[i]);
    return out;
  }

  toString(): string { return "/" + this.source + "/" + this.flags; }
}

/** Envuelve un `CompiledRegex` producido en `@comptime` en un `RegExp` sin recompilarlo. */
export function staticRegex(comp: CompiledRegex): RegExp {
  return RegExp.fromCompiled(comp);
}
