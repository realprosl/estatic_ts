// Mini-runtime embebido en WebAssembly puro (allocator, strings, arrays y bridge mínimo con el host).
import {
  ByteBuf, WasmModule,
  VAL_I32, VAL_I64, VAL_F64, BLOCK_VOID, EXPORT_FUNC, EXPORT_MEMORY,
  OP_UNREACHABLE, OP_BLOCK, OP_LOOP, OP_IF, OP_ELSE, OP_END, OP_BR, OP_BR_IF, OP_RETURN, OP_DROP,
  OP_MEMORY_SIZE, OP_MEMORY_GROW,
  OP_I32_LOAD, OP_I32_LOAD8_U, OP_I32_STORE, OP_I32_STORE8,
  OP_I32_EQZ, OP_I32_EQ, OP_I32_NE, OP_I32_LT_S, OP_I32_LT_U, OP_I32_GT_S, OP_I32_GE_S, OP_I32_GE_U,
  OP_I32_ADD, OP_I32_SUB, OP_I32_MUL, OP_I32_AND, OP_I32_OR, OP_I32_SHL,
  OP_I64_EQZ, OP_I64_LT_S, OP_I64_SUB, OP_I64_DIV_U, OP_I64_REM_U, OP_I32_WRAP_I64,
} from "./binary";

export class WasmRuntime {
  // Imports del host
  impPrintStr: number;
  impEprintStr: number;
  impF64ToStr: number;
  impMathPow: number;
  impMathRandom: number;
  impMathSin: number;
  impMathCos: number;
  impMathTan: number;
  impMathLog: number;
  impMathExp: number;
  impDateNow: number;

  // Globales internos
  globSp: number; // shadow stack pointer
  globHp: number; // heap bump pointer

  // Funciones auxiliares generadas en Wasm puro
  fnAlloc: number;
  fnMemcpy: number;
  fnStrConcat: number;
  fnStrEq: number;
  fnStrSlice: number;
  fnStrIndexOf: number;
  fnF64ToStr: number;
  fnI64ToStr: number;
  fnBoolToStr: number;
  fnPrintStrObj: number;
  fnEprintStrObj: number;
  fnArrNew: number;
  fnArrPushSlot: number;
  fnArrGetAddr: number;
  fnArrClone: number;
  fnBlockClone: number;

  // Tabla de literales de string en segmento Data
  stringOffsets: Map<string, number>;
  dataBytes: number[];
  dataBase: number;
  strTruePtr: number;
  strFalsePtr: number;
  strEmptyPtr: number;
  strNullPtr: number;
  strUndefinedPtr: number;

  constructor() {
    this.impPrintStr = -1; this.impEprintStr = -1; this.impF64ToStr = -1;
    this.impMathPow = -1; this.impMathRandom = -1;
    this.impMathSin = -1; this.impMathCos = -1; this.impMathTan = -1; this.impMathLog = -1; this.impMathExp = -1;
    this.impDateNow = -1;
    this.globSp = -1; this.globHp = -1;
    this.fnAlloc = -1; this.fnMemcpy = -1;
    this.fnStrConcat = -1; this.fnStrEq = -1; this.fnStrSlice = -1; this.fnStrIndexOf = -1;
    this.fnF64ToStr = -1; this.fnI64ToStr = -1; this.fnBoolToStr = -1;
    this.fnPrintStrObj = -1; this.fnEprintStrObj = -1;
    this.fnArrNew = -1; this.fnArrPushSlot = -1; this.fnArrGetAddr = -1; this.fnArrClone = -1;
    this.fnBlockClone = -1;
    this.stringOffsets = new Map<string, number>();
    this.dataBytes = [];
    this.dataBase = 16; // 0..15 reservado (null)
    this.strTruePtr = 0; this.strFalsePtr = 0; this.strEmptyPtr = 0; this.strNullPtr = 0; this.strUndefinedPtr = 0;
  }

  // Inserta un literal string [len: i32][bytes UTF-8] en el segmento Data (deduplicado).
  internString(text: string): number {
    const existing: number = this.stringOffsets.get(text) ?? -1;
    if (existing >= 0) return existing;
    while (this.dataBytes.length % 4 != 0) this.dataBytes.push(0);
    const addr: number = this.dataBase + this.dataBytes.length;
    const len: number = text.length;
    // Little-endian i32 length
    this.dataBytes.push(len & 255);
    this.dataBytes.push((len >> 8) & 255);
    this.dataBytes.push((len >> 16) & 255);
    this.dataBytes.push((len >> 24) & 255);
    for (let k: number = 0; k < len; k = k + 1) this.dataBytes.push(text.charCodeAt(k) & 255);
    this.dataBytes.push(0); // NUL terminador extra por conveniencia
    this.stringOffsets.set(text, addr);
    return addr;
  }

  // Fase 1: registra los imports del host (debe llamarse ANTES de reservar cualquier función).
  registerImports(mod: ref<WasmModule>): void {
    let pI32x2: number[] = [VAL_I32, VAL_I32];
    let pNone: number[] = [];
    let pF64I32: number[] = [VAL_F64, VAL_I32];
    let rI32: number[] = [VAL_I32];
    let pF64x2: number[] = [VAL_F64, VAL_F64];
    let pF64: number[] = [VAL_F64];
    let rF64: number[] = [VAL_F64];

    this.impPrintStr = mod.addImportFunc("env", "print_str", pI32x2, pNone);
    this.impEprintStr = mod.addImportFunc("env", "eprint_str", pI32x2, pNone);
    this.impF64ToStr = mod.addImportFunc("env", "f64_to_str", pF64I32, rI32);
    this.impMathPow = mod.addImportFunc("env", "math_pow", pF64x2, rF64);
    this.impMathRandom = mod.addImportFunc("env", "math_random", pNone, rF64);
    this.impMathSin = mod.addImportFunc("env", "math_sin", pF64, rF64);
    this.impMathCos = mod.addImportFunc("env", "math_cos", pF64, rF64);
    this.impMathTan = mod.addImportFunc("env", "math_tan", pF64, rF64);
    this.impMathLog = mod.addImportFunc("env", "math_log", pF64, rF64);
    this.impMathExp = mod.addImportFunc("env", "math_exp", pF64, rF64);
    this.impDateNow = mod.addImportFunc("env", "date_now", pNone, rF64);

    // Internar strings básicos del runtime
    this.strEmptyPtr = this.internString("");
    this.strTruePtr = this.internString("true");
    this.strFalsePtr = this.internString("false");
    this.strNullPtr = this.internString("null");
    this.strUndefinedPtr = this.internString("undefined");
  }

  // Fase 2: reserva los índices de funciones del runtime.
  reserveHelpers(mod: ref<WasmModule>): void {
    let p1: number[] = [VAL_I32];
    let p2: number[] = [VAL_I32, VAL_I32];
    let p3: number[] = [VAL_I32, VAL_I32, VAL_I32];
    let r0: number[] = [];
    let r1: number[] = [VAL_I32];
    let pF64: number[] = [VAL_F64];
    let pI64: number[] = [VAL_I64];

    this.fnAlloc = mod.reserveFunc(p1, r1);
    this.fnMemcpy = mod.reserveFunc(p3, r0);
    this.fnStrConcat = mod.reserveFunc(p2, r1);
    this.fnStrEq = mod.reserveFunc(p2, r1);
    this.fnStrSlice = mod.reserveFunc(p3, r1);
    this.fnStrIndexOf = mod.reserveFunc(p2, r1);
    this.fnF64ToStr = mod.reserveFunc(pF64, r1);
    this.fnI64ToStr = mod.reserveFunc(pI64, r1);
    this.fnBoolToStr = mod.reserveFunc(p1, r1);
    this.fnPrintStrObj = mod.reserveFunc(p1, r0);
    this.fnEprintStrObj = mod.reserveFunc(p1, r0);
    this.fnArrNew = mod.reserveFunc(p2, r1);
    this.fnArrPushSlot = mod.reserveFunc(p2, r1);
    this.fnArrGetAddr = mod.reserveFunc(p3, r1);
    this.fnArrClone = mod.reserveFunc(p2, r1);
    this.fnBlockClone = mod.reserveFunc(p2, r1);

    this.globSp = mod.addGlobalI32(true, 65536);
    this.globHp = mod.addGlobalI32(true, 65536);

    mod.addExport("memory", EXPORT_MEMORY, 0);
    mod.addExport("ets_alloc", EXPORT_FUNC, this.fnAlloc);
  }

  // Fase 3: emite el segmento Data, inicializa $sp/$hp y rellena los cuerpos de los helpers.
  finalize(mod: ref<WasmModule>): void {
    // Publicar segmento de datos estáticos
    if (this.dataBytes.length > 0) {
      mod.addData(this.dataBase, this.dataBytes);
    }
    const dataEnd: number = this.dataBase + this.dataBytes.length;
    // Alinear a 16 bytes, reservar 64 KB para shadow stack y empezar el heap ahí
    const stackBottom: number = dataEnd + ((16 - (dataEnd % 16)) % 16);
    const stackTop: number = stackBottom + 65536;
    const heapBase: number = stackTop;
    const neededPages: number = Math.floor((heapBase + 65535) / 65536) + 2;
    if (neededPages > mod.memoryInitialPages) mod.memoryInitialPages = neededPages;

    mod.setGlobalI32(this.globSp, stackTop);
    mod.setGlobalI32(this.globHp, heapBase);

    this.emitAlloc(mod);
    this.emitMemcpy(mod);
    this.emitStrConcat(mod);
    this.emitStrEq(mod);
    this.emitStrSlice(mod);
    this.emitStrIndexOf(mod);
    this.emitF64ToStr(mod);
    this.emitI64ToStr(mod);
    this.emitBoolToStr(mod);
    this.emitPrintHelpers(mod);
    this.emitArrayHelpers(mod);
    this.emitBlockClone(mod);
  }

  // $alloc(size: i32) -> i32
  emitAlloc(mod: ref<WasmModule>): void {
    // params: 0=size; locals: 1=ptr, 2=end, 3=curBytes
    let body: ByteBuf = new ByteBuf();
    body.localGet(0); body.i32Const(1); body.u8(OP_I32_LT_S);
    body.u8(OP_IF); body.u8(BLOCK_VOID);
      body.i32Const(8); body.localSet(0);
    body.u8(OP_END);
    body.localGet(0); body.i32Const(7); body.u8(OP_I32_ADD); body.i32Const(-8); body.u8(OP_I32_AND); body.localSet(0);

    // ptr = $hp; end = ptr + size
    body.globalGet(this.globHp); body.localTee(1);
    body.localGet(0); body.u8(OP_I32_ADD); body.localSet(2);

    // curBytes = memory.size << 16
    body.u8(OP_MEMORY_SIZE); body.u8(0); body.i32Const(16); body.u8(OP_I32_SHL); body.localSet(3);

    // if end > curBytes (unsigned): grow
    body.localGet(2); body.localGet(3); body.u8(OP_I32_GE_U);
    body.u8(OP_IF); body.u8(BLOCK_VOID);
      // needPages = ((end - curBytes) + 65535) >>> 16  (dividir entre 65536 = shr_u 16)
      body.localGet(2); body.localGet(3); body.u8(OP_I32_SUB);
      body.i32Const(65535); body.u8(OP_I32_ADD);
      body.i32Const(16); body.u8(0x76); // OP_I32_SHR_U
      body.i32Const(1); body.u8(OP_I32_ADD);
      body.u8(OP_MEMORY_GROW); body.u8(0);
      body.i32Const(-1); body.u8(OP_I32_EQ);
      body.u8(OP_IF); body.u8(BLOCK_VOID);
        body.u8(OP_UNREACHABLE);
      body.u8(OP_END);
    body.u8(OP_END);

    // $hp = end; return ptr
    body.localGet(2); body.globalSet(this.globHp);
    body.localGet(1);
    let locals: number[] = [VAL_I32, VAL_I32, VAL_I32];
    mod.setFuncBody(this.fnAlloc, locals, body);
  }

  // $memcpy(dst: i32, src: i32, len: i32)
  emitMemcpy(mod: ref<WasmModule>): void {
    // params: 0=dst, 1=src, 2=len; local: 3=i
    let b: ByteBuf = new ByteBuf();
    b.i32Const(0); b.localSet(3);
    b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
      b.u8(OP_LOOP); b.u8(BLOCK_VOID);
        b.localGet(3); b.localGet(2); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
        b.localGet(0); b.localGet(3); b.u8(OP_I32_ADD);
        b.localGet(1); b.localGet(3); b.u8(OP_I32_ADD);
        b.mem(OP_I32_LOAD8_U, 0, 0);
        b.mem(OP_I32_STORE8, 0, 0);
        b.localGet(3); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(3);
        b.u8(OP_BR); b.u32(0);
      b.u8(OP_END);
    b.u8(OP_END);
    let locals: number[] = [VAL_I32];
    mod.setFuncBody(this.fnMemcpy, locals, b);
  }

  // $str_concat(a: i32, b: i32) -> i32
  emitStrConcat(mod: ref<WasmModule>): void {
    // params: 0=a, 1=b; locals: 2=lenA, 3=lenB, 4=out
    let b: ByteBuf = new ByteBuf();
    b.localGet(0); b.u8(OP_I32_EQZ); b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(1); b.u8(OP_RETURN); b.u8(OP_END);
    b.localGet(1); b.u8(OP_I32_EQZ); b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(0); b.u8(OP_RETURN); b.u8(OP_END);
    b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(2);
    b.localGet(1); b.mem(OP_I32_LOAD, 2, 0); b.localSet(3);
    // out = alloc(4 + lenA + lenB + 1)
    b.localGet(2); b.localGet(3); b.u8(OP_I32_ADD); b.i32Const(5); b.u8(OP_I32_ADD);
    b.call(this.fnAlloc); b.localSet(4);
    // *(out) = lenA + lenB
    b.localGet(4); b.localGet(2); b.localGet(3); b.u8(OP_I32_ADD); b.mem(OP_I32_STORE, 2, 0);
    // memcpy(out + 4, a + 4, lenA)
    b.localGet(4); b.i32Const(4); b.u8(OP_I32_ADD);
    b.localGet(0); b.i32Const(4); b.u8(OP_I32_ADD);
    b.localGet(2); b.call(this.fnMemcpy);
    // memcpy(out + 4 + lenA, b + 4, lenB)
    b.localGet(4); b.i32Const(4); b.u8(OP_I32_ADD); b.localGet(2); b.u8(OP_I32_ADD);
    b.localGet(1); b.i32Const(4); b.u8(OP_I32_ADD);
    b.localGet(3); b.call(this.fnMemcpy);
    b.localGet(4);
    let locals: number[] = [VAL_I32, VAL_I32, VAL_I32];
    mod.setFuncBody(this.fnStrConcat, locals, b);
  }

  // $str_eq(a: i32, b: i32) -> i32 (0 o 1)
  emitStrEq(mod: ref<WasmModule>): void {
    // params: 0=a, 1=b; locals: 2=len, 3=i
    let b: ByteBuf = new ByteBuf();
    b.localGet(0); b.localGet(1); b.u8(OP_I32_EQ);
    b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(1); b.u8(OP_RETURN); b.u8(OP_END);
    b.localGet(0); b.u8(OP_I32_EQZ); b.localGet(1); b.u8(OP_I32_EQZ); b.u8(OP_I32_OR);
    b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.u8(OP_RETURN); b.u8(OP_END);
    b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localTee(2);
    b.localGet(1); b.mem(OP_I32_LOAD, 2, 0); b.u8(OP_I32_NE);
    b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.u8(OP_RETURN); b.u8(OP_END);
    b.i32Const(0); b.localSet(3);
    b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
      b.u8(OP_LOOP); b.u8(BLOCK_VOID);
        b.localGet(3); b.localGet(2); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
        b.localGet(0); b.localGet(3); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
        b.localGet(1); b.localGet(3); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
        b.u8(OP_I32_NE);
        b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.u8(OP_RETURN); b.u8(OP_END);
        b.localGet(3); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(3);
        b.u8(OP_BR); b.u32(0);
      b.u8(OP_END);
    b.u8(OP_END);
    b.i32Const(1);
    let locals: number[] = [VAL_I32, VAL_I32];
    mod.setFuncBody(this.fnStrEq, locals, b);
  }

  // $str_slice(s: i32, start: i32, end: i32) -> i32
  emitStrSlice(mod: ref<WasmModule>): void {
    // params: 0=s, 1=start, 2=end; locals: 3=len, 4=n, 5=out
    let b: ByteBuf = new ByteBuf();
    b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(3);
    // start < 0 ? start += len
    b.localGet(1); b.i32Const(0); b.u8(OP_I32_LT_S);
    b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(1); b.localGet(3); b.u8(OP_I32_ADD); b.localSet(1); b.u8(OP_END);
    b.localGet(1); b.i32Const(0); b.u8(OP_I32_LT_S);
    b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(1); b.u8(OP_END);
    b.localGet(1); b.localGet(3); b.u8(OP_I32_GT_S);
    b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(3); b.localSet(1); b.u8(OP_END);
    // end < 0 ? end += len
    b.localGet(2); b.i32Const(0); b.u8(OP_I32_LT_S);
    b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(2); b.localGet(3); b.u8(OP_I32_ADD); b.localSet(2); b.u8(OP_END);
    b.localGet(2); b.i32Const(0); b.u8(OP_I32_LT_S);
    b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(2); b.u8(OP_END);
    b.localGet(2); b.localGet(3); b.u8(OP_I32_GT_S);
    b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(3); b.localSet(2); b.u8(OP_END);
    // n = end - start; if n <= 0 return ""
    b.localGet(2); b.localGet(1); b.u8(OP_I32_SUB); b.localTee(4);
    b.i32Const(1); b.u8(OP_I32_LT_S);
    b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(this.strEmptyPtr); b.u8(OP_RETURN); b.u8(OP_END);
    // out = alloc(4 + n + 1)
    b.localGet(4); b.i32Const(5); b.u8(OP_I32_ADD); b.call(this.fnAlloc); b.localSet(5);
    b.localGet(5); b.localGet(4); b.mem(OP_I32_STORE, 2, 0);
    b.localGet(5); b.i32Const(4); b.u8(OP_I32_ADD);
    b.localGet(0); b.i32Const(4); b.u8(OP_I32_ADD); b.localGet(1); b.u8(OP_I32_ADD);
    b.localGet(4); b.call(this.fnMemcpy);
    b.localGet(5);
    let locals: number[] = [VAL_I32, VAL_I32, VAL_I32];
    mod.setFuncBody(this.fnStrSlice, locals, b);
  }

  // $str_indexof(s: i32, needle: i32) -> i32
  emitStrIndexOf(mod: ref<WasmModule>): void {
    // params: 0=s, 1=needle; locals: 2=lenS, 3=lenN, 4=i, 5=j, 6=ok
    let b: ByteBuf = new ByteBuf();
    b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(2);
    b.localGet(1); b.mem(OP_I32_LOAD, 2, 0); b.localTee(3);
    b.u8(OP_I32_EQZ); b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.u8(OP_RETURN); b.u8(OP_END);
    b.localGet(3); b.localGet(2); b.u8(OP_I32_GT_S);
    b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(-1); b.u8(OP_RETURN); b.u8(OP_END);
    b.i32Const(0); b.localSet(4);
    b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
      b.u8(OP_LOOP); b.u8(BLOCK_VOID);
        // if i > lenS - lenN break
        b.localGet(4); b.localGet(2); b.localGet(3); b.u8(OP_I32_SUB); b.u8(OP_I32_GT_S); b.u8(OP_BR_IF); b.u32(1);
        b.i32Const(0); b.localSet(5);
        b.i32Const(1); b.localSet(6);
        b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
          b.u8(OP_LOOP); b.u8(BLOCK_VOID);
            b.localGet(5); b.localGet(3); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
            b.localGet(0); b.localGet(4); b.u8(OP_I32_ADD); b.localGet(5); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
            b.localGet(1); b.localGet(5); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
            b.u8(OP_I32_NE);
            b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(6); b.u8(OP_BR); b.u32(2); b.u8(OP_END);
            b.localGet(5); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(5);
            b.u8(OP_BR); b.u32(0);
          b.u8(OP_END);
        b.u8(OP_END);
        b.localGet(6); b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(4); b.u8(OP_RETURN); b.u8(OP_END);
        b.localGet(4); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(4);
        b.u8(OP_BR); b.u32(0);
      b.u8(OP_END);
    b.u8(OP_END);
    b.i32Const(-1);
    let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
    mod.setFuncBody(this.fnStrIndexOf, locals, b);
  }

  // $f64_to_str(v: f64) -> i32
  emitF64ToStr(mod: ref<WasmModule>): void {
    // param: 0=v (f64); locals: 1=out (i32), 2=len (i32)
    let b: ByteBuf = new ByteBuf();
    b.i32Const(48); b.call(this.fnAlloc); b.localSet(1);
    b.localGet(0);
    b.localGet(1); b.i32Const(4); b.u8(OP_I32_ADD);
    b.call(this.impF64ToStr); b.localSet(2);
    b.localGet(1); b.localGet(2); b.mem(OP_I32_STORE, 2, 0);
    b.localGet(1);
    let locals: number[] = [VAL_I32, VAL_I32];
    mod.setFuncBody(this.fnF64ToStr, locals, b);
  }

  // $i64_to_str(v: i64) -> i32 (puro Wasm, soporta todo el rango de i64 incluido INT64_MIN)
  emitI64ToStr(mod: ref<WasmModule>): void {
    // param: 0=v (i64); locals: 1=neg (i32), 2=u (i64), 3=buf (i32), 4=pos (i32), 5=len (i32), 6=out (i32)
    let b: ByteBuf = new ByteBuf();
    b.i32Const(32); b.call(this.fnAlloc); b.localSet(3);
    b.i32Const(32); b.localSet(4);
    b.i32Const(0); b.localSet(1);
    b.localGet(0); b.i64Const(0 as i64); b.u8(OP_I64_LT_S);
    b.u8(OP_IF); b.u8(BLOCK_VOID);
      b.i32Const(1); b.localSet(1);
      b.i64Const(0 as i64); b.localGet(0); b.u8(OP_I64_SUB); b.localSet(2);
    b.u8(OP_ELSE);
      b.localGet(0); b.localSet(2);
    b.u8(OP_END);
    b.localGet(2); b.u8(OP_I64_EQZ);
    b.u8(OP_IF); b.u8(BLOCK_VOID);
      b.localGet(4); b.i32Const(1); b.u8(OP_I32_SUB); b.localSet(4);
      b.localGet(3); b.localGet(4); b.u8(OP_I32_ADD); b.i32Const(48); b.mem(OP_I32_STORE8, 0, 0);
    b.u8(OP_ELSE);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(2); b.u8(OP_I64_EQZ); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(4); b.i32Const(1); b.u8(OP_I32_SUB); b.localSet(4);
          b.localGet(3); b.localGet(4); b.u8(OP_I32_ADD);
          b.localGet(2); b.i64Const(10 as i64); b.u8(OP_I64_REM_U); b.u8(OP_I32_WRAP_I64);
          b.i32Const(48); b.u8(OP_I32_ADD);
          b.mem(OP_I32_STORE8, 0, 0);
          b.localGet(2); b.i64Const(10 as i64); b.u8(OP_I64_DIV_U); b.localSet(2);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
    b.u8(OP_END);
    b.localGet(1);
    b.u8(OP_IF); b.u8(BLOCK_VOID);
      b.localGet(4); b.i32Const(1); b.u8(OP_I32_SUB); b.localSet(4);
      b.localGet(3); b.localGet(4); b.u8(OP_I32_ADD); b.i32Const(45); b.mem(OP_I32_STORE8, 0, 0);
    b.u8(OP_END);
    b.i32Const(32); b.localGet(4); b.u8(OP_I32_SUB); b.localSet(5);
    b.localGet(5); b.i32Const(5); b.u8(OP_I32_ADD); b.call(this.fnAlloc); b.localSet(6);
    b.localGet(6); b.localGet(5); b.mem(OP_I32_STORE, 2, 0);
    b.localGet(6); b.i32Const(4); b.u8(OP_I32_ADD);
    b.localGet(3); b.localGet(4); b.u8(OP_I32_ADD);
    b.localGet(5); b.call(this.fnMemcpy);
    b.localGet(6);
    let locals: number[] = [VAL_I32, VAL_I64, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
    mod.setFuncBody(this.fnI64ToStr, locals, b);
  }

  emitBoolToStr(mod: ref<WasmModule>): void {
    let b: ByteBuf = new ByteBuf();
    b.localGet(0);
    b.u8(OP_IF); b.u8(VAL_I32);
      b.i32Const(this.strTruePtr);
    b.u8(OP_ELSE);
      b.i32Const(this.strFalsePtr);
    b.u8(OP_END);
    let locals: number[] = [];
    mod.setFuncBody(this.fnBoolToStr, locals, b);
  }

  emitPrintHelpers(mod: ref<WasmModule>): void {
    let b1: ByteBuf = new ByteBuf();
    b1.localGet(0); b1.u8(OP_I32_EQZ); b1.u8(OP_IF); b1.u8(BLOCK_VOID); b1.u8(OP_RETURN); b1.u8(OP_END);
    b1.localGet(0); b1.i32Const(4); b1.u8(OP_I32_ADD);
    b1.localGet(0); b1.mem(OP_I32_LOAD, 2, 0);
    b1.call(this.impPrintStr);
    let noLocals: number[] = [];
    mod.setFuncBody(this.fnPrintStrObj, noLocals, b1);

    let b2: ByteBuf = new ByteBuf();
    b2.localGet(0); b2.u8(OP_I32_EQZ); b2.u8(OP_IF); b2.u8(BLOCK_VOID); b2.u8(OP_RETURN); b2.u8(OP_END);
    b2.localGet(0); b2.i32Const(4); b2.u8(OP_I32_ADD);
    b2.localGet(0); b2.mem(OP_I32_LOAD, 2, 0);
    b2.call(this.impEprintStr);
    mod.setFuncBody(this.fnEprintStrObj, noLocals, b2);
  }

  // Cabecera de Array: [len: i32 en +0][cap: i32 en +4][dataPtr: i32 en +8]
  emitArrayHelpers(mod: ref<WasmModule>): void {
    // fnArrNew(cap: i32, elemSize: i32) -> i32
    {
      // locals: 2=hdr, 3=data
      let b: ByteBuf = new ByteBuf();
      b.i32Const(16); b.call(this.fnAlloc); b.localSet(2);
      b.localGet(2); b.i32Const(0); b.mem(OP_I32_STORE, 2, 0); // len = 0
      b.localGet(2); b.localGet(0); b.mem(OP_I32_STORE, 2, 4); // cap = cap
      b.localGet(0); b.i32Const(0); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(0); b.localGet(1); b.u8(OP_I32_MUL); b.call(this.fnAlloc); b.localSet(3);
      b.u8(OP_ELSE);
        b.i32Const(0); b.localSet(3);
      b.u8(OP_END);
      b.localGet(2); b.localGet(3); b.mem(OP_I32_STORE, 2, 8); // dataPtr
      b.localGet(2);
      let locals: number[] = [VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnArrNew, locals, b);
    }

    // fnArrPushSlot(arr: i32, elemSize: i32) -> addr del nuevo elemento (y len++)
    {
      // params: 0=arr, 1=elemSize; locals: 2=len, 3=cap, 4=oldData, 5=newCap, 6=newData
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(2);
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 4); b.localSet(3);
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 8); b.localSet(4);
      b.localGet(2); b.localGet(3); b.u8(OP_I32_GE_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(3); b.i32Const(4); b.u8(OP_I32_LT_S);
        b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(4); b.localSet(5);
        b.u8(OP_ELSE); b.localGet(3); b.i32Const(2); b.u8(OP_I32_MUL); b.localSet(5); b.u8(OP_END);
        b.localGet(5); b.localGet(1); b.u8(OP_I32_MUL); b.call(this.fnAlloc); b.localSet(6);
        b.localGet(2); b.i32Const(0); b.u8(OP_I32_GT_S);
        b.u8(OP_IF); b.u8(BLOCK_VOID);
          b.localGet(6); b.localGet(4); b.localGet(2); b.localGet(1); b.u8(OP_I32_MUL); b.call(this.fnMemcpy);
        b.u8(OP_END);
        b.localGet(0); b.localGet(5); b.mem(OP_I32_STORE, 2, 4);
        b.localGet(0); b.localGet(6); b.mem(OP_I32_STORE, 2, 8);
        b.localGet(6); b.localSet(4);
      b.u8(OP_END);
      // arr.len = len + 1
      b.localGet(0); b.localGet(2); b.i32Const(1); b.u8(OP_I32_ADD); b.mem(OP_I32_STORE, 2, 0);
      // return data + len * elemSize
      b.localGet(4); b.localGet(2); b.localGet(1); b.u8(OP_I32_MUL); b.u8(OP_I32_ADD);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnArrPushSlot, locals, b);
    }

    // fnArrGetAddr(arr: i32, idx: i32, elemSize: i32) -> addr del elemento (con bounds check)
    {
      // params: 0=arr, 1=idx, 2=elemSize
      let b: ByteBuf = new ByteBuf();
      b.localGet(1); b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.u8(OP_I32_GE_U);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.u8(OP_UNREACHABLE); b.u8(OP_END);
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 8);
      b.localGet(1); b.localGet(2); b.u8(OP_I32_MUL); b.u8(OP_I32_ADD);
      let noLocals: number[] = [];
      mod.setFuncBody(this.fnArrGetAddr, noLocals, b);
    }

    // fnArrClone(arr: i32, elemSize: i32) -> nuevo arr
    {
      // params: 0=arr, 1=elemSize; locals: 2=len, 3=copy, 4=newData
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.u8(OP_I32_EQZ); b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.u8(OP_RETURN); b.u8(OP_END);
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(2);
      b.localGet(2); b.localGet(1); b.call(this.fnArrNew); b.localSet(3);
      b.localGet(3); b.localGet(2); b.mem(OP_I32_STORE, 2, 0);
      b.localGet(2); b.i32Const(0); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(3); b.mem(OP_I32_LOAD, 2, 8);
        b.localGet(0); b.mem(OP_I32_LOAD, 2, 8);
        b.localGet(2); b.localGet(1); b.u8(OP_I32_MUL);
        b.call(this.fnMemcpy);
      b.u8(OP_END);
      b.localGet(3);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnArrClone, locals, b);
    }
  }

  // fnBlockClone(ptr: i32, size: i32) -> i32
  emitBlockClone(mod: ref<WasmModule>): void {
    // params: 0=ptr, 1=size; local: 2=dst
    let b: ByteBuf = new ByteBuf();
    b.localGet(0); b.u8(OP_I32_EQZ); b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.u8(OP_RETURN); b.u8(OP_END);
    b.localGet(1); b.call(this.fnAlloc); b.localSet(2);
    b.localGet(2); b.localGet(0); b.localGet(1); b.call(this.fnMemcpy);
    b.localGet(2);
    let locals: number[] = [VAL_I32];
    mod.setFuncBody(this.fnBlockClone, locals, b);
  }
}
