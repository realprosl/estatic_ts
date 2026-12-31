// Mini-runtime embebido en WebAssembly puro (allocator, strings, arrays, Map/Set y bridge mínimo con el host).
import {
  ByteBuf, WasmModule,
  VAL_I32, VAL_I64, VAL_F64, BLOCK_VOID, EXPORT_FUNC, EXPORT_MEMORY,
  OP_UNREACHABLE, OP_BLOCK, OP_LOOP, OP_IF, OP_ELSE, OP_END, OP_BR, OP_BR_IF, OP_RETURN, OP_DROP,
  OP_MEMORY_SIZE, OP_MEMORY_GROW,
  OP_I32_LOAD, OP_I32_LOAD8_U, OP_I32_STORE, OP_I32_STORE8,
  OP_I32_EQZ, OP_I32_EQ, OP_I32_NE, OP_I32_LT_S, OP_I32_LT_U, OP_I32_GT_S, OP_I32_GT_U, OP_I32_LE_S, OP_I32_GE_S, OP_I32_GE_U,
  OP_I32_ADD, OP_I32_SUB, OP_I32_MUL, OP_I32_DIV_S, OP_I32_REM_S, OP_I32_AND, OP_I32_OR, OP_I32_SHL,
  OP_I64_EQZ, OP_I64_LT_S, OP_I64_SUB, OP_I64_DIV_U, OP_I64_REM_U, OP_I32_WRAP_I64,
} from "./binary";

export class WasmRuntime {
  // Imports del host
  impPrintStr: number;
  impEprintStr: number;
  impWriteStr: number;
  impEwriteStr: number;
  impF64ToStr: number;
  impStrToF64: number;
  impMathPow: number;
  impMathRandom: number;
  impMathSin: number;
  impMathCos: number;
  impMathTan: number;
  impMathAsin: number;
  impMathAcos: number;
  impMathAtan: number;
  impMathAtan2: number;
  impMathLog: number;
  impMathLog2: number;
  impMathLog10: number;
  impMathExp: number;
  impMathCbrt: number;
  impDateNow: number;
  // Imports JSON y RegExp (Fase 4)
  impJsonParse: number;
  impJsonLastErr: number;
  impJsonKind: number;
  impJsonObjGet: number;
  impJsonObjKeys: number;
  impJsonArrGet: number;
  impJsonArrLen: number;
  impJsonAsStr: number;
  impJsonAsNum: number;
  impJsonAsBool: number;
  impJsonStringify: number;
  impJsonPretty: number;
  impRegexpCheck: number;
  impRegexpExec: number;
  impRegexpReplace: number;
  impRegexpSplit: number;
  impRegexpMatch: number;
  impRegexpMatchAll: number;
  impRegexpSearch: number;
  // Imports Promise / async-await (Fase 5)
  impPromiseNew: number;
  impPromiseResolve: number;
  impPromiseReject: number;
  impPromiseResolved: number;
  impPromiseRejected: number;
  impPromiseSleep: number;
  impPromiseAwait: number;
  impPromiseSetMain: number;
  impPromiseAll: number;
  impPromiseRace: number;
  impPromiseAny: number;
  impPromiseAllSettled: number;
  impPromiseThen: number;

  // Globales internos
  globSp: number; // shadow stack pointer
  globHp: number; // heap bump pointer
  globExcActive: number; // 1 si hay una excepción activa propagándose
  globExcVal: number; // puntero i32 al objeto Error lanzado

  // Funciones auxiliares generadas en Wasm puro
  fnAlloc: number;
  fnMemcpy: number;
  fnMemmove: number;
  fnStrConcat: number;
  fnStrEq: number;
  fnStrSlice: number;
  fnStrIndexOf: number;
  fnStrIndexOfFrom: number;
  fnStrLastIndexOf: number;
  fnStrEndsWith: number;
  fnStrTrim: number;
  fnStrCase: number;
  fnStrRepeat: number;
  fnStrPad: number;
  fnStrReplace: number;
  fnStrSplit: number;
  fnJsonEscapeStr: number;
  fnStrToF64: number;
  fnF64ToStr: number;
  fnI64ToStr: number;
  fnBoolToStr: number;
  fnPrintStrObj: number;
  fnEprintStrObj: number;
  fnWriteStrObj: number;
  fnEwriteStrObj: number;
  fnArrNew: number;
  fnArrPushSlot: number;
  fnArrGetAddr: number;
  fnArrClone: number;
  fnArrSlice: number;
  fnArrReverse: number;
  fnArrShiftLeft: number;
  fnArrUnshiftSlot: number;
  fnMapNew: number;
  fnMapEnsureCap: number;
  fnMapDeleteAt: number;
  fnMapKeysOrVals: number;
  fnBlockClone: number;

  // Tabla de literales de string en segmento Data
  stringOffsets: Map<string, number>;
  dataBytes: number[];
  dataBase: number;
  stackBottom: number;
  stackTop: number;
  strTruePtr: number;
  strFalsePtr: number;
  strEmptyPtr: number;
  strNullPtr: number;
  strUndefinedPtr: number;

  constructor() {
    this.impPrintStr = -1; this.impEprintStr = -1; this.impWriteStr = -1; this.impEwriteStr = -1;
    this.impF64ToStr = -1; this.impStrToF64 = -1;
    this.impMathPow = -1; this.impMathRandom = -1;
    this.impMathSin = -1; this.impMathCos = -1; this.impMathTan = -1;
    this.impMathAsin = -1; this.impMathAcos = -1; this.impMathAtan = -1; this.impMathAtan2 = -1;
    this.impMathLog = -1; this.impMathLog2 = -1; this.impMathLog10 = -1; this.impMathExp = -1; this.impMathCbrt = -1;
    this.impDateNow = -1;
    this.impJsonParse = -1; this.impJsonLastErr = -1; this.impJsonKind = -1;
    this.impJsonObjGet = -1; this.impJsonObjKeys = -1; this.impJsonArrGet = -1; this.impJsonArrLen = -1;
    this.impJsonAsStr = -1; this.impJsonAsNum = -1; this.impJsonAsBool = -1;
    this.impJsonStringify = -1; this.impJsonPretty = -1;
    this.impRegexpCheck = -1; this.impRegexpExec = -1; this.impRegexpReplace = -1;
    this.impRegexpSplit = -1; this.impRegexpMatch = -1; this.impRegexpMatchAll = -1; this.impRegexpSearch = -1;
    this.impPromiseNew = -1; this.impPromiseResolve = -1; this.impPromiseReject = -1;
    this.impPromiseResolved = -1; this.impPromiseRejected = -1; this.impPromiseSleep = -1;
    this.impPromiseAwait = -1; this.impPromiseSetMain = -1; this.impPromiseAll = -1;
    this.impPromiseRace = -1; this.impPromiseAny = -1; this.impPromiseAllSettled = -1; this.impPromiseThen = -1;
    this.globSp = -1; this.globHp = -1;
    this.globExcActive = -1; this.globExcVal = -1;
    this.fnAlloc = -1; this.fnMemcpy = -1; this.fnMemmove = -1;
    this.fnStrConcat = -1; this.fnStrEq = -1; this.fnStrSlice = -1;
    this.fnStrIndexOf = -1; this.fnStrIndexOfFrom = -1; this.fnStrLastIndexOf = -1; this.fnStrEndsWith = -1;
    this.fnStrTrim = -1; this.fnStrCase = -1; this.fnStrRepeat = -1; this.fnStrPad = -1;
    this.fnStrReplace = -1; this.fnStrSplit = -1; this.fnJsonEscapeStr = -1; this.fnStrToF64 = -1;
    this.fnF64ToStr = -1; this.fnI64ToStr = -1; this.fnBoolToStr = -1;
    this.fnPrintStrObj = -1; this.fnEprintStrObj = -1; this.fnWriteStrObj = -1; this.fnEwriteStrObj = -1;
    this.fnArrNew = -1; this.fnArrPushSlot = -1; this.fnArrGetAddr = -1; this.fnArrClone = -1;
    this.fnArrSlice = -1; this.fnArrReverse = -1; this.fnArrShiftLeft = -1; this.fnArrUnshiftSlot = -1;
    this.fnMapNew = -1; this.fnMapEnsureCap = -1; this.fnMapDeleteAt = -1; this.fnMapKeysOrVals = -1;
    this.fnBlockClone = -1;
    this.stringOffsets = new Map<string, number>();
    this.dataBytes = [];
    this.stackBottom = 16; // 0..15 reservado (null)
    this.stackTop = 1048576; // 1 MiB de shadow stack debajo de .data
    this.dataBase = this.stackTop + 16;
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
    let pI32: number[] = [VAL_I32];
    let pI32x2: number[] = [VAL_I32, VAL_I32];
    let pI32x3: number[] = [VAL_I32, VAL_I32, VAL_I32];
    let pI32x4: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32];
    let pI32x5: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
    let pI32F64I32: number[] = [VAL_I32, VAL_F64, VAL_I32];
    let pNone: number[] = [];
    let pF64I32: number[] = [VAL_F64, VAL_I32];
    let rI32: number[] = [VAL_I32];
    let pF64x2: number[] = [VAL_F64, VAL_F64];
    let pF64: number[] = [VAL_F64];
    let rF64: number[] = [VAL_F64];

    this.impPrintStr = mod.addImportFunc("env", "print_str", pI32x2, pNone);
    this.impEprintStr = mod.addImportFunc("env", "eprint_str", pI32x2, pNone);
    this.impWriteStr = mod.addImportFunc("env", "write_str", pI32x2, pNone);
    this.impEwriteStr = mod.addImportFunc("env", "ewrite_str", pI32x2, pNone);
    this.impF64ToStr = mod.addImportFunc("env", "f64_to_str", pF64I32, rI32);
    this.impStrToF64 = mod.addImportFunc("env", "str_to_f64", pI32x2, rF64);
    this.impMathPow = mod.addImportFunc("env", "math_pow", pF64x2, rF64);
    this.impMathRandom = mod.addImportFunc("env", "math_random", pNone, rF64);
    this.impMathSin = mod.addImportFunc("env", "math_sin", pF64, rF64);
    this.impMathCos = mod.addImportFunc("env", "math_cos", pF64, rF64);
    this.impMathTan = mod.addImportFunc("env", "math_tan", pF64, rF64);
    this.impMathAsin = mod.addImportFunc("env", "math_asin", pF64, rF64);
    this.impMathAcos = mod.addImportFunc("env", "math_acos", pF64, rF64);
    this.impMathAtan = mod.addImportFunc("env", "math_atan", pF64, rF64);
    this.impMathAtan2 = mod.addImportFunc("env", "math_atan2", pF64x2, rF64);
    this.impMathLog = mod.addImportFunc("env", "math_log", pF64, rF64);
    this.impMathLog2 = mod.addImportFunc("env", "math_log2", pF64, rF64);
    this.impMathLog10 = mod.addImportFunc("env", "math_log10", pF64, rF64);
    this.impMathExp = mod.addImportFunc("env", "math_exp", pF64, rF64);
    this.impMathCbrt = mod.addImportFunc("env", "math_cbrt", pF64, rF64);
    this.impDateNow = mod.addImportFunc("env", "date_now", pNone, rF64);
    this.impJsonParse = mod.addImportFunc("env", "json_parse", pI32, rI32);
    this.impJsonLastErr = mod.addImportFunc("env", "json_last_err", pNone, rI32);
    this.impJsonKind = mod.addImportFunc("env", "json_kind", pI32, rI32);
    this.impJsonObjGet = mod.addImportFunc("env", "json_obj_get", pI32x2, rI32);
    this.impJsonObjKeys = mod.addImportFunc("env", "json_obj_keys", pI32, rI32);
    this.impJsonArrGet = mod.addImportFunc("env", "json_arr_get", pI32x2, rI32);
    this.impJsonArrLen = mod.addImportFunc("env", "json_arr_len", pI32, rI32);
    this.impJsonAsStr = mod.addImportFunc("env", "json_as_str", pI32, rI32);
    this.impJsonAsNum = mod.addImportFunc("env", "json_as_num", pI32, rF64);
    this.impJsonAsBool = mod.addImportFunc("env", "json_as_bool", pI32, rI32);
    this.impJsonStringify = mod.addImportFunc("env", "json_stringify", pI32, rI32);
    this.impJsonPretty = mod.addImportFunc("env", "json_pretty", pI32F64I32, rI32);
    this.impRegexpCheck = mod.addImportFunc("env", "regexp_check", pI32x2, pNone);
    this.impRegexpExec = mod.addImportFunc("env", "regexp_exec", pI32x4, rI32);
    this.impRegexpReplace = mod.addImportFunc("env", "regexp_replace", pI32x5, rI32);
    this.impRegexpSplit = mod.addImportFunc("env", "regexp_split", pI32x3, rI32);
    this.impRegexpMatch = mod.addImportFunc("env", "regexp_match", pI32x3, rI32);
    this.impRegexpMatchAll = mod.addImportFunc("env", "regexp_match_all", pI32x3, rI32);
    this.impRegexpSearch = mod.addImportFunc("env", "regexp_search", pI32x3, rF64);
    this.impPromiseNew = mod.addImportFunc("env", "promise_new", pNone, rI32);
    this.impPromiseResolve = mod.addImportFunc("env", "promise_resolve", pI32x2, pNone);
    this.impPromiseReject = mod.addImportFunc("env", "promise_reject", pI32x2, pNone);
    this.impPromiseResolved = mod.addImportFunc("env", "promise_resolved", pI32, rI32);
    this.impPromiseRejected = mod.addImportFunc("env", "promise_rejected", pI32, rI32);
    this.impPromiseSleep = mod.addImportFunc("env", "promise_sleep", pF64, rI32);
    this.impPromiseAwait = mod.addImportFunc("env", "promise_await", pI32x3, pNone);
    this.impPromiseSetMain = mod.addImportFunc("env", "promise_set_main", pI32, pNone);
    this.impPromiseAll = mod.addImportFunc("env", "promise_all", pI32x2, rI32);
    this.impPromiseRace = mod.addImportFunc("env", "promise_race", pI32, rI32);
    this.impPromiseAny = mod.addImportFunc("env", "promise_any", pI32, rI32);
    this.impPromiseAllSettled = mod.addImportFunc("env", "promise_all_settled", pI32x2, rI32);
    this.impPromiseThen = mod.addImportFunc("env", "promise_then", pI32x5, rI32);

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
    let p4: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32];
    let r0: number[] = [];
    let r1: number[] = [VAL_I32];
    let rF64: number[] = [VAL_F64];
    let pF64: number[] = [VAL_F64];
    let pI64: number[] = [VAL_I64];

    this.fnAlloc = mod.reserveFunc(p1, r1);
    this.fnMemcpy = mod.reserveFunc(p3, r0);
    this.fnMemmove = mod.reserveFunc(p3, r0);
    this.fnStrConcat = mod.reserveFunc(p2, r1);
    this.fnStrEq = mod.reserveFunc(p2, r1);
    this.fnStrSlice = mod.reserveFunc(p3, r1);
    this.fnStrIndexOf = mod.reserveFunc(p2, r1);
    this.fnStrIndexOfFrom = mod.reserveFunc(p3, r1);
    this.fnStrLastIndexOf = mod.reserveFunc(p2, r1);
    this.fnStrEndsWith = mod.reserveFunc(p2, r1);
    this.fnStrTrim = mod.reserveFunc(p2, r1);
    this.fnStrCase = mod.reserveFunc(p2, r1);
    this.fnStrRepeat = mod.reserveFunc(p2, r1);
    this.fnStrPad = mod.reserveFunc(p4, r1);
    this.fnStrReplace = mod.reserveFunc(p4, r1);
    this.fnStrSplit = mod.reserveFunc(p2, r1);
    this.fnJsonEscapeStr = mod.reserveFunc(p1, r1);
    this.fnStrToF64 = mod.reserveFunc(p1, rF64);
    this.fnF64ToStr = mod.reserveFunc(pF64, r1);
    this.fnI64ToStr = mod.reserveFunc(pI64, r1);
    this.fnBoolToStr = mod.reserveFunc(p1, r1);
    this.fnPrintStrObj = mod.reserveFunc(p1, r0);
    this.fnEprintStrObj = mod.reserveFunc(p1, r0);
    this.fnWriteStrObj = mod.reserveFunc(p1, r0);
    this.fnEwriteStrObj = mod.reserveFunc(p1, r0);
    this.fnArrNew = mod.reserveFunc(p2, r1);
    this.fnArrPushSlot = mod.reserveFunc(p2, r1);
    this.fnArrGetAddr = mod.reserveFunc(p3, r1);
    this.fnArrClone = mod.reserveFunc(p2, r1);
    this.fnArrSlice = mod.reserveFunc(p4, r1);
    this.fnArrReverse = mod.reserveFunc(p2, r1);
    this.fnArrShiftLeft = mod.reserveFunc(p2, r0);
    this.fnArrUnshiftSlot = mod.reserveFunc(p2, r1);
    this.fnMapNew = mod.reserveFunc(p3, r1);
    this.fnMapEnsureCap = mod.reserveFunc(p3, r0);
    this.fnMapDeleteAt = mod.reserveFunc(p4, r0);
    this.fnMapKeysOrVals = mod.reserveFunc(p3, r1);
    this.fnBlockClone = mod.reserveFunc(p2, r1);

    this.globSp = mod.addGlobalI32(true, 65536);
    this.globHp = mod.addGlobalI32(true, 65536);
    this.globExcActive = mod.addGlobalI32(true, 0);
    this.globExcVal = mod.addGlobalI32(true, 0);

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
    // Shadow stack (1 MiB) vive debajo de .data; el heap empieza alineado justo encima de .data.
    const heapBase: number = dataEnd + ((16 - (dataEnd % 16)) % 16);
    const neededPages: number = Math.floor((heapBase + 65535) / 65536) + 2;
    if (neededPages > mod.memoryInitialPages) mod.memoryInitialPages = neededPages;

    mod.setGlobalI32(this.globSp, this.stackTop);
    mod.setGlobalI32(this.globHp, heapBase);

    this.emitAlloc(mod);
    this.emitMemcpy(mod);
    this.emitMemmove(mod);
    this.emitStrConcat(mod);
    this.emitStrEq(mod);
    this.emitStrSlice(mod);
    this.emitStrIndexOf(mod);
    this.emitStrExtras(mod);
    this.emitF64ToStr(mod);
    this.emitI64ToStr(mod);
    this.emitBoolToStr(mod);
    this.emitPrintHelpers(mod);
    this.emitArrayHelpers(mod);
    this.emitMapHelpers(mod);
    this.emitBlockClone(mod);
  }

  // $alloc(size: i32) -> i32
  emitAlloc(mod: ref<WasmModule>): void {
    // params: 0=size; locals: 1=ptr, 2=end, 3=curBytes
    let body: ByteBuf = new ByteBuf();
    // Rechazar tamaños negativos o cercanos al overflow de alineación (evita wrap-around 32-bit)
    body.localGet(0); body.i32Const(0); body.u8(OP_I32_LT_S);
    body.u8(OP_IF); body.u8(BLOCK_VOID);
      body.u8(OP_UNREACHABLE);
    body.u8(OP_END);
    body.localGet(0); body.i32Const(0x7ffffff0); body.u8(OP_I32_GT_U);
    body.u8(OP_IF); body.u8(BLOCK_VOID);
      body.u8(OP_UNREACHABLE);
    body.u8(OP_END);
    body.localGet(0); body.i32Const(1); body.u8(OP_I32_LT_S);
    body.u8(OP_IF); body.u8(BLOCK_VOID);
      body.i32Const(8); body.localSet(0);
    body.u8(OP_END);
    body.localGet(0); body.i32Const(7); body.u8(OP_I32_ADD); body.i32Const(-8); body.u8(OP_I32_AND); body.localSet(0);

    // ptr = $hp; end = ptr + size (con comprobación de overflow unsigned)
    body.globalGet(this.globHp); body.localTee(1);
    body.localGet(0); body.u8(OP_I32_ADD); body.localSet(2);
    body.localGet(2); body.localGet(1); body.u8(OP_I32_LT_U);
    body.u8(OP_IF); body.u8(BLOCK_VOID);
      body.u8(OP_UNREACHABLE);
    body.u8(OP_END);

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

  // $memmove(dst: i32, src: i32, len: i32) - seguro con solapamiento
  emitMemmove(mod: ref<WasmModule>): void {
    // params: 0=dst, 1=src, 2=len; local: 3=i
    let b: ByteBuf = new ByteBuf();
    b.localGet(2); b.i32Const(1); b.u8(OP_I32_LT_S);
    b.u8(OP_IF); b.u8(BLOCK_VOID); b.u8(OP_RETURN); b.u8(OP_END);
    b.localGet(0); b.localGet(1); b.u8(OP_I32_LT_U);
    b.u8(OP_IF); b.u8(BLOCK_VOID);
      b.localGet(0); b.localGet(1); b.localGet(2); b.call(this.fnMemcpy);
    b.u8(OP_ELSE);
      b.localGet(2); b.localSet(3);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(3); b.u8(OP_I32_EQZ); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(3); b.i32Const(1); b.u8(OP_I32_SUB); b.localSet(3);
          b.localGet(0); b.localGet(3); b.u8(OP_I32_ADD);
          b.localGet(1); b.localGet(3); b.u8(OP_I32_ADD);
          b.mem(OP_I32_LOAD8_U, 0, 0);
          b.mem(OP_I32_STORE8, 0, 0);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
    b.u8(OP_END);
    let locals: number[] = [VAL_I32];
    mod.setFuncBody(this.fnMemmove, locals, b);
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

  // $str_indexof_from(s: i32, needle: i32, from: i32) -> i32 y $str_indexof(s, needle) -> i32
  emitStrIndexOf(mod: ref<WasmModule>): void {
    // fnStrIndexOfFrom: params: 0=s, 1=needle, 2=from; locals: 3=lenS, 4=lenN, 5=i, 6=j, 7=ok
    {
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(3);
      b.localGet(1); b.mem(OP_I32_LOAD, 2, 0); b.localSet(4);
      // clamp from >= 0
      b.localGet(2); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(2); b.u8(OP_END);
      // if lenN == 0 return from <= lenS ? from : lenS
      b.localGet(4); b.u8(OP_I32_EQZ);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(2); b.localGet(3); b.u8(OP_I32_GT_S);
        b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(3); b.u8(OP_RETURN); b.u8(OP_END);
        b.localGet(2); b.u8(OP_RETURN);
      b.u8(OP_END);
      b.localGet(4); b.localGet(3); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(-1); b.u8(OP_RETURN); b.u8(OP_END);
      b.localGet(2); b.localSet(5);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(5); b.localGet(3); b.localGet(4); b.u8(OP_I32_SUB); b.u8(OP_I32_GT_S); b.u8(OP_BR_IF); b.u32(1);
          b.i32Const(0); b.localSet(6);
          b.i32Const(1); b.localSet(7);
          b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
            b.u8(OP_LOOP); b.u8(BLOCK_VOID);
              b.localGet(6); b.localGet(4); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
              b.localGet(0); b.localGet(5); b.u8(OP_I32_ADD); b.localGet(6); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
              b.localGet(1); b.localGet(6); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
              b.u8(OP_I32_NE);
              b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(7); b.u8(OP_BR); b.u32(2); b.u8(OP_END);
              b.localGet(6); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(6);
              b.u8(OP_BR); b.u32(0);
            b.u8(OP_END);
          b.u8(OP_END);
          b.localGet(7); b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(5); b.u8(OP_RETURN); b.u8(OP_END);
          b.localGet(5); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(5);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.i32Const(-1);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnStrIndexOfFrom, locals, b);
    }
    // fnStrIndexOf(s, needle) -> fnStrIndexOfFrom(s, needle, 0)
    {
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.localGet(1); b.i32Const(0); b.call(this.fnStrIndexOfFrom);
      let noLocals: number[] = [];
      mod.setFuncBody(this.fnStrIndexOf, noLocals, b);
    }
  }

  emitStrExtras(mod: ref<WasmModule>): void {
    // fnStrLastIndexOf(s: i32, needle: i32) -> i32
    {
      // params: 0=s, 1=needle; locals: 2=lenS, 3=lenN, 4=i, 5=j, 6=ok
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(2);
      b.localGet(1); b.mem(OP_I32_LOAD, 2, 0); b.localTee(3);
      b.u8(OP_I32_EQZ); b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(2); b.u8(OP_RETURN); b.u8(OP_END);
      b.localGet(3); b.localGet(2); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(-1); b.u8(OP_RETURN); b.u8(OP_END);
      b.localGet(2); b.localGet(3); b.u8(OP_I32_SUB); b.localSet(4);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(4); b.i32Const(0); b.u8(OP_I32_LT_S); b.u8(OP_BR_IF); b.u32(1);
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
          b.localGet(4); b.i32Const(1); b.u8(OP_I32_SUB); b.localSet(4);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.i32Const(-1);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnStrLastIndexOf, locals, b);
    }

    // fnStrEndsWith(s: i32, suffix: i32) -> i32 (0 o 1)
    {
      // params: 0=s, 1=suffix; locals: 2=lenS, 3=lenN, 4=off, 5=i
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(2);
      b.localGet(1); b.mem(OP_I32_LOAD, 2, 0); b.localSet(3);
      b.localGet(3); b.localGet(2); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.u8(OP_RETURN); b.u8(OP_END);
      b.localGet(2); b.localGet(3); b.u8(OP_I32_SUB); b.localSet(4);
      b.i32Const(0); b.localSet(5);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(5); b.localGet(3); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(0); b.localGet(4); b.u8(OP_I32_ADD); b.localGet(5); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
          b.localGet(1); b.localGet(5); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
          b.u8(OP_I32_NE);
          b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.u8(OP_RETURN); b.u8(OP_END);
          b.localGet(5); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(5);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.i32Const(1);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnStrEndsWith, locals, b);
    }

    // fnStrTrim(s: i32, mode: i32) -> i32  (mode: 1=start, 2=end, 3=both)
    {
      // params: 0=s, 1=mode; locals: 2=start, 3=end, 4=ch
      let b: ByteBuf = new ByteBuf();
      b.i32Const(0); b.localSet(2);
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(3);
      // trimStart si (mode & 1) != 0
      b.localGet(1); b.i32Const(1); b.u8(OP_I32_AND);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
          b.u8(OP_LOOP); b.u8(BLOCK_VOID);
            b.localGet(2); b.localGet(3); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
            b.localGet(0); b.localGet(2); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4); b.localSet(4);
            // espacio ASCII: ch == 32 || (ch >= 9 && ch <= 13)
            b.localGet(4); b.i32Const(32); b.u8(OP_I32_EQ);
            b.localGet(4); b.i32Const(9); b.u8(OP_I32_GE_S); b.localGet(4); b.i32Const(13); b.u8(OP_I32_LE_S); b.u8(OP_I32_AND);
            b.u8(OP_I32_OR); b.u8(OP_I32_EQZ); b.u8(OP_BR_IF); b.u32(1);
            b.localGet(2); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(2);
            b.u8(OP_BR); b.u32(0);
          b.u8(OP_END);
        b.u8(OP_END);
      b.u8(OP_END);
      // trimEnd si (mode & 2) != 0
      b.localGet(1); b.i32Const(2); b.u8(OP_I32_AND);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
          b.u8(OP_LOOP); b.u8(BLOCK_VOID);
            b.localGet(3); b.localGet(2); b.u8(OP_I32_LE_S); b.u8(OP_BR_IF); b.u32(1);
            b.localGet(0); b.localGet(3); b.i32Const(1); b.u8(OP_I32_SUB); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4); b.localSet(4);
            b.localGet(4); b.i32Const(32); b.u8(OP_I32_EQ);
            b.localGet(4); b.i32Const(9); b.u8(OP_I32_GE_S); b.localGet(4); b.i32Const(13); b.u8(OP_I32_LE_S); b.u8(OP_I32_AND);
            b.u8(OP_I32_OR); b.u8(OP_I32_EQZ); b.u8(OP_BR_IF); b.u32(1);
            b.localGet(3); b.i32Const(1); b.u8(OP_I32_SUB); b.localSet(3);
            b.u8(OP_BR); b.u32(0);
          b.u8(OP_END);
        b.u8(OP_END);
      b.u8(OP_END);
      b.localGet(0); b.localGet(2); b.localGet(3); b.call(this.fnStrSlice);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnStrTrim, locals, b);
    }

    // fnStrCase(s: i32, toUpper: i32) -> i32
    {
      // params: 0=s, 1=toUpper; locals: 2=len, 3=out, 4=i, 5=ch
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localTee(2);
      b.i32Const(5); b.u8(OP_I32_ADD); b.call(this.fnAlloc); b.localSet(3);
      b.localGet(3); b.localGet(2); b.mem(OP_I32_STORE, 2, 0);
      b.i32Const(0); b.localSet(4);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(4); b.localGet(2); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(0); b.localGet(4); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4); b.localSet(5);
          b.localGet(1);
          b.u8(OP_IF); b.u8(BLOCK_VOID);
            // a..z (97..122) -> -32
            b.localGet(5); b.i32Const(97); b.u8(OP_I32_GE_S); b.localGet(5); b.i32Const(122); b.u8(OP_I32_LE_S); b.u8(OP_I32_AND);
            b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(5); b.i32Const(32); b.u8(OP_I32_SUB); b.localSet(5); b.u8(OP_END);
          b.u8(OP_ELSE);
            // A..Z (65..90) -> +32
            b.localGet(5); b.i32Const(65); b.u8(OP_I32_GE_S); b.localGet(5); b.i32Const(90); b.u8(OP_I32_LE_S); b.u8(OP_I32_AND);
            b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(5); b.i32Const(32); b.u8(OP_I32_ADD); b.localSet(5); b.u8(OP_END);
          b.u8(OP_END);
          b.localGet(3); b.localGet(4); b.u8(OP_I32_ADD); b.localGet(5); b.mem(OP_I32_STORE8, 0, 4);
          b.localGet(4); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(4);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.localGet(3);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnStrCase, locals, b);
    }

    // fnStrRepeat(s: i32, count: i32) -> i32
    {
      // params: 0=s, 1=count; locals: 2=len, 3=total, 4=out, 5=i
      let b: ByteBuf = new ByteBuf();
      b.localGet(1); b.i32Const(1); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(this.strEmptyPtr); b.u8(OP_RETURN); b.u8(OP_END);
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localTee(2);
      b.u8(OP_I32_EQZ); b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(this.strEmptyPtr); b.u8(OP_RETURN); b.u8(OP_END);
      b.localGet(1); b.i32Const(0x7ffffff0); b.localGet(2); b.u8(OP_I32_DIV_S); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.u8(OP_UNREACHABLE); b.u8(OP_END);
      b.localGet(2); b.localGet(1); b.u8(OP_I32_MUL); b.localTee(3);
      b.i32Const(5); b.u8(OP_I32_ADD); b.call(this.fnAlloc); b.localSet(4);
      b.localGet(4); b.localGet(3); b.mem(OP_I32_STORE, 2, 0);
      b.i32Const(0); b.localSet(5);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(5); b.localGet(1); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(4); b.i32Const(4); b.u8(OP_I32_ADD); b.localGet(5); b.localGet(2); b.u8(OP_I32_MUL); b.u8(OP_I32_ADD);
          b.localGet(0); b.i32Const(4); b.u8(OP_I32_ADD);
          b.localGet(2); b.call(this.fnMemcpy);
          b.localGet(5); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(5);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.localGet(4);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnStrRepeat, locals, b);
    }

    // fnStrPad(s: i32, targetLen: i32, padStr: i32, isStart: i32) -> i32
    {
      // params: 0=s, 1=targetLen, 2=padStr, 3=isStart; locals: 4=lenS, 5=lenP, 6=need, 7=out, 8=i, 9=baseOff
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(4);
      b.localGet(2); b.mem(OP_I32_LOAD, 2, 0); b.localSet(5);
      b.localGet(1); b.localGet(4); b.u8(OP_I32_LE_S); b.localGet(5); b.u8(OP_I32_EQZ); b.u8(OP_I32_OR);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(0); b.u8(OP_RETURN); b.u8(OP_END);
      b.localGet(1); b.localGet(4); b.u8(OP_I32_SUB); b.localSet(6);
      b.localGet(1); b.i32Const(5); b.u8(OP_I32_ADD); b.call(this.fnAlloc); b.localSet(7);
      b.localGet(7); b.localGet(1); b.mem(OP_I32_STORE, 2, 0);
      b.localGet(3);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        // padStart: relleno en [0..need), s en [need..targetLen)
        b.i32Const(0); b.localSet(9);
        b.localGet(7); b.i32Const(4); b.u8(OP_I32_ADD); b.localGet(6); b.u8(OP_I32_ADD);
        b.localGet(0); b.i32Const(4); b.u8(OP_I32_ADD);
        b.localGet(4); b.call(this.fnMemcpy);
      b.u8(OP_ELSE);
        // padEnd: s en [0..lenS), relleno en [lenS..targetLen)
        b.localGet(4); b.localSet(9);
        b.localGet(7); b.i32Const(4); b.u8(OP_I32_ADD);
        b.localGet(0); b.i32Const(4); b.u8(OP_I32_ADD);
        b.localGet(4); b.call(this.fnMemcpy);
      b.u8(OP_END);
      b.i32Const(0); b.localSet(8);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(8); b.localGet(6); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(7); b.localGet(9); b.u8(OP_I32_ADD); b.localGet(8); b.u8(OP_I32_ADD);
          b.localGet(2); b.localGet(8); b.localGet(5); b.u8(OP_I32_REM_S); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
          b.mem(OP_I32_STORE8, 0, 4);
          b.localGet(8); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(8);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.localGet(7);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnStrPad, locals, b);
    }

    // fnStrReplace(s: i32, from: i32, to: i32, all: i32) -> i32
    {
      // params: 0=s, 1=from, 2=to, 3=all; locals: 4=lenS, 5=lenF, 6=pos, 7=found, 8=acc
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(4);
      b.localGet(1); b.mem(OP_I32_LOAD, 2, 0); b.localSet(5);
      // Si from está vacío: anteponer to (para replace) o devolver s
      b.localGet(5); b.u8(OP_I32_EQZ);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(2); b.localGet(0); b.call(this.fnStrConcat); b.u8(OP_RETURN);
      b.u8(OP_END);
      b.i32Const(0); b.localSet(6);
      b.i32Const(this.strEmptyPtr); b.localSet(8);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(0); b.localGet(1); b.localGet(6); b.call(this.fnStrIndexOfFrom); b.localTee(7);
          b.i32Const(0); b.u8(OP_I32_LT_S); b.u8(OP_BR_IF); b.u32(1);
          // acc = acc + slice(s, pos, found) + to
          b.localGet(8); b.localGet(0); b.localGet(6); b.localGet(7); b.call(this.fnStrSlice); b.call(this.fnStrConcat);
          b.localGet(2); b.call(this.fnStrConcat); b.localSet(8);
          b.localGet(7); b.localGet(5); b.u8(OP_I32_ADD); b.localSet(6);
          b.localGet(3); b.u8(OP_I32_EQZ); b.u8(OP_BR_IF); b.u32(1);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      // acc + slice(s, pos, lenS)
      b.localGet(8); b.localGet(0); b.localGet(6); b.localGet(4); b.call(this.fnStrSlice); b.call(this.fnStrConcat);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnStrReplace, locals, b);
    }

    // fnStrSplit(s: i32, sep: i32) -> i32 (string[])
    {
      // params: 0=s, 1=sep; locals: 2=lenS, 3=lenSep, 4=arr, 5=pos, 6=found
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(2);
      b.localGet(1); b.mem(OP_I32_LOAD, 2, 0); b.localSet(3);
      b.i32Const(4); b.i32Const(4); b.call(this.fnArrNew); b.localSet(4);
      // Si sep es "" -> dividir byte a byte
      b.localGet(3); b.u8(OP_I32_EQZ);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.i32Const(0); b.localSet(5);
        b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
          b.u8(OP_LOOP); b.u8(BLOCK_VOID);
            b.localGet(5); b.localGet(2); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
            b.localGet(4); b.i32Const(4); b.call(this.fnArrPushSlot);
            b.localGet(0); b.localGet(5); b.localGet(5); b.i32Const(1); b.u8(OP_I32_ADD); b.call(this.fnStrSlice);
            b.mem(OP_I32_STORE, 2, 0);
            b.localGet(5); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(5);
            b.u8(OP_BR); b.u32(0);
          b.u8(OP_END);
        b.u8(OP_END);
        b.localGet(4); b.u8(OP_RETURN);
      b.u8(OP_END);
      b.i32Const(0); b.localSet(5);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(0); b.localGet(1); b.localGet(5); b.call(this.fnStrIndexOfFrom); b.localTee(6);
          b.i32Const(0); b.u8(OP_I32_LT_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(4); b.i32Const(4); b.call(this.fnArrPushSlot);
          b.localGet(0); b.localGet(5); b.localGet(6); b.call(this.fnStrSlice);
          b.mem(OP_I32_STORE, 2, 0);
          b.localGet(6); b.localGet(3); b.u8(OP_I32_ADD); b.localSet(5);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.localGet(4); b.i32Const(4); b.call(this.fnArrPushSlot);
      b.localGet(0); b.localGet(5); b.localGet(2); b.call(this.fnStrSlice);
      b.mem(OP_I32_STORE, 2, 0);
      b.localGet(4);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnStrSplit, locals, b);
    }

    // fnJsonEscapeStr(s: i32) -> i32 ("..." con escapes \", \\, \n, \r, \t)
    {
      // params: 0=s; locals: 1=len, 2=out, 3=i, 4=w, 5=ch
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(1);
      // En el peor caso cada byte se duplica + 2 comillas + 4 longitud + 1 nul
      b.localGet(1); b.i32Const(2); b.u8(OP_I32_MUL); b.i32Const(8); b.u8(OP_I32_ADD);
      b.call(this.fnAlloc); b.localSet(2);
      b.localGet(2); b.i32Const(34); b.mem(OP_I32_STORE8, 0, 4); // '"'
      b.i32Const(1); b.localSet(4); // w = 1
      b.i32Const(0); b.localSet(3); // i = 0
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(3); b.localGet(1); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(0); b.localGet(3); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4); b.localSet(5);
          b.localGet(5); b.i32Const(34); b.u8(OP_I32_EQ); b.localGet(5); b.i32Const(92); b.u8(OP_I32_EQ); b.u8(OP_I32_OR);
          b.u8(OP_IF); b.u8(BLOCK_VOID);
            b.localGet(2); b.localGet(4); b.u8(OP_I32_ADD); b.i32Const(92); b.mem(OP_I32_STORE8, 0, 4);
            b.localGet(4); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(4);
            b.localGet(2); b.localGet(4); b.u8(OP_I32_ADD); b.localGet(5); b.mem(OP_I32_STORE8, 0, 4);
            b.localGet(4); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(4);
          b.u8(OP_ELSE);
            b.localGet(5); b.i32Const(10); b.u8(OP_I32_EQ);
            b.u8(OP_IF); b.u8(BLOCK_VOID);
              b.localGet(2); b.localGet(4); b.u8(OP_I32_ADD); b.i32Const(92); b.mem(OP_I32_STORE8, 0, 4);
              b.localGet(2); b.localGet(4); b.i32Const(1); b.u8(OP_I32_ADD); b.u8(OP_I32_ADD); b.i32Const(110); b.mem(OP_I32_STORE8, 0, 4);
              b.localGet(4); b.i32Const(2); b.u8(OP_I32_ADD); b.localSet(4);
            b.u8(OP_ELSE);
              b.localGet(5); b.i32Const(13); b.u8(OP_I32_EQ);
              b.u8(OP_IF); b.u8(BLOCK_VOID);
                b.localGet(2); b.localGet(4); b.u8(OP_I32_ADD); b.i32Const(92); b.mem(OP_I32_STORE8, 0, 4);
                b.localGet(2); b.localGet(4); b.i32Const(1); b.u8(OP_I32_ADD); b.u8(OP_I32_ADD); b.i32Const(114); b.mem(OP_I32_STORE8, 0, 4);
                b.localGet(4); b.i32Const(2); b.u8(OP_I32_ADD); b.localSet(4);
              b.u8(OP_ELSE);
                b.localGet(5); b.i32Const(9); b.u8(OP_I32_EQ);
                b.u8(OP_IF); b.u8(BLOCK_VOID);
                  b.localGet(2); b.localGet(4); b.u8(OP_I32_ADD); b.i32Const(92); b.mem(OP_I32_STORE8, 0, 4);
                  b.localGet(2); b.localGet(4); b.i32Const(1); b.u8(OP_I32_ADD); b.u8(OP_I32_ADD); b.i32Const(116); b.mem(OP_I32_STORE8, 0, 4);
                  b.localGet(4); b.i32Const(2); b.u8(OP_I32_ADD); b.localSet(4);
                b.u8(OP_ELSE);
                  b.localGet(2); b.localGet(4); b.u8(OP_I32_ADD); b.localGet(5); b.mem(OP_I32_STORE8, 0, 4);
                  b.localGet(4); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(4);
                b.u8(OP_END);
              b.u8(OP_END);
            b.u8(OP_END);
          b.u8(OP_END);
          b.localGet(3); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(3);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.localGet(2); b.localGet(4); b.u8(OP_I32_ADD); b.i32Const(34); b.mem(OP_I32_STORE8, 0, 4); // '"'
      b.localGet(4); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(4);
      b.localGet(2); b.localGet(4); b.mem(OP_I32_STORE, 2, 0);
      b.localGet(2);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnJsonEscapeStr, locals, b);
    }

    // fnStrToF64(s: i32) -> f64
    {
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.u8(OP_I32_EQZ);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.f64Const(0); b.u8(OP_RETURN); b.u8(OP_END);
      b.localGet(0); b.i32Const(4); b.u8(OP_I32_ADD);
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0);
      b.call(this.impStrToF64);
      let noLocals: number[] = [];
      mod.setFuncBody(this.fnStrToF64, noLocals, b);
    }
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

    let b3: ByteBuf = new ByteBuf();
    b3.localGet(0); b3.u8(OP_I32_EQZ); b3.u8(OP_IF); b3.u8(BLOCK_VOID); b3.u8(OP_RETURN); b3.u8(OP_END);
    b3.localGet(0); b3.i32Const(4); b3.u8(OP_I32_ADD);
    b3.localGet(0); b3.mem(OP_I32_LOAD, 2, 0);
    b3.call(this.impWriteStr);
    mod.setFuncBody(this.fnWriteStrObj, noLocals, b3);

    let b4: ByteBuf = new ByteBuf();
    b4.localGet(0); b4.u8(OP_I32_EQZ); b4.u8(OP_IF); b4.u8(BLOCK_VOID); b4.u8(OP_RETURN); b4.u8(OP_END);
    b4.localGet(0); b4.i32Const(4); b4.u8(OP_I32_ADD);
    b4.localGet(0); b4.mem(OP_I32_LOAD, 2, 0);
    b4.call(this.impEwriteStr);
    mod.setFuncBody(this.fnEwriteStrObj, noLocals, b4);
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
        b.localGet(1); b.i32Const(0); b.u8(OP_I32_GT_S);
        b.u8(OP_IF); b.u8(BLOCK_VOID);
          b.localGet(0); b.i32Const(0x7ffffff0); b.localGet(1); b.u8(OP_I32_DIV_S); b.u8(OP_I32_GT_S);
          b.u8(OP_IF); b.u8(BLOCK_VOID); b.u8(OP_UNREACHABLE); b.u8(OP_END);
        b.u8(OP_END);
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

    // fnArrSlice(arr: i32, start: i32, end: i32, elemSize: i32) -> nuevo arr
    {
      // params: 0=arr, 1=start, 2=end, 3=elemSize; locals: 4=len, 5=n, 6=out
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(4);
      // clamp start
      b.localGet(1); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(1); b.localGet(4); b.u8(OP_I32_ADD); b.localSet(1); b.u8(OP_END);
      b.localGet(1); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(1); b.u8(OP_END);
      b.localGet(1); b.localGet(4); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(4); b.localSet(1); b.u8(OP_END);
      // clamp end
      b.localGet(2); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(2); b.localGet(4); b.u8(OP_I32_ADD); b.localSet(2); b.u8(OP_END);
      b.localGet(2); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(2); b.u8(OP_END);
      b.localGet(2); b.localGet(4); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(4); b.localSet(2); b.u8(OP_END);
      b.localGet(2); b.localGet(1); b.u8(OP_I32_SUB); b.localTee(5);
      b.i32Const(0); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(5); b.u8(OP_END);
      b.localGet(5); b.localGet(3); b.call(this.fnArrNew); b.localSet(6);
      b.localGet(6); b.localGet(5); b.mem(OP_I32_STORE, 2, 0);
      b.localGet(5); b.i32Const(0); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(6); b.mem(OP_I32_LOAD, 2, 8);
        b.localGet(0); b.mem(OP_I32_LOAD, 2, 8); b.localGet(1); b.localGet(3); b.u8(OP_I32_MUL); b.u8(OP_I32_ADD);
        b.localGet(5); b.localGet(3); b.u8(OP_I32_MUL);
        b.call(this.fnMemcpy);
      b.u8(OP_END);
      b.localGet(6);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnArrSlice, locals, b);
    }

    // fnArrReverse(arr: i32, elemSize: i32) -> arr (in-place)
    {
      // params: 0=arr, 1=elemSize; locals: 2=len, 3=data, 4=lo, 5=hi, 6=k, 7=pA, 8=pB, 9=tmp
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(2);
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 8); b.localSet(3);
      b.i32Const(0); b.localSet(4);
      b.localGet(2); b.i32Const(1); b.u8(OP_I32_SUB); b.localSet(5);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(4); b.localGet(5); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(3); b.localGet(4); b.localGet(1); b.u8(OP_I32_MUL); b.u8(OP_I32_ADD); b.localSet(7);
          b.localGet(3); b.localGet(5); b.localGet(1); b.u8(OP_I32_MUL); b.u8(OP_I32_ADD); b.localSet(8);
          b.i32Const(0); b.localSet(6);
          b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
            b.u8(OP_LOOP); b.u8(BLOCK_VOID);
              b.localGet(6); b.localGet(1); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
              b.localGet(7); b.localGet(6); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 0); b.localSet(9);
              b.localGet(7); b.localGet(6); b.u8(OP_I32_ADD);
              b.localGet(8); b.localGet(6); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 0);
              b.mem(OP_I32_STORE8, 0, 0);
              b.localGet(8); b.localGet(6); b.u8(OP_I32_ADD); b.localGet(9); b.mem(OP_I32_STORE8, 0, 0);
              b.localGet(6); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(6);
              b.u8(OP_BR); b.u32(0);
            b.u8(OP_END);
          b.u8(OP_END);
          b.localGet(4); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(4);
          b.localGet(5); b.i32Const(1); b.u8(OP_I32_SUB); b.localSet(5);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.localGet(0);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnArrReverse, locals, b);
    }

    // fnArrShiftLeft(arr: i32, elemSize: i32) - mueve [1..len) a [0..len-1) y len--
    {
      // params: 0=arr, 1=elemSize; locals: 2=len, 3=data
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localTee(2);
      b.i32Const(1); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.u8(OP_RETURN); b.u8(OP_END);
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 8); b.localSet(3);
      b.localGet(2); b.i32Const(1); b.u8(OP_I32_SUB); b.localSet(2);
      b.localGet(2); b.i32Const(0); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(3);
        b.localGet(3); b.localGet(1); b.u8(OP_I32_ADD);
        b.localGet(2); b.localGet(1); b.u8(OP_I32_MUL);
        b.call(this.fnMemmove);
      b.u8(OP_END);
      b.localGet(0); b.localGet(2); b.mem(OP_I32_STORE, 2, 0);
      let locals: number[] = [VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnArrShiftLeft, locals, b);
    }

    // fnArrUnshiftSlot(arr: i32, elemSize: i32) -> addr del slot 0 (crece si hace falta, desplaza derecha y len++)
    {
      // params: 0=arr, 1=elemSize; locals: 2=oldLen, 3=data
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(2);
      // Reutilizar fnArrPushSlot para asegurar capacidad y hacer len++
      b.localGet(0); b.localGet(1); b.call(this.fnArrPushSlot); b.u8(OP_DROP);
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 8); b.localSet(3);
      b.localGet(2); b.i32Const(0); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(3); b.localGet(1); b.u8(OP_I32_ADD);
        b.localGet(3);
        b.localGet(2); b.localGet(1); b.u8(OP_I32_MUL);
        b.call(this.fnMemmove);
      b.u8(OP_END);
      b.localGet(3);
      let locals: number[] = [VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnArrUnshiftSlot, locals, b);
    }
  }

  // Cabecera de Map/Set: [count: i32 en +0][cap: i32 en +4][keysData: i32 en +8][valsData: i32 en +12]
  emitMapHelpers(mod: ref<WasmModule>): void {
    // fnMapNew(cap: i32, keySz: i32, valSz: i32) -> i32
    {
      // params: 0=cap, 1=keySz, 2=valSz; locals: 3=hdr
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.i32Const(4); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(4); b.localSet(0); b.u8(OP_END);
      b.i32Const(16); b.call(this.fnAlloc); b.localSet(3);
      b.localGet(3); b.i32Const(0); b.mem(OP_I32_STORE, 2, 0);
      b.localGet(3); b.localGet(0); b.mem(OP_I32_STORE, 2, 4);
      b.localGet(1); b.i32Const(0); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(0); b.i32Const(0x7ffffff0); b.localGet(1); b.u8(OP_I32_DIV_S); b.u8(OP_I32_GT_S);
        b.u8(OP_IF); b.u8(BLOCK_VOID); b.u8(OP_UNREACHABLE); b.u8(OP_END);
      b.u8(OP_END);
      b.localGet(3); b.localGet(0); b.localGet(1); b.u8(OP_I32_MUL); b.call(this.fnAlloc); b.mem(OP_I32_STORE, 2, 8);
      b.localGet(2); b.i32Const(0); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(0); b.i32Const(0x7ffffff0); b.localGet(2); b.u8(OP_I32_DIV_S); b.u8(OP_I32_GT_S);
        b.u8(OP_IF); b.u8(BLOCK_VOID); b.u8(OP_UNREACHABLE); b.u8(OP_END);
        b.localGet(3); b.localGet(0); b.localGet(2); b.u8(OP_I32_MUL); b.call(this.fnAlloc); b.mem(OP_I32_STORE, 2, 12);
      b.u8(OP_ELSE);
        b.localGet(3); b.i32Const(0); b.mem(OP_I32_STORE, 2, 12);
      b.u8(OP_END);
      b.localGet(3);
      let locals: number[] = [VAL_I32];
      mod.setFuncBody(this.fnMapNew, locals, b);
    }

    // fnMapEnsureCap(m: i32, keySz: i32, valSz: i32)
    {
      // params: 0=m, 1=keySz, 2=valSz; locals: 3=count, 4=cap, 5=newCap, 6=newKeys, 7=newVals
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(3);
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 4); b.localSet(4);
      b.localGet(3); b.localGet(4); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.u8(OP_RETURN); b.u8(OP_END);
      b.localGet(4); b.i32Const(4); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(4); b.localSet(5);
      b.u8(OP_ELSE); b.localGet(4); b.i32Const(2); b.u8(OP_I32_MUL); b.localSet(5); b.u8(OP_END);
      // Crecer keysData
      b.localGet(5); b.localGet(1); b.u8(OP_I32_MUL); b.call(this.fnAlloc); b.localSet(6);
      b.localGet(3); b.i32Const(0); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(6); b.localGet(0); b.mem(OP_I32_LOAD, 2, 8);
        b.localGet(3); b.localGet(1); b.u8(OP_I32_MUL); b.call(this.fnMemcpy);
      b.u8(OP_END);
      b.localGet(0); b.localGet(6); b.mem(OP_I32_STORE, 2, 8);
      // Crecer valsData si valSz > 0
      b.localGet(2); b.i32Const(0); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(5); b.localGet(2); b.u8(OP_I32_MUL); b.call(this.fnAlloc); b.localSet(7);
        b.localGet(3); b.i32Const(0); b.u8(OP_I32_GT_S);
        b.u8(OP_IF); b.u8(BLOCK_VOID);
          b.localGet(7); b.localGet(0); b.mem(OP_I32_LOAD, 2, 12);
          b.localGet(3); b.localGet(2); b.u8(OP_I32_MUL); b.call(this.fnMemcpy);
        b.u8(OP_END);
        b.localGet(0); b.localGet(7); b.mem(OP_I32_STORE, 2, 12);
      b.u8(OP_END);
      b.localGet(0); b.localGet(5); b.mem(OP_I32_STORE, 2, 4);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnMapEnsureCap, locals, b);
    }

    // fnMapDeleteAt(m: i32, idx: i32, keySz: i32, valSz: i32)
    {
      // params: 0=m, 1=idx, 2=keySz, 3=valSz; locals: 4=count, 5=tail, 6=base
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(4);
      b.localGet(4); b.localGet(1); b.u8(OP_I32_SUB); b.i32Const(1); b.u8(OP_I32_SUB); b.localSet(5);
      b.localGet(5); b.i32Const(0); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(0); b.mem(OP_I32_LOAD, 2, 8); b.localSet(6);
        b.localGet(6); b.localGet(1); b.localGet(2); b.u8(OP_I32_MUL); b.u8(OP_I32_ADD);
        b.localGet(6); b.localGet(1); b.i32Const(1); b.u8(OP_I32_ADD); b.localGet(2); b.u8(OP_I32_MUL); b.u8(OP_I32_ADD);
        b.localGet(5); b.localGet(2); b.u8(OP_I32_MUL);
        b.call(this.fnMemmove);
        b.localGet(3); b.i32Const(0); b.u8(OP_I32_GT_S);
        b.u8(OP_IF); b.u8(BLOCK_VOID);
          b.localGet(0); b.mem(OP_I32_LOAD, 2, 12); b.localSet(6);
          b.localGet(6); b.localGet(1); b.localGet(3); b.u8(OP_I32_MUL); b.u8(OP_I32_ADD);
          b.localGet(6); b.localGet(1); b.i32Const(1); b.u8(OP_I32_ADD); b.localGet(3); b.u8(OP_I32_MUL); b.u8(OP_I32_ADD);
          b.localGet(5); b.localGet(3); b.u8(OP_I32_MUL);
          b.call(this.fnMemmove);
        b.u8(OP_END);
      b.u8(OP_END);
      b.localGet(0); b.localGet(4); b.i32Const(1); b.u8(OP_I32_SUB); b.mem(OP_I32_STORE, 2, 0);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnMapDeleteAt, locals, b);
    }

    // fnMapKeysOrVals(m: i32, elemSz: i32, isVals: i32) -> Array
    {
      // params: 0=m, 1=elemSz, 2=isVals; locals: 3=count, 4=arr, 5=srcData
      let b: ByteBuf = new ByteBuf();
      b.localGet(0); b.mem(OP_I32_LOAD, 2, 0); b.localSet(3);
      b.localGet(3); b.localGet(1); b.call(this.fnArrNew); b.localSet(4);
      b.localGet(4); b.localGet(3); b.mem(OP_I32_STORE, 2, 0);
      b.localGet(3); b.i32Const(0); b.u8(OP_I32_GT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(2);
        b.u8(OP_IF); b.u8(VAL_I32);
          b.localGet(0); b.mem(OP_I32_LOAD, 2, 12);
        b.u8(OP_ELSE);
          b.localGet(0); b.mem(OP_I32_LOAD, 2, 8);
        b.u8(OP_END);
        b.localSet(5);
        b.localGet(4); b.mem(OP_I32_LOAD, 2, 8);
        b.localGet(5);
        b.localGet(3); b.localGet(1); b.u8(OP_I32_MUL);
        b.call(this.fnMemcpy);
      b.u8(OP_END);
      b.localGet(4);
      let locals: number[] = [VAL_I32, VAL_I32, VAL_I32];
      mod.setFuncBody(this.fnMapKeysOrVals, locals, b);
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
