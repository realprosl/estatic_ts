// Codificador binario WebAssembly 1.0 puro en Estatic TS (sin dependencias externas).

export const VAL_I32: number = 0x7f;
export const VAL_I64: number = 0x7e;
export const VAL_F32: number = 0x7d;
export const VAL_F64: number = 0x7c;
export const BLOCK_VOID: number = 0x40;

export const SEC_TYPE: number = 1;
export const SEC_IMPORT: number = 2;
export const SEC_FUNCTION: number = 3;
export const SEC_TABLE: number = 4;
export const SEC_MEMORY: number = 5;
export const SEC_GLOBAL: number = 6;
export const SEC_EXPORT: number = 7;
export const SEC_ELEMENT: number = 9;
export const SEC_CODE: number = 10;
export const SEC_DATA: number = 11;

export const EXPORT_FUNC: number = 0x00;
export const EXPORT_TABLE: number = 0x01;
export const EXPORT_MEMORY: number = 0x02;
export const EXPORT_GLOBAL: number = 0x03;

// Control
export const OP_UNREACHABLE: number = 0x00;
export const OP_NOP: number = 0x01;
export const OP_BLOCK: number = 0x02;
export const OP_LOOP: number = 0x03;
export const OP_IF: number = 0x04;
export const OP_ELSE: number = 0x05;
export const OP_END: number = 0x0b;
export const OP_BR: number = 0x0c;
export const OP_BR_IF: number = 0x0d;
export const OP_BR_TABLE: number = 0x0e;
export const OP_RETURN: number = 0x0f;
export const OP_CALL: number = 0x10;
export const OP_CALL_INDIRECT: number = 0x11;

// Paramétricos y variables
export const OP_DROP: number = 0x1a;
export const OP_SELECT: number = 0x1b;
export const OP_LOCAL_GET: number = 0x20;
export const OP_LOCAL_SET: number = 0x21;
export const OP_LOCAL_TEE: number = 0x22;
export const OP_GLOBAL_GET: number = 0x23;
export const OP_GLOBAL_SET: number = 0x24;

// Memoria
export const OP_I32_LOAD: number = 0x28;
export const OP_I64_LOAD: number = 0x29;
export const OP_F32_LOAD: number = 0x2a;
export const OP_F64_LOAD: number = 0x2b;
export const OP_I32_LOAD8_S: number = 0x2c;
export const OP_I32_LOAD8_U: number = 0x2d;
export const OP_I32_LOAD16_S: number = 0x2e;
export const OP_I32_LOAD16_U: number = 0x2f;
export const OP_I32_STORE: number = 0x36;
export const OP_I64_STORE: number = 0x37;
export const OP_F32_STORE: number = 0x38;
export const OP_F64_STORE: number = 0x39;
export const OP_I32_STORE8: number = 0x3a;
export const OP_I32_STORE16: number = 0x3b;
export const OP_MEMORY_SIZE: number = 0x3f;
export const OP_MEMORY_GROW: number = 0x40;

// Constantes
export const OP_I32_CONST: number = 0x41;
export const OP_I64_CONST: number = 0x42;
export const OP_F32_CONST: number = 0x43;
export const OP_F64_CONST: number = 0x44;

// Comparaciones i32
export const OP_I32_EQZ: number = 0x45;
export const OP_I32_EQ: number = 0x46;
export const OP_I32_NE: number = 0x47;
export const OP_I32_LT_S: number = 0x48;
export const OP_I32_LT_U: number = 0x49;
export const OP_I32_GT_S: number = 0x4a;
export const OP_I32_GT_U: number = 0x4b;
export const OP_I32_LE_S: number = 0x4c;
export const OP_I32_LE_U: number = 0x4d;
export const OP_I32_GE_S: number = 0x4e;
export const OP_I32_GE_U: number = 0x4f;

// Comparaciones i64
export const OP_I64_EQZ: number = 0x50;
export const OP_I64_EQ: number = 0x51;
export const OP_I64_NE: number = 0x52;
export const OP_I64_LT_S: number = 0x53;
export const OP_I64_LT_U: number = 0x54;
export const OP_I64_GT_S: number = 0x55;
export const OP_I64_GT_U: number = 0x56;
export const OP_I64_LE_S: number = 0x57;
export const OP_I64_LE_U: number = 0x58;
export const OP_I64_GE_S: number = 0x59;
export const OP_I64_GE_U: number = 0x5a;

// Comparaciones f32
export const OP_F32_EQ: number = 0x5b;
export const OP_F32_NE: number = 0x5c;
export const OP_F32_LT: number = 0x5d;
export const OP_F32_GT: number = 0x5e;
export const OP_F32_LE: number = 0x5f;
export const OP_F32_GE: number = 0x60;

// Comparaciones f64
export const OP_F64_EQ: number = 0x61;
export const OP_F64_NE: number = 0x62;
export const OP_F64_LT: number = 0x63;
export const OP_F64_GT: number = 0x64;
export const OP_F64_LE: number = 0x65;
export const OP_F64_GE: number = 0x66;

// Aritmética i32
export const OP_I32_ADD: number = 0x6a;
export const OP_I32_SUB: number = 0x6b;
export const OP_I32_MUL: number = 0x6c;
export const OP_I32_DIV_S: number = 0x6d;
export const OP_I32_DIV_U: number = 0x6e;
export const OP_I32_REM_S: number = 0x6f;
export const OP_I32_REM_U: number = 0x70;
export const OP_I32_AND: number = 0x71;
export const OP_I32_OR: number = 0x72;
export const OP_I32_XOR: number = 0x73;
export const OP_I32_SHL: number = 0x74;
export const OP_I32_SHR_S: number = 0x75;
export const OP_I32_SHR_U: number = 0x76;

// Aritmética i64
export const OP_I64_ADD: number = 0x7c;
export const OP_I64_SUB: number = 0x7d;
export const OP_I64_MUL: number = 0x7e;
export const OP_I64_DIV_S: number = 0x7f;
export const OP_I64_DIV_U: number = 0x80;
export const OP_I64_REM_S: number = 0x81;
export const OP_I64_REM_U: number = 0x82;
export const OP_I64_AND: number = 0x83;
export const OP_I64_OR: number = 0x84;
export const OP_I64_XOR: number = 0x85;
export const OP_I64_SHL: number = 0x86;
export const OP_I64_SHR_S: number = 0x87;
export const OP_I64_SHR_U: number = 0x88;

// Aritmética f32
export const OP_F32_ABS: number = 0x8b;
export const OP_F32_NEG: number = 0x8c;
export const OP_F32_CEIL: number = 0x8d;
export const OP_F32_FLOOR: number = 0x8e;
export const OP_F32_TRUNC: number = 0x8f;
export const OP_F32_NEAREST: number = 0x90;
export const OP_F32_SQRT: number = 0x91;
export const OP_F32_ADD: number = 0x92;
export const OP_F32_SUB: number = 0x93;
export const OP_F32_MUL: number = 0x94;
export const OP_F32_DIV: number = 0x95;
export const OP_F32_MIN: number = 0x96;
export const OP_F32_MAX: number = 0x97;

// Aritmética f64
export const OP_F64_ABS: number = 0x99;
export const OP_F64_NEG: number = 0x9a;
export const OP_F64_CEIL: number = 0x9b;
export const OP_F64_FLOOR: number = 0x9c;
export const OP_F64_TRUNC: number = 0x9d;
export const OP_F64_NEAREST: number = 0x9e;
export const OP_F64_SQRT: number = 0x9f;
export const OP_F64_ADD: number = 0xa0;
export const OP_F64_SUB: number = 0xa1;
export const OP_F64_MUL: number = 0xa2;
export const OP_F64_DIV: number = 0xa3;
export const OP_F64_MIN: number = 0xa4;
export const OP_F64_MAX: number = 0xa5;

// Conversiones
export const OP_I32_WRAP_I64: number = 0xa7;
export const OP_I32_TRUNC_F32_S: number = 0xa8;
export const OP_I32_TRUNC_F32_U: number = 0xa9;
export const OP_I32_TRUNC_F64_S: number = 0xaa;
export const OP_I32_TRUNC_F64_U: number = 0xab;
export const OP_I64_EXTEND_I32_S: number = 0xac;
export const OP_I64_EXTEND_I32_U: number = 0xad;
export const OP_I64_TRUNC_F32_S: number = 0xae;
export const OP_I64_TRUNC_F32_U: number = 0xaf;
export const OP_I64_TRUNC_F64_S: number = 0xb0;
export const OP_I64_TRUNC_F64_U: number = 0xb1;
export const OP_F32_CONVERT_I32_S: number = 0xb2;
export const OP_F32_CONVERT_I32_U: number = 0xb3;
export const OP_F32_CONVERT_I64_S: number = 0xb4;
export const OP_F32_CONVERT_I64_U: number = 0xb5;
export const OP_F32_DEMOTE_F64: number = 0xb6;
export const OP_F64_CONVERT_I32_S: number = 0xb7;
export const OP_F64_CONVERT_I32_U: number = 0xb8;
export const OP_F64_CONVERT_I64_S: number = 0xb9;
export const OP_F64_CONVERT_I64_U: number = 0xba;
export const OP_F64_PROMOTE_F32: number = 0xbb;
export const OP_I32_EXTEND8_S: number = 0xc0;
export const OP_I32_EXTEND16_S: number = 0xc1;

export class ByteBuf {
  data: number[];
  constructor() {
    this.data = [];
  }
  u8(b: number): void {
    this.data.push(b & 255);
  }
  append(other: constRef<ByteBuf>): void {
    for (let k: number = 0; k < other.data.length; k = k + 1) this.data.push(other.data[k]);
  }
  appendBytes(bytes: constRef<number[]>): void {
    for (let k: number = 0; k < bytes.length; k = k + 1) this.data.push(bytes[k] & 255);
  }
  // Unsigned LEB128 (hasta 32 bits)
  u32(v: number): void {
    let n: number = Math.floor(v);
    if (n < 0) n = n + 4294967296;
    while (true) {
      const b: number = n % 128;
      n = Math.floor(n / 128);
      if (n != 0) this.data.push(b | 0x80);
      else { this.data.push(b); break; }
    }
  }
  // Signed LEB128 (32 bits)
  i32(v: number): void {
    let n: number = Math.floor(v);
    if (n >= 2147483648) n = n - 4294967296;
    while (true) {
      let b: number = n % 128;
      if (b < 0) b = b + 128;
      n = Math.floor(n / 128);
      const sign: boolean = (b & 0x40) != 0;
      if ((n == 0 && !sign) || (n == -1 && sign)) {
        this.data.push(b);
        break;
      }
      this.data.push(b | 0x80);
    }
  }
  // Signed LEB128 (64 bits exactos desde entero i64)
  i64Val(v: i64): void {
    let n: i64 = v;
    while (true) {
      const b: number = (n & (127 as i64)) as number;
      n = n >> (7 as i64);
      const sign: boolean = (b & 0x40) != 0;
      if ((n == (0 as i64) && !sign) || (n == (-1 as i64) && sign)) {
        this.data.push(b);
        break;
      }
      this.data.push(b | 0x80);
    }
  }
  // Codifica un número IEEE-754 double (64 bits little-endian) en puro ETS
  f64(value: number): void {
    if (value != value) {
      // NaN canónico: 0x7ff8000000000000
      this.u8(0); this.u8(0); this.u8(0); this.u8(0);
      this.u8(0); this.u8(0); this.u8(0xf8); this.u8(0x7f);
      return;
    }
    let sign: number = 0;
    let x: number = value;
    if (x < 0 || (x == 0 && 1 / x < 0)) { sign = 1; x = -x; }
    if (x == 0) {
      this.u8(0); this.u8(0); this.u8(0); this.u8(0);
      this.u8(0); this.u8(0); this.u8(0); this.u8(sign * 128);
      return;
    }
    if (x > 1.7976931348623157e308) {
      // ±Infinity: 0x7ff0000000000000
      this.u8(0); this.u8(0); this.u8(0); this.u8(0);
      this.u8(0); this.u8(0); this.u8(0xf0); this.u8(sign * 128 + 0x7f);
      return;
    }
    // Normalizar x a [1, 2) para obtener exponente exacto en base 2
    let exp: number = 0;
    let mant: number = x;
    while (mant >= 2) {
      if (mant >= 4294967296) { mant = mant / 4294967296; exp = exp + 32; }
      else { mant = mant / 2; exp = exp + 1; }
    }
    while (mant < 1 && exp > -1022) {
      if (mant < 2.3283064365386963e-10 && exp - 32 >= -1022) { mant = mant * 4294967296; exp = exp - 32; }
      else { mant = mant * 2; exp = exp - 1; }
    }
    let biased: number = exp + 1023;
    let frac: number = 0;
    if (mant < 1) {
      // Subnormal
      biased = 0;
      frac = mant * 4503599627370496; // 2^52
    } else {
      frac = (mant - 1) * 4503599627370496; // 2^52
    }
    const lo: number = Math.floor(frac % 4294967296);
    const hiFrac: number = Math.floor(frac / 4294967296);
    const b0: number = lo % 256;
    const b1: number = Math.floor(lo / 256) % 256;
    const b2: number = Math.floor(lo / 65536) % 256;
    const b3: number = Math.floor(lo / 16777216) % 256;
    const b4: number = hiFrac % 256;
    const b5: number = Math.floor(hiFrac / 256) % 256;
    const b6: number = ((biased % 16) * 16) + (Math.floor(hiFrac / 65536) % 16);
    const b7: number = sign * 128 + Math.floor(biased / 16);
    this.u8(b0); this.u8(b1); this.u8(b2); this.u8(b3);
    this.u8(b4); this.u8(b5); this.u8(b6); this.u8(b7);
  }
  // Codifica un número IEEE-754 float32 (32 bits little-endian)
  f32(value: number): void {
    if (value != value) { this.u8(0); this.u8(0); this.u8(0xc0); this.u8(0x7f); return; }
    let sign: number = 0;
    let x: number = value;
    if (x < 0 || (x == 0 && 1 / x < 0)) { sign = 1; x = -x; }
    if (x == 0) { this.u8(0); this.u8(0); this.u8(0); this.u8(sign * 128); return; }
    if (x > 3.4028234663852886e38) { this.u8(0); this.u8(0); this.u8(0x80); this.u8(sign * 128 + 0x7f); return; }
    let exp: number = 0;
    let mant: number = x;
    while (mant >= 2) { mant = mant / 2; exp = exp + 1; }
    while (mant < 1 && exp > -126) { mant = mant * 2; exp = exp - 1; }
    let biased: number = exp + 127;
    let frac: number = 0;
    if (mant < 1) { biased = 0; frac = Math.round(mant * 8388608); }
    else { frac = Math.round((mant - 1) * 8388608); if (frac >= 8388608) { frac = 0; biased = biased + 1; } }
    if (biased >= 255) { this.u8(0); this.u8(0); this.u8(0x80); this.u8(sign * 128 + 0x7f); return; }
    const b0: number = frac % 256;
    const b1: number = Math.floor(frac / 256) % 256;
    const b2: number = ((biased % 2) * 128) + (Math.floor(frac / 65536) % 128);
    const b3: number = sign * 128 + Math.floor(biased / 2);
    this.u8(b0); this.u8(b1); this.u8(b2); this.u8(b3);
  }
  // Escribe los bytes UTF-8 de un string Estatic (charCodeAt indexa bytes UTF-8)
  utf8(text: string): void {
    for (let k: number = 0; k < text.length; k = k + 1) this.u8(text.charCodeAt(k));
  }
  str(text: string): void {
    this.u32(text.length);
    this.utf8(text);
  }
  // Helpers de instrucciones frecuentes
  mem(op: number, align: number, offset: number): void {
    this.u8(op); this.u32(align); this.u32(offset);
  }
  localGet(idx: number): void { this.u8(OP_LOCAL_GET); this.u32(idx); }
  localSet(idx: number): void { this.u8(OP_LOCAL_SET); this.u32(idx); }
  localTee(idx: number): void { this.u8(OP_LOCAL_TEE); this.u32(idx); }
  globalGet(idx: number): void { this.u8(OP_GLOBAL_GET); this.u32(idx); }
  globalSet(idx: number): void { this.u8(OP_GLOBAL_SET); this.u32(idx); }
  i32Const(v: number): void { this.u8(OP_I32_CONST); this.i32(v); }
  i64Const(v: i64): void { this.u8(OP_I64_CONST); this.i64Val(v); }
  f32Const(v: number): void { this.u8(OP_F32_CONST); this.f32(v); }
  f64Const(v: number): void { this.u8(OP_F64_CONST); this.f64(v); }
  call(fnIdx: number): void { this.u8(OP_CALL); this.u32(fnIdx); }
}

export class WasmTypeSig {
  params: number[];
  results: number[];
  key: string;
  constructor(params: number[], results: number[], key: string) {
    this.params = params;
    this.results = results;
    this.key = key;
  }
}

export class WasmImport {
  moduleName: string;
  fieldName: string;
  typeIdx: number;
  constructor(moduleName: string, fieldName: string, typeIdx: number) {
    this.moduleName = moduleName;
    this.fieldName = fieldName;
    this.typeIdx = typeIdx;
  }
}

export class WasmGlobalDef {
  valType: number;
  mutable: boolean;
  init: ByteBuf;
  constructor(valType: number, mutable: boolean, init: ByteBuf) {
    this.valType = valType;
    this.mutable = mutable;
    this.init = init;
  }
}

export class WasmExport {
  name: string;
  kind: number;
  index: number;
  constructor(name: string, kind: number, index: number) {
    this.name = name;
    this.kind = kind;
    this.index = index;
  }
}

export class WasmFuncDef {
  typeIdx: number;
  localTypes: number[];
  code: ByteBuf;
  constructor(typeIdx: number) {
    this.typeIdx = typeIdx;
    this.localTypes = [];
    this.code = new ByteBuf();
  }
}

export class WasmDataSeg {
  offset: number;
  bytes: number[];
  constructor(offset: number, bytes: number[]) {
    this.offset = offset;
    this.bytes = bytes;
  }
}

function sigKey(params: constRef<number[]>, results: constRef<number[]>): string {
  let out: string = "";
  for (let k: number = 0; k < params.length; k = k + 1) out = out + (k > 0 ? "," : "") + String(params[k]);
  out = out + "->";
  for (let k: number = 0; k < results.length; k = k + 1) out = out + (k > 0 ? "," : "") + String(results[k]);
  return out;
}

export class WasmModule {
  types: WasmTypeSig[];
  typeMap: Map<string, number>;
  imports: WasmImport[];
  funcs: WasmFuncDef[];
  globals: WasmGlobalDef[];
  exports: WasmExport[];
  tableElems: number[];
  dataSegs: WasmDataSeg[];
  memoryInitialPages: number;

  constructor(initialPages: number = 4) {
    this.types = [];
    this.typeMap = new Map<string, number>();
    this.imports = [];
    this.funcs = [];
    this.globals = [];
    this.exports = [];
    this.tableElems = [];
    this.dataSegs = [];
    this.memoryInitialPages = initialPages;
  }

  addType(params: number[], results: number[]): number {
    const key: string = sigKey(params, results);
    const existing: number = this.typeMap.get(key) ?? -1;
    if (existing >= 0) return existing;
    const idx: number = this.types.length;
    this.types.push(new WasmTypeSig(params, results, key));
    this.typeMap.set(key, idx);
    return idx;
  }

  // Todos los imports deben registrarse antes de reservar funciones definidas.
  addImportFunc(moduleName: string, fieldName: string, params: number[], results: number[]): number {
    const typeIdx: number = this.addType(params, results);
    const fnIdx: number = this.imports.length;
    this.imports.push(new WasmImport(moduleName, fieldName, typeIdx));
    return fnIdx;
  }

  reserveFunc(params: number[], results: number[]): number {
    const typeIdx: number = this.addType(params, results);
    const fnIdx: number = this.imports.length + this.funcs.length;
    this.funcs.push(new WasmFuncDef(typeIdx));
    return fnIdx;
  }

  setFuncBody(fnIdx: number, localTypes: number[], code: ByteBuf): void {
    const defIdx: number = fnIdx - this.imports.length;
    this.funcs[defIdx].localTypes = localTypes;
    this.funcs[defIdx].code = code;
  }

  addGlobalI32(mutable: boolean, initial: number): number {
    let init: ByteBuf = new ByteBuf();
    init.i32Const(initial);
    init.u8(OP_END);
    const idx: number = this.globals.length;
    this.globals.push(new WasmGlobalDef(VAL_I32, mutable, init));
    return idx;
  }

  setGlobalI32(idx: number, initial: number): void {
    let init: ByteBuf = new ByteBuf();
    init.i32Const(initial);
    init.u8(OP_END);
    this.globals[idx].init = init;
  }

  addGlobalI64(mutable: boolean, initial: i64): number {
    let init: ByteBuf = new ByteBuf();
    init.i64Const(initial);
    init.u8(OP_END);
    const idx: number = this.globals.length;
    this.globals.push(new WasmGlobalDef(VAL_I64, mutable, init));
    return idx;
  }

  addGlobalF32(mutable: boolean, initial: number): number {
    let init: ByteBuf = new ByteBuf();
    init.f32Const(initial);
    init.u8(OP_END);
    const idx: number = this.globals.length;
    this.globals.push(new WasmGlobalDef(VAL_F32, mutable, init));
    return idx;
  }

  addGlobalF64(mutable: boolean, initial: number): number {
    let init: ByteBuf = new ByteBuf();
    init.f64Const(initial);
    init.u8(OP_END);
    const idx: number = this.globals.length;
    this.globals.push(new WasmGlobalDef(VAL_F64, mutable, init));
    return idx;
  }

  addExport(name: string, kind: number, index: number): void {
    this.exports.push(new WasmExport(name, kind, index));
  }

  addTableFunc(fnIdx: number): number {
    for (let k: number = 0; k < this.tableElems.length; k = k + 1) {
      if (this.tableElems[k] == fnIdx) return k;
    }
    const slot: number = this.tableElems.length;
    this.tableElems.push(fnIdx);
    return slot;
  }

  addData(offset: number, bytes: number[]): void {
    this.dataSegs.push(new WasmDataSeg(offset, bytes));
  }

  writeSection(out: ref<ByteBuf>, secId: number, body: constRef<ByteBuf>): void {
    if (body.data.length == 0) return;
    out.u8(secId);
    out.u32(body.data.length);
    out.append(body);
  }

  emit(): number[] {
    let out: ByteBuf = new ByteBuf();
    // Cabecera mágica \0asm + versión 1
    out.u8(0x00); out.u8(0x61); out.u8(0x73); out.u8(0x6d);
    out.u8(0x01); out.u8(0x00); out.u8(0x00); out.u8(0x00);

    // 1. Type section
    if (this.types.length > 0) {
      let s: ByteBuf = new ByteBuf();
      s.u32(this.types.length);
      for (let k: number = 0; k < this.types.length; k = k + 1) {
        const t: WasmTypeSig = this.types[k];
        s.u8(0x60);
        s.u32(t.params.length);
        for (let p: number = 0; p < t.params.length; p = p + 1) s.u8(t.params[p]);
        s.u32(t.results.length);
        for (let r: number = 0; r < t.results.length; r = r + 1) s.u8(t.results[r]);
      }
      this.writeSection(out, SEC_TYPE, s);
    }

    // 2. Import section
    if (this.imports.length > 0) {
      let s: ByteBuf = new ByteBuf();
      s.u32(this.imports.length);
      for (let k: number = 0; k < this.imports.length; k = k + 1) {
        const imp: WasmImport = this.imports[k];
        s.str(imp.moduleName);
        s.str(imp.fieldName);
        s.u8(0x00); // func
        s.u32(imp.typeIdx);
      }
      this.writeSection(out, SEC_IMPORT, s);
    }

    // 3. Function section
    if (this.funcs.length > 0) {
      let s: ByteBuf = new ByteBuf();
      s.u32(this.funcs.length);
      for (let k: number = 0; k < this.funcs.length; k = k + 1) s.u32(this.funcs[k].typeIdx);
      this.writeSection(out, SEC_FUNCTION, s);
    }

    // 4. Table section (funcref para call_indirect / closures)
    if (this.tableElems.length > 0) {
      let s: ByteBuf = new ByteBuf();
      s.u32(1);
      s.u8(0x70); // funcref
      s.u8(0x00); // limits: min only
      s.u32(this.tableElems.length);
      this.writeSection(out, SEC_TABLE, s);
    }

    // 5. Memory section (1 memoria lineal)
    {
      let s: ByteBuf = new ByteBuf();
      s.u32(1);
      s.u8(0x00); // min only
      s.u32(this.memoryInitialPages);
      this.writeSection(out, SEC_MEMORY, s);
    }

    // 6. Global section
    if (this.globals.length > 0) {
      let s: ByteBuf = new ByteBuf();
      s.u32(this.globals.length);
      for (let k: number = 0; k < this.globals.length; k = k + 1) {
        const g: WasmGlobalDef = this.globals[k];
        s.u8(g.valType);
        s.u8(g.mutable ? 1 : 0);
        s.append(g.init);
      }
      this.writeSection(out, SEC_GLOBAL, s);
    }

    // 7. Export section
    if (this.exports.length > 0) {
      let s: ByteBuf = new ByteBuf();
      s.u32(this.exports.length);
      for (let k: number = 0; k < this.exports.length; k = k + 1) {
        const e: WasmExport = this.exports[k];
        s.str(e.name);
        s.u8(e.kind);
        s.u32(e.index);
      }
      this.writeSection(out, SEC_EXPORT, s);
    }

    // 9. Element section
    if (this.tableElems.length > 0) {
      let s: ByteBuf = new ByteBuf();
      s.u32(1);
      s.u32(0); // table 0
      s.i32Const(0);
      s.u8(OP_END);
      s.u32(this.tableElems.length);
      for (let k: number = 0; k < this.tableElems.length; k = k + 1) s.u32(this.tableElems[k]);
      this.writeSection(out, SEC_ELEMENT, s);
    }

    // 10. Code section
    if (this.funcs.length > 0) {
      let s: ByteBuf = new ByteBuf();
      s.u32(this.funcs.length);
      for (let k: number = 0; k < this.funcs.length; k = k + 1) {
        const fn: WasmFuncDef = this.funcs[k];
        let body: ByteBuf = new ByteBuf();
        // Comprimir locales consecutivos del mismo tipo (RLE estándar de Wasm)
        let runsCount: number[] = [];
        let runsType: number[] = [];
        for (let l: number = 0; l < fn.localTypes.length; l = l + 1) {
          const lt: number = fn.localTypes[l];
          if (runsType.length > 0 && runsType[runsType.length - 1] == lt) {
            runsCount[runsCount.length - 1] = runsCount[runsCount.length - 1] + 1;
          } else {
            runsCount.push(1);
            runsType.push(lt);
          }
        }
        body.u32(runsCount.length);
        for (let r: number = 0; r < runsCount.length; r = r + 1) {
          body.u32(runsCount[r]);
          body.u8(runsType[r]);
        }
        body.append(fn.code);
        body.u8(OP_END);
        s.u32(body.data.length);
        s.append(body);
      }
      this.writeSection(out, SEC_CODE, s);
    }

    // 11. Data section
    if (this.dataSegs.length > 0) {
      let s: ByteBuf = new ByteBuf();
      s.u32(this.dataSegs.length);
      for (let k: number = 0; k < this.dataSegs.length; k = k + 1) {
        const seg: WasmDataSeg = this.dataSegs[k];
        s.u32(0); // memidx 0
        s.i32Const(seg.offset);
        s.u8(OP_END);
        s.u32(seg.bytes.length);
        s.appendBytes(seg.bytes);
      }
      this.writeSection(out, SEC_DATA, s);
    }

    return out.data;
  }
}
