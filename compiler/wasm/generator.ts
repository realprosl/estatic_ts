// Generador nativo directo IR (ets-ir-2) -> WebAssembly 1.0 + wrapper JS (.mjs).
import {
  IrProject, IrFunction, IrBlock, IrInstruction, IrPlace, IrType, IrIssue, IrSource, IrRuntimeContract,
} from "../ir/model";
import {
  ByteBuf, WasmModule,
  VAL_I32, VAL_I64, VAL_F32, VAL_F64, BLOCK_VOID, EXPORT_FUNC,
  OP_UNREACHABLE, OP_NOP, OP_BLOCK, OP_LOOP, OP_IF, OP_ELSE, OP_END, OP_BR, OP_BR_IF, OP_BR_TABLE, OP_RETURN, OP_CALL, OP_CALL_INDIRECT,
  OP_DROP, OP_SELECT,
  OP_I32_LOAD, OP_I32_STORE, OP_I32_LOAD8_U, OP_I32_STORE8,
  OP_I32_EQZ, OP_I32_EQ, OP_I32_NE, OP_I32_LT_S, OP_I32_LT_U, OP_I32_GT_S, OP_I32_GT_U, OP_I32_LE_S, OP_I32_LE_U, OP_I32_GE_S, OP_I32_GE_U,
  OP_I64_EQZ, OP_I64_EQ, OP_I64_NE, OP_I64_LT_S, OP_I64_LT_U, OP_I64_GT_S, OP_I64_GT_U, OP_I64_LE_S, OP_I64_LE_U, OP_I64_GE_S, OP_I64_GE_U,
  OP_F32_EQ, OP_F32_NE, OP_F32_LT, OP_F32_GT, OP_F32_LE, OP_F32_GE,
  OP_F64_EQ, OP_F64_NE, OP_F64_LT, OP_F64_GT, OP_F64_LE, OP_F64_GE,
  OP_I32_ADD, OP_I32_SUB, OP_I32_MUL, OP_I32_DIV_S, OP_I32_DIV_U, OP_I32_REM_S, OP_I32_REM_U, OP_I32_AND, OP_I32_OR, OP_I32_XOR, OP_I32_SHL, OP_I32_SHR_S, OP_I32_SHR_U,
  OP_I64_ADD, OP_I64_SUB, OP_I64_MUL, OP_I64_DIV_S, OP_I64_DIV_U, OP_I64_REM_S, OP_I64_REM_U, OP_I64_AND, OP_I64_OR, OP_I64_XOR, OP_I64_SHL, OP_I64_SHR_S, OP_I64_SHR_U,
  OP_F32_ABS, OP_F32_NEG, OP_F32_CEIL, OP_F32_FLOOR, OP_F32_TRUNC, OP_F32_NEAREST, OP_F32_SQRT, OP_F32_ADD, OP_F32_SUB, OP_F32_MUL, OP_F32_DIV, OP_F32_MIN, OP_F32_MAX,
  OP_F64_ABS, OP_F64_NEG, OP_F64_CEIL, OP_F64_FLOOR, OP_F64_TRUNC, OP_F64_NEAREST, OP_F64_SQRT, OP_F64_ADD, OP_F64_SUB, OP_F64_MUL, OP_F64_DIV, OP_F64_MIN, OP_F64_MAX,
  OP_I32_WRAP_I64, OP_I32_TRUNC_F32_S, OP_I32_TRUNC_F32_U, OP_I32_TRUNC_F64_S, OP_I32_TRUNC_F64_U,
  OP_I64_EXTEND_I32_S, OP_I64_EXTEND_I32_U, OP_I64_TRUNC_F32_S, OP_I64_TRUNC_F32_U, OP_I64_TRUNC_F64_S, OP_I64_TRUNC_F64_U,
  OP_F32_CONVERT_I32_S, OP_F32_CONVERT_I32_U, OP_F32_CONVERT_I64_S, OP_F32_CONVERT_I64_U, OP_F32_DEMOTE_F64,
  OP_F64_CONVERT_I32_S, OP_F64_CONVERT_I32_U, OP_F64_CONVERT_I64_S, OP_F64_CONVERT_I64_U, OP_F64_PROMOTE_F32,
  OP_I32_EXTEND8_S, OP_I32_EXTEND16_S,
} from "./binary";
import { LayoutTable, WasmTypeLayout, alignUp } from "./layout";
import { WasmRuntime } from "./runtime";

export class WasmExportedFunc {
  name: string;
  wasmName: string;
  paramTypes: string[];
  returnType: string;
  constructor(name: string, wasmName: string, paramTypes: string[], returnType: string) {
    this.name = name;
    this.wasmName = wasmName;
    this.paramTypes = paramTypes;
    this.returnType = returnType;
  }
}

export class IrWasmResult {
  bytes: number[];
  jsGlue: string;
  diagnostics: IrIssue[];
  exports: WasmExportedFunc[];
  success: boolean;
  constructor() {
    this.bytes = [];
    this.jsGlue = "";
    this.diagnostics = [];
    this.exports = [];
    this.success = false;
  }
}

function parseNumberLiteral(text: string): number {
  const s: string = text.trim();
  if (s == "NaN") return 0 / 0;
  if (s == "Infinity" || s == "+Infinity") return 1 / 0;
  if (s == "-Infinity") return -1 / 0;
  if (s == "true") return 1;
  if (s == "false") return 0;
  // Hexadecimal 0x...
  if (s.startsWith("0x") || s.startsWith("0X") || s.startsWith("-0x") || s.startsWith("-0X")) {
    const neg: boolean = s.startsWith("-");
    const digits: string = neg ? s.slice(3, s.length) : s.slice(2, s.length);
    let acc: number = 0;
    for (let k: number = 0; k < digits.length; k = k + 1) {
      const ch: number = digits.charCodeAt(k);
      let d: number = 0;
      if (ch >= 48 && ch <= 57) d = ch - 48;
      else if (ch >= 65 && ch <= 70) d = ch - 55;
      else if (ch >= 97 && ch <= 102) d = ch - 87;
      else continue;
      acc = acc * 16 + d;
    }
    return neg ? -acc : acc;
  }
  return Number(s);
}

function parseI64Literal(text: string): i64 {
  const s: string = text.trim();
  if (s == "") return 0 as i64;
  let neg: boolean = false;
  let at: number = 0;
  if (s.charAt(0) == "-") { neg = true; at = 1; }
  else if (s.charAt(0) == "+") { at = 1; }
  let acc: i64 = 0 as i64;
  if (at + 1 < s.length && s.charAt(at) == "0" && (s.charAt(at + 1) == "x" || s.charAt(at + 1) == "X")) {
    for (let k: number = at + 2; k < s.length; k = k + 1) {
      const ch: number = s.charCodeAt(k);
      let d: number = 0;
      if (ch >= 48 && ch <= 57) d = ch - 48;
      else if (ch >= 65 && ch <= 70) d = ch - 55;
      else if (ch >= 97 && ch <= 102) d = ch - 87;
      else continue;
      acc = acc * (16 as i64) + (d as i64);
    }
  } else {
    for (let k: number = at; k < s.length; k = k + 1) {
      const ch: number = s.charCodeAt(k);
      if (ch < 48 || ch > 57) break;
      acc = acc * (10 as i64) + ((ch - 48) as i64);
    }
  }
  return neg ? (0 as i64) - acc : acc;
}

function indexOfStr(list: constRef<string[]>, target: string): number {
  for (let k: number = 0; k < list.length; k = k + 1) if (list[k] == target) return k;
  return -1;
}

function indexOfNum(list: constRef<number[]>, target: number): number {
  for (let k: number = 0; k < list.length; k = k + 1) if (list[k] == target) return k;
  return -1;
}

class FuncCompileState {
  fnIndex: number;
  fn: rc<IrFunction>;
  // Locales Wasm adicionales (después de los parámetros).
  extraLocals: number[];
  paramCount: number;
  // Mapeo de cada valor IR vN -> índice de local Wasm (-1 si void).
  valueLocal: number[];
  // Mapeo de cada place pN: si es celda heap -> placeCellLocal[p] >= 0; si está en shadow stack -> placeFrameOff[p] >= 0; si es local Wasm -> placeLocal[p] >= 0.
  placeLocal: number[];
  placeFrameOff: number[];
  placeCellLocal: number[];
  placeParamWasm: number[];
  // Si el place es un parámetro (índice en parámetros Wasm).
  paramWasmIdx: number[];
  // Offset de shadow stack y local $framePtr.
  frameSize: number;
  framePtrLocal: number;
  // Local $pc para el despachador de bloques (si blocks.length > 1).
  pcLocal: number;
  // Local temporal de retorno (si hay frameSize > 0 y valor de retorno).
  retTempLocal: number;
  // Locales scratch i32 reutilizables.
  tmpI32A: number;
  tmpI32B: number;
  tmpF64A: number;
  tmpF64B: number;
  // Si la función es closure (tiene parámetro implícito envPtr en posición 0).
  hasEnvParam: boolean;
  envLocal: number;
  // Mapa de valor cursor de iterador -> índice del place que itera.
  iterPlace: Map<number, number>;
  // Estado de manejo de excepciones para el bloque actual (Fase 4).
  curUnwindTarget: number;
  curLoopDepth: number;
  // Estado de máquina de estados para generadores (1) y funciones async (2) (Fase 5).
  funcKind: number;
  stepTableSlot: number;
  valueFrameOff: number[];
  cellFrameOff: number[];
  envFrameOff: number;

  constructor(fnIndex: number, fn: rc<IrFunction>) {
    this.fnIndex = fnIndex;
    this.fn = fn;
    this.extraLocals = [];
    this.paramCount = 0;
    this.valueLocal = [];
    this.placeLocal = [];
    this.placeFrameOff = [];
    this.placeCellLocal = [];
    this.placeParamWasm = [];
    this.paramWasmIdx = [];
    this.frameSize = 0;
    this.framePtrLocal = -1;
    this.pcLocal = -1;
    this.retTempLocal = -1;
    this.tmpI32A = -1;
    this.tmpI32B = -1;
    this.tmpF64A = -1;
    this.tmpF64B = -1;
    this.hasEnvParam = false;
    this.envLocal = -1;
    this.iterPlace = new Map<number, number>();
    this.curUnwindTarget = -1;
    this.curLoopDepth = -1;
    this.funcKind = 0;
    this.stepTableSlot = -1;
    this.valueFrameOff = [];
    this.cellFrameOff = [];
    this.envFrameOff = -1;
  }

  allocLocal(valType: number): number {
    const idx: number = this.paramCount + this.extraLocals.length;
    this.extraLocals.push(valType);
    return idx;
  }
}

class WasmGenerator {
  project: IrProject;
  layouts: LayoutTable;
  mod: WasmModule;
  rt: WasmRuntime;
  diagnostics: IrIssue[];
  // Índice Wasm de cada función de project.functions (-1 si omitida/externa no usada).
  funcWasmIdx: number[];
  // Índice en tabla funcref para funciones usadas como closure/callback.
  funcTableSlot: number[];
  // Funciones compiladas como closure (con parámetro envPtr al principio).
  funcIsClosure: boolean[];
  // Índice Wasm y slot en tabla de la función step para generadores y async (Fase 5).
  funcStepWasmIdx: number[];
  funcStepTableSlot: number[];
  // Dirección en memoria lineal de cada global de project.globals.
  globalAddr: number[];
  // Funciones exportadas para el wrapper JS.
  exportedFuncs: WasmExportedFunc[];
  // Funciones realmente alcanzables desde inicializadores, entry y exports.
  reachable: boolean[];
  // Indica si alguna función alcanzable usa excepciones (--exceptions).
  hasExceptions: boolean;
  // Indica si alguna función alcanzable es async o usa Promise (Fase 5).
  hasAsync: boolean;

  constructor(project: IrProject) {
    this.project = project;
    this.layouts = new LayoutTable(project);
    this.mod = new WasmModule(4);
    this.rt = new WasmRuntime();
    this.diagnostics = [];
    this.funcWasmIdx = [];
    this.funcTableSlot = [];
    this.funcIsClosure = [];
    this.funcStepWasmIdx = [];
    this.funcStepTableSlot = [];
    this.globalAddr = [];
    this.exportedFuncs = [];
    this.reachable = [];
    this.hasExceptions = false;
    this.hasAsync = false;
  }

  fail(message: string, source: rc<IrSource>): void {
    this.diagnostics.push(new IrIssue("WASM_UNSUPPORTED", message, source));
  }

  isExportableName(name: string): boolean {
    if (name == "" || name.startsWith("$") || name.includes("::") || name.includes(".") || name.includes("<")) return false;
    return true;
  }

  exportKindName(typeId: number): string {
    const l: WasmTypeLayout = this.layouts.of(typeId);
    if (l.isVoid) return "void";
    if (l.isBool) return "boolean";
    if (l.isString) return "string";
    if (l.isFloat) return "number";
    if (l.isInt) return l.bits == 64 ? "i64" : "i32";
    return "ptr";
  }

  markReachable(fi: number, queue: ref<number[]>): void {
    if (fi < 0 || fi >= this.project.functions.length) return;
    if (this.reachable[fi]) return;
    this.reachable[fi] = true;
    queue.push(fi);
  }

  computeReachable(): void {
    const n: number = this.project.functions.length;
    for (let k: number = 0; k < n; k = k + 1) {
      this.reachable.push(false);
      this.funcIsClosure.push(false);
    }
    let queue: number[] = [];
    for (let k: number = 0; k < this.project.initializationOrder.length; k = k + 1) {
      const initFn: number = this.project.initializationOrder[k];
      if (initFn >= 0 && initFn < n) this.markReachable(initFn, queue);
    }
    if (this.project.entry >= 0) this.markReachable(this.project.entry, queue);
    // Marcar también funciones top-level del módulo de entrada para poder exportarlas a JS
    let entryFile: string = "";
    if (this.project.initializationOrder.length > 0) {
      const lastInitFn: number = this.project.initializationOrder[this.project.initializationOrder.length - 1];
      if (lastInitFn >= 0 && lastInitFn < n) entryFile = this.project.functions[lastInitFn].source.file;
    } else if (this.project.modules.length > 0) {
      entryFile = this.project.modules[this.project.modules.length - 1].file;
    }
    for (let fi: number = 0; fi < n; fi = fi + 1) {
      const fn: rc<IrFunction> = this.project.functions[fi];
      if (fn.blocks.length > 0 && fn.receiverType < 0 && fn.captureSymbols.length == 0 && !fn.generator
          && this.isExportableName(fn.name) && (entryFile == "" || fn.source.file == entryFile)) {
        this.markReachable(fi, queue);
      }
    }
    let head: number = 0;
    while (head < queue.length) {
      const fi: number = queue[head];
      head = head + 1;
      const fn: rc<IrFunction> = this.project.functions[fi];
      if (fn.tries.length > 0) this.hasExceptions = true;
      if (fn.asynchronous) this.hasAsync = true;
      for (let bi: number = 0; bi < fn.blocks.length; bi = bi + 1) {
        const blk: rc<IrBlock> = fn.blocks[bi];
        if (blk.terminator == "throw" || blk.terminator == "invoke") this.hasExceptions = true;
        if (blk.terminator == "suspend") this.hasAsync = true;
        for (let ii: number = 0; ii < blk.instructions.length; ii = ii + 1) {
          const ins: rc<IrInstruction> = blk.instructions[ii];
          if (ins.callee >= 0) {
            this.markReachable(ins.callee, queue);
            if (ins.op == "closure") this.funcIsClosure[ins.callee] = true;
          }
          if (ins.op == "interfaceCall" && ins.operands.length > 0) {
            const recvType: number = this.layouts.unwrapMemory(fn.values[ins.operands[0]]);
            for (let di: number = 0; di < this.project.dispatches.length; di = di + 1) {
              const d = this.project.dispatches[di];
              if (d.interfaceType == recvType && d.name == ins.text) this.markReachable(d.callee, queue);
            }
          }
          if (ins.op == "runtimeCall" && ins.contract >= 0 && ins.contract < this.project.runtimeContracts.length) {
            const cn: string = this.project.runtimeContracts[ins.contract].name;
            if (cn.startsWith("!Promise.") || cn.startsWith("Promise.") || cn == "builtin.sleep") this.hasAsync = true;
          }
        }
      }
    }
  }

  allocateGlobalsInData(): void {
    for (let g: number = 0; g < this.project.globals.length; g = g + 1) {
      const pl: rc<IrPlace> = this.project.globals[g];
      const l: WasmTypeLayout = this.layouts.of(pl.typeId);
      const al: number = l.slotAlign > 0 ? l.slotAlign : 4;
      const sz: number = l.slotSize > 0 ? l.slotSize : 4;
      while ((this.rt.dataBase + this.rt.dataBytes.length) % al != 0) this.rt.dataBytes.push(0);
      const addr: number = this.rt.dataBase + this.rt.dataBytes.length;
      for (let b: number = 0; b < sz; b = b + 1) this.rt.dataBytes.push(0);
      this.globalAddr.push(addr);
    }
  }

  generate(): IrWasmResult {
    let result: IrWasmResult = new IrWasmResult();
    this.computeReachable();

    // 1. Imports y helpers del runtime
    let initMod: WasmModule = this.mod;
    this.rt.registerImports(initMod);
    this.rt.reserveHelpers(initMod);
    this.mod = initMod;

    // 2. Reservar slots de memoria estática para globales
    this.allocateGlobalsInData();

    // 3. Reservar índices Wasm para todas las funciones alcanzables
    for (let fi: number = 0; fi < this.project.functions.length; fi = fi + 1) {
      this.funcWasmIdx.push(-1);
      this.funcTableSlot.push(-1);
      this.funcStepWasmIdx.push(-1);
      this.funcStepTableSlot.push(-1);
    }
    let stepGenParams: number[] = [VAL_I32];
    let stepGenResults: number[] = [VAL_I32];
    let stepAsyncParams: number[] = [VAL_I32];
    let stepAsyncResults: number[] = [];
    for (let fi: number = 0; fi < this.project.functions.length; fi = fi + 1) {
      if (!this.reachable[fi]) continue;
      const fn: rc<IrFunction> = this.project.functions[fi];
      if (fn.blocks.length == 0 && this.nativeSymbolFor(fn) == "") continue;
      let params: number[] = [];
      if (this.funcIsClosure[fi] || fn.captureSymbols.length > 0) {
        this.funcIsClosure[fi] = true;
        params.push(VAL_I32); // envPtr
      }
      for (let pi: number = 0; pi < fn.parameterTypes.length; pi = pi + 1) {
        const pl: WasmTypeLayout = this.layouts.of(fn.parameterTypes[pi]);
        if (!pl.isVoid) params.push(pl.wasmType);
      }
      let results: number[] = [];
      const rl: WasmTypeLayout = this.layouts.of(fn.returns);
      if (!rl.isVoid) results.push(rl.wasmType);
      const wIdx: number = this.mod.reserveFunc(params, results);
      this.funcWasmIdx[fi] = wIdx;
      if (this.funcIsClosure[fi]) {
        this.funcTableSlot[fi] = this.mod.addTableFunc(wIdx);
      }
      if (fn.generator) {
        const stepIdx: number = this.mod.reserveFunc(stepGenParams, stepGenResults);
        this.funcStepWasmIdx[fi] = stepIdx;
        this.funcStepTableSlot[fi] = this.mod.addTableFunc(stepIdx);
      } else if (fn.asynchronous) {
        const stepIdx: number = this.mod.reserveFunc(stepAsyncParams, stepAsyncResults);
        this.funcStepWasmIdx[fi] = stepIdx;
        this.funcStepTableSlot[fi] = this.mod.addTableFunc(stepIdx);
      }
    }

    // 4. Reservar función ets_main / _start
    let noParams: number[] = [];
    let noResults: number[] = [];
    const fnMain: number = this.mod.reserveFunc(noParams, noResults);
    this.mod.addExport("ets_main", EXPORT_FUNC, fnMain);
    this.mod.addExport("_start", EXPORT_FUNC, fnMain);

    // 5. Compilar todas las funciones alcanzables
    for (let fi: number = 0; fi < this.project.functions.length; fi = fi + 1) {
      if (this.funcWasmIdx[fi] < 0) continue;
      this.compileFunction(fi);
    }

    // 5b. Trampolines exportados para async/await y Promise.then/catch (solo si hay código async)
    if (this.hasAsync) {
      let pStep: number[] = [VAL_I32, VAL_I32];
      let rVoid: number[] = [];
      const fnAsyncStep: number = this.mod.reserveFunc(pStep, rVoid);
      let stepSigP: number[] = [VAL_I32];
      const stepTypeIdx: number = this.mod.addType(stepSigP, rVoid);
      let bStep: ByteBuf = new ByteBuf();
      bStep.localGet(1); // framePtr
      bStep.localGet(0); // stepSlot
      bStep.u8(OP_CALL_INDIRECT); bStep.u32(stepTypeIdx); bStep.u32(0);
      let noLoc: number[] = [];
      this.mod.setFuncBody(fnAsyncStep, noLoc, bStep);
      this.mod.addExport("__ets_async_step", EXPORT_FUNC, fnAsyncStep);

      let pAdapt: number[] = [VAL_I32, VAL_I32, VAL_I32];
      let rI32: number[] = [VAL_I32];
      const fnCallAdapt: number = this.mod.reserveFunc(pAdapt, rI32);
      const adaptTypeIdx: number = this.mod.addType(pStep, rI32);
      let bAdapt: ByteBuf = new ByteBuf();
      bAdapt.localGet(1); // cbPtr
      bAdapt.localGet(2); // inBoxPtr
      bAdapt.localGet(0); // adaptSlot
      bAdapt.u8(OP_CALL_INDIRECT); bAdapt.u32(adaptTypeIdx); bAdapt.u32(0);
      this.mod.setFuncBody(fnCallAdapt, noLoc, bAdapt);
      this.mod.addExport("__ets_call_adapt", EXPORT_FUNC, fnCallAdapt);
    }
    if (this.rt.globExcActive >= 0) {
      let rI32Exc: number[] = [VAL_I32];
      let noLocExc: number[] = [];
      const fnExcTake: number = this.mod.reserveFunc(noParams, rI32Exc);
      let bExc: ByteBuf = new ByteBuf();
      bExc.globalGet(this.rt.globExcActive);
      bExc.u8(OP_IF); bExc.u8(VAL_I32);
        bExc.i32Const(0); bExc.globalSet(this.rt.globExcActive);
        bExc.globalGet(this.rt.globExcVal);
      bExc.u8(OP_ELSE);
        bExc.i32Const(0);
      bExc.u8(OP_END);
      this.mod.setFuncBody(fnExcTake, noLocExc, bExc);
      this.mod.addExport("__ets_exc_take", EXPORT_FUNC, fnExcTake);
    }

    // 6. Exportar funciones top-level del módulo de entrada
    let entryFile: string = "";
    if (this.project.initializationOrder.length > 0) {
      const lastInitFn: number = this.project.initializationOrder[this.project.initializationOrder.length - 1];
      if (lastInitFn >= 0 && lastInitFn < this.project.functions.length) entryFile = this.project.functions[lastInitFn].source.file;
    } else if (this.project.modules.length > 0) {
      entryFile = this.project.modules[this.project.modules.length - 1].file;
    }
    let usedExports: string[] = ["memory", "ets_alloc", "ets_main", "_start", "__ets_async_step", "__ets_call_adapt", "__ets_exc_take"];
    for (let fi: number = 0; fi < this.project.functions.length; fi = fi + 1) {
      if (this.funcWasmIdx[fi] < 0) continue;
      const fn: rc<IrFunction> = this.project.functions[fi];
      if (this.funcIsClosure[fi] || fn.receiverType >= 0 || fn.captureSymbols.length > 0 || fn.generator) continue;
      if (!this.isExportableName(fn.name)) continue;
      if (entryFile != "" && fn.source.file != entryFile) continue;
      if (usedExports.includes(fn.name)) continue;
      usedExports.push(fn.name);
      this.mod.addExport(fn.name, EXPORT_FUNC, this.funcWasmIdx[fi]);
      let pKinds: string[] = [];
      for (let pi: number = 0; pi < fn.parameterTypes.length; pi = pi + 1) {
        const l: WasmTypeLayout = this.layouts.of(fn.parameterTypes[pi]);
        if (!l.isVoid) pKinds.push(this.exportKindName(fn.parameterTypes[pi]));
      }
      const retKind: string = fn.asynchronous ? ("promise:" + this.exportKindName(fn.bodyReturns)) : this.exportKindName(fn.returns);
      this.exportedFuncs.push(new WasmExportedFunc(fn.name, fn.name, pKinds, retKind));
    }

    // 7. Emitir cuerpo de ets_main (ejecuta inicializadores en orden y entry si existe)
    {
      let b: ByteBuf = new ByteBuf();
      const uncaughtPtr: number = this.hasExceptions ? this.rt.internString("Uncaught Error") : 0;
      for (let k: number = 0; k < this.project.initializationOrder.length; k = k + 1) {
        const initFn: number = this.project.initializationOrder[k];
        if (initFn >= 0 && initFn < this.funcWasmIdx.length && this.funcWasmIdx[initFn] >= 0) {
          b.call(this.funcWasmIdx[initFn]);
          const rl: WasmTypeLayout = this.layouts.of(this.project.functions[initFn].returns);
          if (!rl.isVoid) b.u8(OP_DROP);
          if (this.hasExceptions) {
            b.globalGet(this.rt.globExcActive);
            b.u8(OP_IF); b.u8(BLOCK_VOID);
              b.i32Const(uncaughtPtr); b.call(this.rt.fnEprintStrObj);
              b.u8(OP_UNREACHABLE);
            b.u8(OP_END);
          }
        }
      }
      if (this.project.entry >= 0 && this.funcWasmIdx[this.project.entry] >= 0) {
        const entryFn: number = this.project.entry;
        let alreadyInit: boolean = false;
        for (let k: number = 0; k < this.project.initializationOrder.length; k = k + 1) {
          if (this.project.initializationOrder[k] == entryFn) alreadyInit = true;
        }
        if (!alreadyInit) {
          b.call(this.funcWasmIdx[entryFn]);
          const rl: WasmTypeLayout = this.layouts.of(this.project.functions[entryFn].returns);
          if (!rl.isVoid) b.u8(OP_DROP);
          if (this.hasExceptions) {
            b.globalGet(this.rt.globExcActive);
            b.u8(OP_IF); b.u8(BLOCK_VOID);
              b.i32Const(uncaughtPtr); b.call(this.rt.fnEprintStrObj);
              b.u8(OP_UNREACHABLE);
            b.u8(OP_END);
          }
        }
      }
      let emptyLocals: number[] = [];
      this.mod.setFuncBody(fnMain, emptyLocals, b);
    }

    // 8. Finalizar runtime (publica Data segment con todos los strings y globals + helpers Wasm)
    let finalMod: WasmModule = this.mod;
    this.rt.finalize(finalMod);
    this.mod = finalMod;

    result.diagnostics = this.diagnostics;
    result.exports = this.exportedFuncs;
    if (this.diagnostics.length == 0) {
      result.bytes = this.mod.emit();
      result.jsGlue = this.buildJsGlue();
      result.success = true;
    }
    return result;
  }

  nativeSymbolFor(fn: rc<IrFunction>): string {
    for (let k: number = 0; k < this.project.annotations.length; k = k + 1) {
      const a = this.project.annotations[k];
      if (a.name == "cpp_native" && a.target.moduleId == fn.source.moduleId && a.target.node == fn.source.node && a.arguments.length >= 1) {
        return a.arguments[0];
      }
    }
    return "";
  }

  // Carga el parámetro k de un shim @cpp_native, desreferenciando ref/constRef si aplica.
  emitShimParam(b: ref<ByteBuf>, fn: rc<IrFunction>, pBase: number, idx: number): void {
    let wasmIdx: number = pBase;
    for (let k: number = 0; k < idx && k < fn.parameterTypes.length; k = k + 1) {
      if (!this.layouts.of(fn.parameterTypes[k]).isVoid) wasmIdx = wasmIdx + 1;
    }
    b.localGet(wasmIdx);
    if (idx < fn.parameterTypes.length) {
      const tid: number = fn.parameterTypes[idx];
      const k: string = this.layouts.shape(tid).kind;
      if (k == "ref" || k == "constRef") {
        const innerTid: number = this.layouts.unwrapMemory(tid);
        this.layouts.emitLoad(b, innerTid, 0);
      }
    }
  }

  // Decodifica recursivamente un handle JSON (en hLoc) al tipo tid, dejando el resultado en la cima de la pila.
  // Si hay error de tipo/campo faltante, pone okLoc = 0 y errLoc = mensaje.
  emitJsonDecodeHandle(st: ref<FuncCompileState>, code: ref<ByteBuf>, tid: number, hLoc: number, okLoc: number, errLoc: number, depth: number): void {
    const rawDef: rc<IrType> = this.layouts.shape(tid);
    const l: WasmTypeLayout = this.layouts.of(tid);
    if (l.isVoid) return;
    if (rawDef.kind == "readonly" && rawDef.arguments.length > 0) {
      this.emitJsonDecodeHandle(st, code, rawDef.arguments[0], hLoc, okLoc, errLoc, depth);
      return;
    }
    if ((rawDef.kind == "rc" || rawDef.kind == "constRc") && rawDef.arguments.length > 0) {
      const innerTid: number = rawDef.arguments[0];
      const boxLoc: number = st.allocLocal(VAL_I32);
      code.i32Const(16); code.call(this.rt.fnAlloc); code.localSet(boxLoc);
      code.localGet(boxLoc);
      this.emitJsonDecodeHandle(st, code, innerTid, hLoc, okLoc, errLoc, depth);
      this.layouts.emitStore(code, innerTid, 0);
      code.localGet(boxLoc); code.i32Const(innerTid); code.mem(OP_I32_STORE, 2, 8);
      code.localGet(boxLoc);
      return;
    }
    if (this.project.types[tid] == "JsonValue") {
      code.localGet(hLoc);
      return;
    }
    if (l.isString) {
      code.localGet(hLoc); code.call(this.rt.impJsonKind); code.i32Const(3); code.u8(OP_I32_EQ);
      code.u8(OP_IF); code.u8(VAL_I32);
        code.localGet(hLoc); code.call(this.rt.impJsonAsStr);
      code.u8(OP_ELSE);
        code.i32Const(0); code.localSet(okLoc);
        code.i32Const(this.rt.internString("expected string")); code.localSet(errLoc);
        code.i32Const(this.rt.strEmptyPtr);
      code.u8(OP_END);
      return;
    }
    if (l.isBool) {
      code.localGet(hLoc); code.call(this.rt.impJsonKind); code.i32Const(1); code.u8(OP_I32_EQ);
      code.u8(OP_IF); code.u8(VAL_I32);
        code.localGet(hLoc); code.call(this.rt.impJsonAsBool);
      code.u8(OP_ELSE);
        code.i32Const(0); code.localSet(okLoc);
        code.i32Const(this.rt.internString("expected boolean")); code.localSet(errLoc);
        code.i32Const(0);
      code.u8(OP_END);
      return;
    }
    if (l.isFloat || l.isInt) {
      code.localGet(hLoc); code.call(this.rt.impJsonKind); code.i32Const(2); code.u8(OP_I32_EQ);
      code.u8(OP_IF); code.u8(l.wasmType);
        code.localGet(hLoc); code.call(this.rt.impJsonAsNum);
        if (l.wasmType == VAL_F32) code.u8(OP_F32_DEMOTE_F64);
        else if (l.wasmType == VAL_I64) code.u8(l.isSigned ? OP_I64_TRUNC_F64_S : OP_I64_TRUNC_F64_U);
        else if (l.wasmType == VAL_I32) code.u8(l.isSigned ? OP_I32_TRUNC_F64_S : OP_I32_TRUNC_F64_U);
      code.u8(OP_ELSE);
        code.i32Const(0); code.localSet(okLoc);
        code.i32Const(this.rt.internString("expected number")); code.localSet(errLoc);
        this.layouts.emitZero(code, l.wasmType);
      code.u8(OP_END);
      return;
    }
    if (depth > 8) {
      code.i32Const(0); code.localSet(okLoc);
      code.i32Const(this.rt.internString("max JSON nesting depth exceeded")); code.localSet(errLoc);
      this.layouts.emitZero(code, l.wasmType);
      return;
    }
    if (rawDef.kind == "Optional" && rawDef.arguments.length > 0) {
      const innerTid: number = rawDef.arguments[0];
      const optLoc: number = st.allocLocal(VAL_I32);
      code.i32Const(l.bodySize > 0 ? l.bodySize : 16); code.call(this.rt.fnAlloc); code.localSet(optLoc);
      code.localGet(hLoc); code.u8(OP_I32_EQZ);
      code.u8(OP_IF); code.u8(BLOCK_VOID);
        code.localGet(optLoc); code.i32Const(0); code.mem(OP_I32_STORE, 2, 0);
      code.u8(OP_ELSE);
        code.localGet(hLoc); code.call(this.rt.impJsonKind); code.u8(OP_I32_EQZ);
        code.u8(OP_IF); code.u8(BLOCK_VOID);
          code.localGet(optLoc); code.i32Const(0); code.mem(OP_I32_STORE, 2, 0);
        code.u8(OP_ELSE);
          code.localGet(optLoc); code.i32Const(1); code.mem(OP_I32_STORE, 2, 0);
          code.localGet(optLoc);
          this.emitJsonDecodeHandle(st, code, innerTid, hLoc, okLoc, errLoc, depth + 1);
          this.layouts.emitStore(code, innerTid, 8);
        code.u8(OP_END);
      code.u8(OP_END);
      code.localGet(optLoc);
      return;
    }
    if ((rawDef.kind == "array" || rawDef.kind == "fixedArray") && rawDef.arguments.length > 0) {
      const elemTid: number = rawDef.arguments[0];
      const elemL: WasmTypeLayout = this.layouts.of(elemTid);
      const elemSz: number = elemL.slotSize > 0 ? elemL.slotSize : 4;
      const arrLoc: number = st.allocLocal(VAL_I32);
      const lenLoc: number = st.allocLocal(VAL_I32);
      const iLoc: number = st.allocLocal(VAL_I32);
      const childHLoc: number = st.allocLocal(VAL_I32);
      const elemLoc: number = st.allocLocal(elemL.wasmType);
      code.localGet(hLoc); code.call(this.rt.impJsonKind); code.i32Const(4); code.u8(OP_I32_EQ);
      code.u8(OP_IF); code.u8(VAL_I32);
        code.localGet(hLoc); code.call(this.rt.impJsonArrLen); code.localSet(lenLoc);
        code.localGet(lenLoc); code.i32Const(4); code.u8(OP_I32_LT_S);
        code.u8(OP_IF); code.u8(VAL_I32); code.i32Const(4); code.u8(OP_ELSE); code.localGet(lenLoc); code.u8(OP_END);
        code.i32Const(elemSz); code.call(this.rt.fnArrNew); code.localSet(arrLoc);
        code.i32Const(0); code.localSet(iLoc);
        code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
          code.u8(OP_LOOP); code.u8(BLOCK_VOID);
            code.localGet(iLoc); code.localGet(lenLoc); code.u8(OP_I32_GE_S); code.u8(OP_BR_IF); code.u32(1);
            code.localGet(okLoc); code.u8(OP_I32_EQZ); code.u8(OP_BR_IF); code.u32(1);
            code.localGet(hLoc); code.localGet(iLoc); code.call(this.rt.impJsonArrGet); code.localSet(childHLoc);
            this.emitJsonDecodeHandle(st, code, elemTid, childHLoc, okLoc, errLoc, depth + 1);
            code.localSet(elemLoc);
            code.localGet(arrLoc); code.i32Const(elemSz); code.call(this.rt.fnArrPushSlot);
            code.localGet(elemLoc);
            this.layouts.emitStore(code, elemTid, 0);
            code.localGet(iLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.localSet(iLoc);
            code.u8(OP_BR); code.u32(0);
          code.u8(OP_END);
        code.u8(OP_END);
        code.localGet(arrLoc);
      code.u8(OP_ELSE);
        code.i32Const(0); code.localSet(okLoc);
        code.i32Const(this.rt.internString("expected array")); code.localSet(errLoc);
        code.i32Const(0);
      code.u8(OP_END);
      return;
    }
    if (rawDef.kind == "record") {
      const recLoc: number = st.allocLocal(VAL_I32);
      const fhLoc: number = st.allocLocal(VAL_I32);
      code.localGet(hLoc); code.call(this.rt.impJsonKind); code.i32Const(5); code.u8(OP_I32_EQ);
      code.u8(OP_IF); code.u8(VAL_I32);
        code.i32Const(l.bodySize > 0 ? l.bodySize : 8); code.call(this.rt.fnAlloc); code.localSet(recLoc);
        for (let f: number = 0; f < rawDef.fields.length; f = f + 1) {
          const fTid: number = rawDef.fields[f];
          const fl: WasmTypeLayout = this.layouts.of(fTid);
          if (fl.isVoid) continue;
          const fName: string = rawDef.names[f];
          const fIsOpt: boolean = this.layouts.shape(this.layouts.unwrapReadonly(fTid)).kind == "Optional";
          code.localGet(okLoc);
          code.u8(OP_IF); code.u8(BLOCK_VOID);
            code.localGet(hLoc); code.i32Const(this.rt.internString(fName)); code.call(this.rt.impJsonObjGet); code.localSet(fhLoc);
            if (fIsOpt) {
              code.localGet(recLoc);
              this.emitJsonDecodeHandle(st, code, fTid, fhLoc, okLoc, errLoc, depth + 1);
              this.layouts.emitStore(code, fTid, l.fieldOffsets[f]);
            } else {
              code.localGet(fhLoc); code.u8(OP_I32_EQZ);
              code.u8(OP_IF); code.u8(BLOCK_VOID);
                code.i32Const(0); code.localSet(okLoc);
                code.i32Const(this.rt.internString("missing field: " + fName)); code.localSet(errLoc);
              code.u8(OP_ELSE);
                code.localGet(recLoc);
                this.emitJsonDecodeHandle(st, code, fTid, fhLoc, okLoc, errLoc, depth + 1);
                this.layouts.emitStore(code, fTid, l.fieldOffsets[f]);
              code.u8(OP_END);
            }
          code.u8(OP_END);
        }
        code.localGet(recLoc);
      code.u8(OP_ELSE);
        code.i32Const(0); code.localSet(okLoc);
        code.i32Const(this.rt.internString("expected object")); code.localSet(errLoc);
        code.i32Const(0);
      code.u8(OP_END);
      return;
    }
    code.i32Const(0); code.localSet(okLoc);
    code.i32Const(this.rt.internString("unsupported JSON target type: " + this.project.types[tid])); code.localSet(errLoc);
    this.layouts.emitZero(code, l.wasmType);
  }

  // Emite implementación nativa Wasm para anotaciones @cpp_native("ets_numeric::*", "ets_jsonlib::*", "json*", "ets_regexp::*").
  emitNativeShim(fi: number, sym: string): boolean {
    const fn: rc<IrFunction> = this.project.functions[fi];
    const p0: number = this.funcIsClosure[fi] ? 1 : 0;
    let totalParams: number = p0;
    for (let pi: number = 0; pi < fn.parameterTypes.length; pi = pi + 1) {
      if (!this.layouts.of(fn.parameterTypes[pi]).isVoid) totalParams = totalParams + 1;
    }
    let b: ByteBuf = new ByteBuf();
    let emptyLocals: number[] = [];

    if (sym.startsWith("ets_numeric::")) {
      const op: string = sym.slice(13, sym.length);
      if (op == "infinity") { b.f64Const(1 / 0); }
      else if (op == "nan") { b.f64Const(0 / 0); }
      else if (op == "maxValue") { b.f64Const(1.7976931348623157e+308); }
      else if (op == "minValue") { b.f64Const(5e-324); }
      else if (op == "random") { b.call(this.rt.impMathRandom); }
      else if (op == "floor") { b.localGet(p0); b.u8(OP_F64_FLOOR); }
      else if (op == "ceil") { b.localGet(p0); b.u8(OP_F64_CEIL); }
      else if (op == "trunc") { b.localGet(p0); b.u8(OP_F64_TRUNC); }
      else if (op == "abs") { b.localGet(p0); b.u8(OP_F64_ABS); }
      else if (op == "sqrt") { b.localGet(p0); b.u8(OP_F64_SQRT); }
      else if (op == "cbrt") { b.localGet(p0); b.call(this.rt.impMathCbrt); }
      else if (op == "exp") { b.localGet(p0); b.call(this.rt.impMathExp); }
      else if (op == "expm1") { b.localGet(p0); b.call(this.rt.impMathExp); b.f64Const(1); b.u8(OP_F64_SUB); }
      else if (op == "log") { b.localGet(p0); b.call(this.rt.impMathLog); }
      else if (op == "log2") { b.localGet(p0); b.call(this.rt.impMathLog2); }
      else if (op == "log10") { b.localGet(p0); b.call(this.rt.impMathLog10); }
      else if (op == "log1p") { b.localGet(p0); b.f64Const(1); b.u8(OP_F64_ADD); b.call(this.rt.impMathLog); }
      else if (op == "sin") { b.localGet(p0); b.call(this.rt.impMathSin); }
      else if (op == "cos") { b.localGet(p0); b.call(this.rt.impMathCos); }
      else if (op == "tan") { b.localGet(p0); b.call(this.rt.impMathTan); }
      else if (op == "asin") { b.localGet(p0); b.call(this.rt.impMathAsin); }
      else if (op == "acos") { b.localGet(p0); b.call(this.rt.impMathAcos); }
      else if (op == "atan") { b.localGet(p0); b.call(this.rt.impMathAtan); }
      else if (op == "atan2") { b.localGet(p0); b.localGet(p0 + 1); b.call(this.rt.impMathAtan2); }
      else if (op == "pow") { b.localGet(p0); b.localGet(p0 + 1); b.call(this.rt.impMathPow); }
      else if (op == "hypot2") {
        b.localGet(p0); b.localGet(p0); b.u8(OP_F64_MUL);
        b.localGet(p0 + 1); b.localGet(p0 + 1); b.u8(OP_F64_MUL);
        b.u8(OP_F64_ADD); b.u8(OP_F64_SQRT);
      } else if (op == "signbit") {
        b.localGet(p0); b.u8(0xbd); b.i64Const(0 as i64); b.u8(OP_I64_LT_S);
      } else if (op == "fround") {
        b.localGet(p0); b.u8(OP_F32_DEMOTE_F64); b.u8(OP_F64_PROMOTE_F32);
      } else if (op == "clz32") {
        b.localGet(p0); b.u8(OP_I32_TRUNC_F64_U); b.u8(0x67); b.u8(OP_F64_CONVERT_I32_U);
      } else if (op == "imul") {
        b.localGet(p0); b.u8(OP_I32_TRUNC_F64_S);
        b.localGet(p0 + 1); b.u8(OP_I32_TRUNC_F64_S);
        b.u8(OP_I32_MUL); b.u8(OP_F64_CONVERT_I32_S);
      } else if (op == "parseDecimal") {
        this.emitShimParam(b, fn, p0, 0);
        b.call(this.rt.fnStrToF64);
      } else {
        return false;
      }
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }

    // estatic:json — stringify y decode<T>
    if (sym == "ets_jsonlib::stringify") {
      let st: FuncCompileState = new FuncCompileState(fi, fn);
      st.paramCount = totalParams;
      const rawArgTid: number = fn.parameterTypes.length > 0 ? fn.parameterTypes[0] : 0;
      const argKind: string = this.layouts.shape(rawArgTid).kind;
      const argTid: number = (argKind == "ref" || argKind == "constRef") ? this.layouts.shape(rawArgTid).arguments[0] : rawArgTid;
      const argL: WasmTypeLayout = this.layouts.of(argTid);
      const compactLoc: number = st.allocLocal(VAL_I32);
      const spacesLoc: number = st.allocLocal(VAL_F64);
      const indentLoc: number = st.allocLocal(VAL_I32);
      if (argL.isVoid) {
        b.i32Const(this.rt.strNullPtr);
      } else {
        const valLoc: number = st.allocLocal(argL.wasmType);
        this.emitShimParam(b, fn, p0, 0);
        b.localSet(valLoc);
        this.emitJsonStringifyLocal(st, b, argTid, valLoc, 0);
      }
      b.localSet(compactLoc);
      if (fn.parameterTypes.length >= 3) {
        this.emitShimParam(b, fn, p0, 1); b.localSet(spacesLoc);
        this.emitShimParam(b, fn, p0, 2); b.localSet(indentLoc);
        b.localGet(spacesLoc); b.f64Const(0); b.u8(OP_F64_GT);
        b.localGet(indentLoc); b.mem(OP_I32_LOAD, 2, 0); b.i32Const(0); b.u8(OP_I32_GT_S);
        b.u8(OP_I32_OR);
        b.u8(OP_IF); b.u8(VAL_I32);
          b.localGet(compactLoc); b.localGet(spacesLoc); b.localGet(indentLoc);
          b.call(this.rt.impJsonPretty);
        b.u8(OP_ELSE);
          b.localGet(compactLoc);
        b.u8(OP_END);
      } else {
        b.localGet(compactLoc);
      }
      this.mod.setFuncBody(this.funcWasmIdx[fi], st.extraLocals, b);
      return true;
    }
    if (sym == "ets_jsonlib::decode") {
      let st: FuncCompileState = new FuncCompileState(fi, fn);
      st.paramCount = totalParams;
      const retDef: rc<IrType> = this.layouts.shape(fn.returns);
      const retL: WasmTypeLayout = this.layouts.of(fn.returns);
      const targetTid: number = retDef.arguments.length > 0 ? retDef.arguments[0] : 0;
      const targetL: WasmTypeLayout = this.layouts.of(targetTid);
      const hLoc: number = st.allocLocal(VAL_I32);
      const okLoc: number = st.allocLocal(VAL_I32);
      const errLoc: number = st.allocLocal(VAL_I32);
      const resBoxLoc: number = st.allocLocal(VAL_I32);
      const valLoc: number = targetL.isVoid ? -1 : st.allocLocal(targetL.wasmType);

      this.emitShimParam(b, fn, p0, 0);
      b.call(this.rt.impJsonParse);
      b.localSet(hLoc);
      b.i32Const(retL.bodySize > 0 ? retL.bodySize : 16);
      b.call(this.rt.fnAlloc);
      b.localSet(resBoxLoc);

      b.localGet(hLoc); b.u8(OP_I32_EQZ);
      b.u8(OP_IF); b.u8(BLOCK_VOID);
        b.localGet(resBoxLoc); b.i32Const(0); b.mem(OP_I32_STORE, 2, 0);
        b.localGet(resBoxLoc); b.call(this.rt.impJsonLastErr); b.mem(OP_I32_STORE, 2, 8);
      b.u8(OP_ELSE);
        b.i32Const(1); b.localSet(okLoc);
        b.i32Const(this.rt.strEmptyPtr); b.localSet(errLoc);
        this.emitJsonDecodeHandle(st, b, targetTid, hLoc, okLoc, errLoc, 0);
        if (valLoc >= 0) b.localSet(valLoc);
        b.localGet(okLoc);
        b.u8(OP_IF); b.u8(BLOCK_VOID);
          b.localGet(resBoxLoc); b.i32Const(1); b.mem(OP_I32_STORE, 2, 0);
          if (valLoc >= 0) {
            b.localGet(resBoxLoc); b.localGet(valLoc);
            this.layouts.emitStore(b, targetTid, 8);
          }
        b.u8(OP_ELSE);
          b.localGet(resBoxLoc); b.i32Const(0); b.mem(OP_I32_STORE, 2, 0);
          b.localGet(resBoxLoc); b.localGet(errLoc); b.mem(OP_I32_STORE, 2, 8);
        b.u8(OP_END);
      b.u8(OP_END);
      b.localGet(resBoxLoc);
      this.mod.setFuncBody(this.funcWasmIdx[fi], st.extraLocals, b);
      return true;
    }

    // estatic:json — helpers sobre JsonValue
    if (sym == "jsonObjectGet") {
      this.emitShimParam(b, fn, p0, 0); this.emitShimParam(b, fn, p0, 1);
      b.call(this.rt.impJsonObjGet);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "jsonObjectKeys") {
      this.emitShimParam(b, fn, p0, 0);
      b.call(this.rt.impJsonObjKeys);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "jsonArrayGet") {
      this.emitShimParam(b, fn, p0, 0); this.emitShimParam(b, fn, p0, 1);
      this.emitToI32(b, this.layouts.unwrapMemory(fn.parameterTypes[1]));
      b.call(this.rt.impJsonArrGet);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "jsonArrayLength") {
      this.emitShimParam(b, fn, p0, 0);
      b.call(this.rt.impJsonArrLen);
      if (this.layouts.of(fn.returns).wasmType == VAL_F64) b.u8(OP_F64_CONVERT_I32_S);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "jsonAsString") {
      this.emitShimParam(b, fn, p0, 0); b.call(this.rt.impJsonAsStr);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "jsonAsNumber") {
      this.emitShimParam(b, fn, p0, 0); b.call(this.rt.impJsonAsNum);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "jsonAsBool") {
      this.emitShimParam(b, fn, p0, 0); b.call(this.rt.impJsonAsBool);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "jsonIsObject" || sym == "jsonIsArray" || sym == "jsonIsString" || sym == "jsonIsNumber" || sym == "jsonIsBool" || sym == "jsonIsNull") {
      this.emitShimParam(b, fn, p0, 0); b.call(this.rt.impJsonKind);
      const want: number = sym == "jsonIsNull" ? 0 : sym == "jsonIsBool" ? 1 : sym == "jsonIsNumber" ? 2 : sym == "jsonIsString" ? 3 : sym == "jsonIsArray" ? 4 : 5;
      b.i32Const(want); b.u8(OP_I32_EQ);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "jsonEscape") {
      let extra: number[] = [VAL_I32];
      const sLoc: number = totalParams;
      this.emitShimParam(b, fn, p0, 0);
      b.call(this.rt.fnJsonEscapeStr);
      b.localTee(sLoc);
      b.i32Const(1);
      b.localGet(sLoc); b.mem(OP_I32_LOAD, 2, 0); b.i32Const(1); b.u8(OP_I32_SUB);
      b.call(this.rt.fnStrSlice);
      this.mod.setFuncBody(this.funcWasmIdx[fi], extra, b);
      return true;
    }

    // estatic:regexp
    if (sym == "ets_regexp::compiled") {
      this.emitShimParam(b, fn, p0, 0); this.emitShimParam(b, fn, p0, 1);
      b.call(this.rt.impRegexpCheck);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "ets_regexp::execAt") {
      this.emitShimParam(b, fn, p0, 0);
      this.emitShimParam(b, fn, p0, 1);
      this.emitShimParam(b, fn, p0, 2);
      this.emitShimParam(b, fn, p0, 3);
      this.emitToI32(b, this.layouts.unwrapMemory(fn.parameterTypes[3]));
      b.call(this.rt.impRegexpExec);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "ets_regexp::missing") {
      let extra: number[] = [VAL_I32];
      const optLoc: number = totalParams;
      const ol: WasmTypeLayout = this.layouts.of(fn.returns);
      b.i32Const(ol.bodySize > 0 ? ol.bodySize : 16);
      b.call(this.rt.fnAlloc);
      b.localTee(optLoc);
      b.i32Const(0); b.mem(OP_I32_STORE, 2, 0);
      b.localGet(optLoc);
      this.mod.setFuncBody(this.funcWasmIdx[fi], extra, b);
      return true;
    }
    if (sym == "ets_regexp::registerEngine") {
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "ets_regexp::syntaxError") {
      this.emitShimParam(b, fn, p0, 0);
      b.call(this.rt.fnEprintStrObj);
      b.u8(OP_UNREACHABLE);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "ets_regexp::byteLen") {
      this.emitShimParam(b, fn, p0, 0);
      b.mem(OP_I32_LOAD, 2, 0);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "ets_regexp::byteAt") {
      let extra: number[] = [VAL_I32, VAL_I32];
      const sLoc: number = totalParams;
      const idxLoc: number = totalParams + 1;
      this.emitShimParam(b, fn, p0, 0); b.localSet(sLoc);
      this.emitShimParam(b, fn, p0, 1); b.localSet(idxLoc);
      b.localGet(idxLoc); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.localGet(idxLoc); b.localGet(sLoc); b.mem(OP_I32_LOAD, 2, 0); b.u8(OP_I32_GE_S);
      b.u8(OP_I32_OR);
      b.u8(OP_IF); b.u8(VAL_I32);
        b.i32Const(-1);
      b.u8(OP_ELSE);
        b.localGet(sLoc); b.localGet(idxLoc); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
      b.u8(OP_END);
      this.mod.setFuncBody(this.funcWasmIdx[fi], extra, b);
      return true;
    }
    if (sym == "ets_regexp::ctz64") {
      this.emitShimParam(b, fn, p0, 0);
      b.u8(0x7a); // i64.ctz
      b.u8(OP_I32_WRAP_I64);
      this.mod.setFuncBody(this.funcWasmIdx[fi], emptyLocals, b);
      return true;
    }
    if (sym == "ets_regexp::sliceBytes") {
      let extra: number[] = [VAL_I32, VAL_I32, VAL_I32];
      const sLoc: number = totalParams;
      const fromLoc: number = totalParams + 1;
      const toLoc: number = totalParams + 2;
      this.emitShimParam(b, fn, p0, 0); b.localSet(sLoc);
      this.emitShimParam(b, fn, p0, 1); b.localSet(fromLoc);
      this.emitShimParam(b, fn, p0, 2); b.localSet(toLoc);
      b.localGet(fromLoc); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.localGet(toLoc); b.localGet(fromLoc); b.u8(OP_I32_LE_S);
      b.u8(OP_I32_OR);
      b.u8(OP_IF); b.u8(VAL_I32);
        b.i32Const(this.rt.strEmptyPtr);
      b.u8(OP_ELSE);
        b.localGet(sLoc); b.localGet(fromLoc); b.localGet(toLoc);
        b.call(this.rt.fnStrSlice);
      b.u8(OP_END);
      this.mod.setFuncBody(this.funcWasmIdx[fi], extra, b);
      return true;
    }
    if (sym == "ets_regexp::allocI32") {
      let extra: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      const nLoc: number = totalParams;
      const fillLoc: number = totalParams + 1;
      const arrLoc: number = totalParams + 2;
      const dataLoc: number = totalParams + 3;
      const iLoc: number = totalParams + 4;
      this.emitShimParam(b, fn, p0, 0); b.localSet(nLoc);
      this.emitShimParam(b, fn, p0, 1); b.localSet(fillLoc);
      b.localGet(nLoc); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(nLoc); b.u8(OP_END);
      b.localGet(nLoc); b.i32Const(4); b.call(this.rt.fnArrNew); b.localSet(arrLoc);
      b.localGet(arrLoc); b.localGet(nLoc); b.mem(OP_I32_STORE, 2, 0);
      b.localGet(arrLoc); b.mem(OP_I32_LOAD, 2, 8); b.localSet(dataLoc);
      b.i32Const(0); b.localSet(iLoc);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(iLoc); b.localGet(nLoc); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(dataLoc); b.localGet(iLoc); b.i32Const(2); b.u8(OP_I32_SHL); b.u8(OP_I32_ADD);
          b.localGet(fillLoc); b.mem(OP_I32_STORE, 2, 0);
          b.localGet(iLoc); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(iLoc);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.localGet(arrLoc);
      this.mod.setFuncBody(this.funcWasmIdx[fi], extra, b);
      return true;
    }
    if (sym == "ets_regexp::findByte") {
      let extra: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      const sLoc: number = totalParams;
      const bLoc: number = totalParams + 1;
      const iLoc: number = totalParams + 2;
      const lenLoc: number = totalParams + 3;
      this.emitShimParam(b, fn, p0, 0); b.localSet(sLoc);
      this.emitShimParam(b, fn, p0, 1); b.localSet(bLoc);
      this.emitShimParam(b, fn, p0, 2); b.localSet(iLoc);
      b.localGet(iLoc); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(iLoc); b.u8(OP_END);
      b.localGet(sLoc); b.mem(OP_I32_LOAD, 2, 0); b.localSet(lenLoc);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(iLoc); b.localGet(lenLoc); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(sLoc); b.localGet(iLoc); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
          b.localGet(bLoc); b.u8(OP_I32_EQ);
          b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(iLoc); b.u8(OP_RETURN); b.u8(OP_END);
          b.localGet(iLoc); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(iLoc);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.i32Const(-1);
      this.mod.setFuncBody(this.funcWasmIdx[fi], extra, b);
      return true;
    }
    if (sym == "ets_regexp::findByte2") {
      let extra: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      const sLoc: number = totalParams;
      const b1Loc: number = totalParams + 1;
      const b2Loc: number = totalParams + 2;
      const iLoc: number = totalParams + 3;
      const lenLoc: number = totalParams + 4;
      const cLoc: number = totalParams + 5;
      this.emitShimParam(b, fn, p0, 0); b.localSet(sLoc);
      this.emitShimParam(b, fn, p0, 1); b.localSet(b1Loc);
      this.emitShimParam(b, fn, p0, 2); b.localSet(b2Loc);
      this.emitShimParam(b, fn, p0, 3); b.localSet(iLoc);
      b.localGet(iLoc); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(iLoc); b.u8(OP_END);
      b.localGet(sLoc); b.mem(OP_I32_LOAD, 2, 0); b.localSet(lenLoc);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(iLoc); b.localGet(lenLoc); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(sLoc); b.localGet(iLoc); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4); b.localSet(cLoc);
          b.localGet(cLoc); b.localGet(b1Loc); b.u8(OP_I32_EQ);
          b.localGet(cLoc); b.localGet(b2Loc); b.u8(OP_I32_EQ);
          b.u8(OP_I32_OR);
          b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(iLoc); b.u8(OP_RETURN); b.u8(OP_END);
          b.localGet(iLoc); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(iLoc);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.i32Const(-1);
      this.mod.setFuncBody(this.funcWasmIdx[fi], extra, b);
      return true;
    }
    if (sym == "ets_regexp::findLiteral") {
      let extra: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      const sLoc: number = totalParams;
      const litLoc: number = totalParams + 1;
      const offLoc: number = totalParams + 2;
      const llenLoc: number = totalParams + 3;
      const iLoc: number = totalParams + 4;
      const limLoc: number = totalParams + 5;
      const jLoc: number = totalParams + 6;
      const okLoc: number = totalParams + 7;
      this.emitShimParam(b, fn, p0, 0); b.localSet(sLoc);
      this.emitShimParam(b, fn, p0, 1); b.localSet(litLoc);
      this.emitShimParam(b, fn, p0, 2); b.localSet(offLoc);
      this.emitShimParam(b, fn, p0, 3); b.localSet(llenLoc);
      this.emitShimParam(b, fn, p0, 4); b.localSet(iLoc);
      b.localGet(iLoc); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(iLoc); b.u8(OP_END);
      b.localGet(sLoc); b.mem(OP_I32_LOAD, 2, 0); b.localGet(llenLoc); b.u8(OP_I32_SUB); b.localSet(limLoc);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(iLoc); b.localGet(limLoc); b.u8(OP_I32_GT_S); b.u8(OP_BR_IF); b.u32(1);
          b.i32Const(1); b.localSet(okLoc);
          b.i32Const(0); b.localSet(jLoc);
          b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
            b.u8(OP_LOOP); b.u8(BLOCK_VOID);
              b.localGet(jLoc); b.localGet(llenLoc); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
              b.localGet(sLoc); b.localGet(iLoc); b.localGet(jLoc); b.u8(OP_I32_ADD); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
              b.localGet(litLoc); b.localGet(offLoc); b.localGet(jLoc); b.u8(OP_I32_ADD); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4);
              b.u8(OP_I32_NE);
              b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(okLoc); b.u8(OP_BR); b.u32(2); b.u8(OP_END);
              b.localGet(jLoc); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(jLoc);
              b.u8(OP_BR); b.u32(0);
            b.u8(OP_END);
          b.u8(OP_END);
          b.localGet(okLoc); b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(iLoc); b.u8(OP_RETURN); b.u8(OP_END);
          b.localGet(iLoc); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(iLoc);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.i32Const(-1);
      this.mod.setFuncBody(this.funcWasmIdx[fi], extra, b);
      return true;
    }
    if (sym == "ets_regexp::eqSlice") {
      let extra: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      const sLoc: number = totalParams;
      const posLoc: number = totalParams + 1;
      const llenLoc: number = totalParams + 2;
      const litLoc: number = totalParams + 3;
      const offLoc: number = totalParams + 4;
      const icLoc: number = totalParams + 5;
      const jLoc: number = totalParams + 6;
      const c1Loc: number = totalParams + 7;
      const c2Loc: number = totalParams + 8;
      this.emitShimParam(b, fn, p0, 0); b.localSet(sLoc);
      this.emitShimParam(b, fn, p0, 1); b.localSet(posLoc);
      this.emitShimParam(b, fn, p0, 2); b.localSet(llenLoc);
      this.emitShimParam(b, fn, p0, 3); b.localSet(litLoc);
      this.emitShimParam(b, fn, p0, 4); b.localSet(offLoc);
      this.emitShimParam(b, fn, p0, 5); b.localSet(icLoc);
      b.localGet(posLoc); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.localGet(posLoc); b.localGet(llenLoc); b.u8(OP_I32_ADD); b.localGet(sLoc); b.mem(OP_I32_LOAD, 2, 0); b.u8(OP_I32_GT_S);
      b.u8(OP_I32_OR);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.u8(OP_RETURN); b.u8(OP_END);
      b.i32Const(0); b.localSet(jLoc);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(jLoc); b.localGet(llenLoc); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(sLoc); b.localGet(posLoc); b.localGet(jLoc); b.u8(OP_I32_ADD); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4); b.localSet(c1Loc);
          b.localGet(litLoc); b.localGet(offLoc); b.localGet(jLoc); b.u8(OP_I32_ADD); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4); b.localSet(c2Loc);
          b.localGet(icLoc);
          b.u8(OP_IF); b.u8(BLOCK_VOID);
            b.localGet(c1Loc); b.i32Const(65); b.u8(OP_I32_GE_S); b.localGet(c1Loc); b.i32Const(90); b.u8(OP_I32_LE_S); b.u8(OP_I32_AND);
            b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(c1Loc); b.i32Const(32); b.u8(OP_I32_ADD); b.localSet(c1Loc); b.u8(OP_END);
            b.localGet(c2Loc); b.i32Const(65); b.u8(OP_I32_GE_S); b.localGet(c2Loc); b.i32Const(90); b.u8(OP_I32_LE_S); b.u8(OP_I32_AND);
            b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(c2Loc); b.i32Const(32); b.u8(OP_I32_ADD); b.localSet(c2Loc); b.u8(OP_END);
          b.u8(OP_END);
          b.localGet(c1Loc); b.localGet(c2Loc); b.u8(OP_I32_NE);
          b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.u8(OP_RETURN); b.u8(OP_END);
          b.localGet(jLoc); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(jLoc);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.i32Const(1);
      this.mod.setFuncBody(this.funcWasmIdx[fi], extra, b);
      return true;
    }
    if (sym == "ets_regexp::eqSubstr") {
      let extra: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      const sLoc: number = totalParams;
      const p1Loc: number = totalParams + 1;
      const p2Loc: number = totalParams + 2;
      const llenLoc: number = totalParams + 3;
      const icLoc: number = totalParams + 4;
      const lenLoc: number = totalParams + 5;
      const jLoc: number = totalParams + 6;
      const c1Loc: number = totalParams + 7;
      const c2Loc: number = totalParams + 8;
      this.emitShimParam(b, fn, p0, 0); b.localSet(sLoc);
      this.emitShimParam(b, fn, p0, 1); b.localSet(p1Loc);
      this.emitShimParam(b, fn, p0, 2); b.localSet(p2Loc);
      this.emitShimParam(b, fn, p0, 3); b.localSet(llenLoc);
      this.emitShimParam(b, fn, p0, 4); b.localSet(icLoc);
      b.localGet(sLoc); b.mem(OP_I32_LOAD, 2, 0); b.localSet(lenLoc);
      b.localGet(p1Loc); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.localGet(p2Loc); b.i32Const(0); b.u8(OP_I32_LT_S); b.u8(OP_I32_OR);
      b.localGet(p1Loc); b.localGet(llenLoc); b.u8(OP_I32_ADD); b.localGet(lenLoc); b.u8(OP_I32_GT_S); b.u8(OP_I32_OR);
      b.localGet(p2Loc); b.localGet(llenLoc); b.u8(OP_I32_ADD); b.localGet(lenLoc); b.u8(OP_I32_GT_S); b.u8(OP_I32_OR);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.u8(OP_RETURN); b.u8(OP_END);
      b.i32Const(0); b.localSet(jLoc);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(jLoc); b.localGet(llenLoc); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(sLoc); b.localGet(p1Loc); b.localGet(jLoc); b.u8(OP_I32_ADD); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4); b.localSet(c1Loc);
          b.localGet(sLoc); b.localGet(p2Loc); b.localGet(jLoc); b.u8(OP_I32_ADD); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4); b.localSet(c2Loc);
          b.localGet(icLoc);
          b.u8(OP_IF); b.u8(BLOCK_VOID);
            b.localGet(c1Loc); b.i32Const(65); b.u8(OP_I32_GE_S); b.localGet(c1Loc); b.i32Const(90); b.u8(OP_I32_LE_S); b.u8(OP_I32_AND);
            b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(c1Loc); b.i32Const(32); b.u8(OP_I32_ADD); b.localSet(c1Loc); b.u8(OP_END);
            b.localGet(c2Loc); b.i32Const(65); b.u8(OP_I32_GE_S); b.localGet(c2Loc); b.i32Const(90); b.u8(OP_I32_LE_S); b.u8(OP_I32_AND);
            b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(c2Loc); b.i32Const(32); b.u8(OP_I32_ADD); b.localSet(c2Loc); b.u8(OP_END);
          b.u8(OP_END);
          b.localGet(c1Loc); b.localGet(c2Loc); b.u8(OP_I32_NE);
          b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.u8(OP_RETURN); b.u8(OP_END);
          b.localGet(jLoc); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(jLoc);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.i32Const(1);
      this.mod.setFuncBody(this.funcWasmIdx[fi], extra, b);
      return true;
    }
    if (sym == "ets_regexp::findFirstMask") {
      let extra: number[] = [VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32, VAL_I32];
      const sLoc: number = totalParams;
      const clsLoc: number = totalParams + 1;
      const iLoc: number = totalParams + 2;
      const lenLoc: number = totalParams + 3;
      const dataLoc: number = totalParams + 4;
      const cLoc: number = totalParams + 5;
      this.emitShimParam(b, fn, p0, 0); b.localSet(sLoc);
      this.emitShimParam(b, fn, p0, 1); b.localSet(clsLoc);
      this.emitShimParam(b, fn, p0, 2); b.localSet(iLoc);
      b.localGet(iLoc); b.i32Const(0); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(0); b.localSet(iLoc); b.u8(OP_END);
      b.localGet(clsLoc); b.mem(OP_I32_LOAD, 2, 0); b.i32Const(8); b.u8(OP_I32_LT_S);
      b.u8(OP_IF); b.u8(BLOCK_VOID); b.i32Const(-1); b.u8(OP_RETURN); b.u8(OP_END);
      b.localGet(sLoc); b.mem(OP_I32_LOAD, 2, 0); b.localSet(lenLoc);
      b.localGet(clsLoc); b.mem(OP_I32_LOAD, 2, 8); b.localSet(dataLoc);
      b.u8(OP_BLOCK); b.u8(BLOCK_VOID);
        b.u8(OP_LOOP); b.u8(BLOCK_VOID);
          b.localGet(iLoc); b.localGet(lenLoc); b.u8(OP_I32_GE_S); b.u8(OP_BR_IF); b.u32(1);
          b.localGet(sLoc); b.localGet(iLoc); b.u8(OP_I32_ADD); b.mem(OP_I32_LOAD8_U, 0, 4); b.localSet(cLoc);
          b.localGet(dataLoc); b.localGet(cLoc); b.i32Const(5); b.u8(OP_I32_SHR_U); b.i32Const(2); b.u8(OP_I32_SHL); b.u8(OP_I32_ADD);
          b.mem(OP_I32_LOAD, 2, 0);
          b.localGet(cLoc); b.i32Const(31); b.u8(OP_I32_AND); b.u8(OP_I32_SHR_U);
          b.i32Const(1); b.u8(OP_I32_AND);
          b.u8(OP_IF); b.u8(BLOCK_VOID); b.localGet(iLoc); b.u8(OP_RETURN); b.u8(OP_END);
          b.localGet(iLoc); b.i32Const(1); b.u8(OP_I32_ADD); b.localSet(iLoc);
          b.u8(OP_BR); b.u32(0);
        b.u8(OP_END);
      b.u8(OP_END);
      b.i32Const(-1);
      this.mod.setFuncBody(this.funcWasmIdx[fi], extra, b);
      return true;
    }

    return false;
  }

  emitSpillFrame(st: ref<FuncCompileState>, code: ref<ByteBuf>): void {
    for (let v: number = 0; v < st.valueLocal.length; v = v + 1) {
      if (st.valueLocal[v] >= 0 && v < st.valueFrameOff.length && st.valueFrameOff[v] >= 0) {
        code.localGet(st.framePtrLocal);
        code.localGet(st.valueLocal[v]);
        this.layouts.emitStore(code, st.fn.values[v], st.valueFrameOff[v]);
      }
    }
    for (let p: number = 0; p < st.placeCellLocal.length; p = p + 1) {
      if (st.placeCellLocal[p] >= 0 && p < st.cellFrameOff.length && st.cellFrameOff[p] >= 0) {
        code.localGet(st.framePtrLocal);
        code.localGet(st.placeCellLocal[p]);
        code.mem(OP_I32_STORE, 2, st.cellFrameOff[p]);
      }
    }
  }

  emitReloadFrame(st: ref<FuncCompileState>, code: ref<ByteBuf>): void {
    if (st.hasEnvParam && st.envLocal >= 0 && st.envFrameOff >= 0) {
      code.localGet(st.framePtrLocal);
      code.mem(OP_I32_LOAD, 2, st.envFrameOff);
      code.localSet(st.envLocal);
    }
    for (let v: number = 0; v < st.valueLocal.length; v = v + 1) {
      if (st.valueLocal[v] >= 0 && v < st.valueFrameOff.length && st.valueFrameOff[v] >= 0) {
        code.localGet(st.framePtrLocal);
        this.layouts.emitLoad(code, st.fn.values[v], st.valueFrameOff[v]);
        code.localSet(st.valueLocal[v]);
      }
    }
    for (let p: number = 0; p < st.placeCellLocal.length; p = p + 1) {
      if (st.placeCellLocal[p] >= 0 && p < st.cellFrameOff.length && st.cellFrameOff[p] >= 0) {
        code.localGet(st.framePtrLocal);
        code.mem(OP_I32_LOAD, 2, st.cellFrameOff[p]);
        code.localSet(st.placeCellLocal[p]);
      }
    }
  }

  // Compila una función generadora (function*) o asíncrona (async) como par (factory/creator, stepFn).
  // Cabecera de 32 bytes en heap framePtr:
  //   Generador: +0 stepSlot, +4 state, +8 done, +12 hasBuffered, +16 yieldVal(8B), +24 sentVal(8B)
  //   Async:     +0 stepSlot, +4 pc,    +8 outPromId, +12 resumeOk, +16 resumeBoxPtr, +20 resumeErrPtr
  compileStateMachineFunction(fi: number): void {
    const fn: rc<IrFunction> = this.project.functions[fi];
    const isGen: boolean = fn.generator;
    const isAsync: boolean = fn.asynchronous;
    let st: FuncCompileState = new FuncCompileState(fi, fn);
    st.funcKind = isGen ? 1 : 2;
    st.stepTableSlot = this.funcStepTableSlot[fi];
    st.hasEnvParam = this.funcIsClosure[fi];
    st.paramCount = 1; // stepFn recibe únicamente (framePtr: i32) en local 0
    st.framePtrLocal = 0;
    st.frameSize = 32;

    if (st.hasEnvParam) {
      st.envFrameOff = st.frameSize;
      st.frameSize = st.frameSize + 8;
      st.envLocal = st.allocLocal(VAL_I32);
    }

    // Mapear parámetros Wasm de la función factory/creator
    let creatorParamCount: number = st.hasEnvParam ? 1 : 0;
    let creatorParamWasm: number[] = [];
    for (let pi: number = 0; pi < fn.parameterTypes.length; pi = pi + 1) {
      const pl: WasmTypeLayout = this.layouts.of(fn.parameterTypes[pi]);
      if (pl.isVoid) { creatorParamWasm.push(-1); }
      else { creatorParamWasm.push(creatorParamCount); creatorParamCount = creatorParamCount + 1; }
    }

    // Detectar celdas e iteradores
    let isCell: boolean[] = [];
    for (let p: number = 0; p < fn.places.length; p = p + 1) isCell.push(false);
    for (let bi: number = 0; bi < fn.blocks.length; bi = bi + 1) {
      const blk: rc<IrBlock> = fn.blocks[bi];
      for (let ii: number = 0; ii < blk.instructions.length; ii = ii + 1) {
        const ins: rc<IrInstruction> = blk.instructions[ii];
        if (ins.op == "cell" && ins.place >= 0 && ins.place < fn.places.length) isCell[ins.place] = true;
        if (ins.op == "iterator" && ins.result >= 0 && ins.place >= 0) st.iterPlace.set(ins.result, ins.place);
      }
    }

    // Todos los places locales viven directamente en heap framePtr (persistentes entre yield/await)
    let curParamOrdinal: number = 0;
    for (let p: number = 0; p < fn.places.length; p = p + 1) {
      const pl: rc<IrPlace> = fn.places[p];
      st.placeLocal.push(-1);
      st.placeFrameOff.push(-1);
      st.placeCellLocal.push(-1);
      st.placeParamWasm.push(-1);
      st.cellFrameOff.push(-1);
      if (pl.kind != "local" || pl.global >= 0) continue;
      let pWasm: number = -1;
      if (pl.parameter) {
        if (curParamOrdinal < creatorParamWasm.length) pWasm = creatorParamWasm[curParamOrdinal];
        curParamOrdinal = curParamOrdinal + 1;
        st.placeParamWasm[p] = pWasm;
      }
      const tl: WasmTypeLayout = this.layouts.of(pl.typeId);
      if (tl.isVoid) continue;
      if (isCell[p]) {
        st.placeCellLocal[p] = st.allocLocal(VAL_I32);
        st.frameSize = alignUp(st.frameSize, 4);
        st.cellFrameOff[p] = st.frameSize;
        st.frameSize = st.frameSize + 4;
      } else {
        const al: number = tl.slotAlign > 0 ? tl.slotAlign : 4;
        st.frameSize = alignUp(st.frameSize, al);
        st.placeFrameOff[p] = st.frameSize;
        st.frameSize = st.frameSize + tl.slotSize;
      }
    }

    // Asignar local Wasm + slot de spill en heap framePtr para cada valor IR vN no void
    for (let v: number = 0; v < fn.values.length; v = v + 1) {
      const tl: WasmTypeLayout = this.layouts.of(fn.values[v]);
      if (tl.isVoid) {
        st.valueLocal.push(-1);
        st.valueFrameOff.push(-1);
      } else {
        st.valueLocal.push(st.allocLocal(tl.wasmType));
        const al: number = tl.slotAlign > 0 ? tl.slotAlign : 4;
        st.frameSize = alignUp(st.frameSize, al);
        st.valueFrameOff.push(st.frameSize);
        st.frameSize = st.frameSize + tl.slotSize;
      }
    }
    st.frameSize = alignUp(st.frameSize, 16);

    st.pcLocal = st.allocLocal(VAL_I32);
    st.tmpI32A = st.allocLocal(VAL_I32);
    st.tmpI32B = st.allocLocal(VAL_I32);
    st.tmpF64A = st.allocLocal(VAL_F64);
    st.tmpF64B = st.allocLocal(VAL_F64);

    // 1. Emitir cuerpo de factory/creator (this.funcWasmIdx[fi])
    {
      let creatorCode: ByteBuf = new ByteBuf();
      let creatorLocals: number[] = [VAL_I32, VAL_I32, VAL_I32];
      const frameLoc: number = creatorParamCount;
      const promLoc: number = creatorParamCount + 1;
      const cellTmpLoc: number = creatorParamCount + 2;

      creatorCode.i32Const(st.frameSize);
      creatorCode.call(this.rt.fnAlloc);
      creatorCode.localSet(frameLoc);

      creatorCode.localGet(frameLoc); creatorCode.i32Const(st.stepTableSlot); creatorCode.mem(OP_I32_STORE, 2, 0);
      creatorCode.localGet(frameLoc); creatorCode.i32Const(0); creatorCode.mem(OP_I32_STORE, 2, 4);

      if (isGen) {
        creatorCode.localGet(frameLoc); creatorCode.i32Const(0); creatorCode.mem(OP_I32_STORE, 2, 8);
        creatorCode.localGet(frameLoc); creatorCode.i32Const(0); creatorCode.mem(OP_I32_STORE, 2, 12);
      } else {
        creatorCode.call(this.rt.impPromiseNew); creatorCode.localSet(promLoc);
        creatorCode.localGet(frameLoc); creatorCode.localGet(promLoc); creatorCode.mem(OP_I32_STORE, 2, 8);
        creatorCode.localGet(frameLoc); creatorCode.i32Const(1); creatorCode.mem(OP_I32_STORE, 2, 12);
      }

      if (st.hasEnvParam && st.envFrameOff >= 0) {
        creatorCode.localGet(frameLoc); creatorCode.localGet(0); creatorCode.mem(OP_I32_STORE, 2, st.envFrameOff);
      }
      for (let p: number = 0; p < fn.places.length; p = p + 1) {
        if (st.placeParamWasm[p] < 0) continue;
        if (st.cellFrameOff[p] >= 0) {
          const tl: WasmTypeLayout = this.layouts.of(fn.places[p].typeId);
          creatorCode.i32Const(tl.slotSize > 8 ? tl.slotSize : 8);
          creatorCode.call(this.rt.fnAlloc);
          creatorCode.localTee(cellTmpLoc);
          creatorCode.localGet(st.placeParamWasm[p]);
          this.layouts.emitStore(creatorCode, fn.places[p].typeId, 0);
          creatorCode.localGet(frameLoc);
          creatorCode.localGet(cellTmpLoc);
          creatorCode.mem(OP_I32_STORE, 2, st.cellFrameOff[p]);
        } else if (st.placeFrameOff[p] >= 0) {
          creatorCode.localGet(frameLoc);
          creatorCode.localGet(st.placeParamWasm[p]);
          this.layouts.emitStore(creatorCode, fn.places[p].typeId, st.placeFrameOff[p]);
        }
      }

      if (isGen) {
        creatorCode.localGet(frameLoc);
      } else {
        const retVoid: boolean = this.layouts.of(fn.returns).isVoid;
        if (retVoid) {
          creatorCode.localGet(promLoc);
          creatorCode.call(this.rt.impPromiseSetMain);
        }
        // Ejecutar síncronamente hasta el primer suspend/return (semántica JS async)
        creatorCode.localGet(frameLoc);
        creatorCode.call(this.funcStepWasmIdx[fi]);
        if (!retVoid) creatorCode.localGet(promLoc);
      }
      this.mod.setFuncBody(this.funcWasmIdx[fi], creatorLocals, creatorCode);
    }

    // 2. Emitir cuerpo de stepFn (this.funcStepWasmIdx[fi])
    let code: ByteBuf = new ByteBuf();
    const nBlocks: number = fn.blocks.length;

    if (isGen) {
      // Si el generador ya terminó (done != 0), devolver 0 de inmediato
      code.localGet(st.framePtrLocal); code.mem(OP_I32_LOAD, 2, 8);
      code.u8(OP_IF); code.u8(BLOCK_VOID);
        code.i32Const(0); code.u8(OP_RETURN);
      code.u8(OP_END);

      // Dividir bloques en segmentos en cada instrucción 'yield'
      // Estados 0..nBlocks-1: inicio de cada bloque original; estados >= nBlocks: continuación tras cada yield.
      let segBlock: number[] = [];
      let segStart: number[] = [];
      let segEnd: number[] = [];
      let segYieldNext: number[] = [];
      let segResumeVal: number[] = [];
      for (let b: number = 0; b < nBlocks; b = b + 1) {
        segBlock.push(b); segStart.push(0); segEnd.push(fn.blocks[b].instructions.length);
        segYieldNext.push(-1); segResumeVal.push(-1);
      }
      for (let b: number = 0; b < nBlocks; b = b + 1) {
        const blk: rc<IrBlock> = fn.blocks[b];
        let curState: number = b;
        for (let ii: number = 0; ii < blk.instructions.length; ii = ii + 1) {
          if (blk.instructions[ii].op == "yield") {
            const nextState: number = segBlock.length;
            segEnd[curState] = ii;
            segYieldNext[curState] = nextState;
            segBlock.push(b);
            segStart.push(ii + 1);
            segEnd.push(blk.instructions.length);
            segYieldNext.push(-1);
            segResumeVal.push(blk.instructions[ii].result);
            curState = nextState;
          }
        }
      }
      const nStates: number = segBlock.length;
      const genDef: rc<IrType> = this.layouts.shape(fn.returns);
      const yieldTid: number = genDef.arguments.length > 0 ? genDef.arguments[0] : -1;

      this.emitReloadFrame(st, code);
      code.localGet(st.framePtrLocal); code.mem(OP_I32_LOAD, 2, 4); code.localSet(st.pcLocal);

      code.u8(OP_LOOP); code.u8(BLOCK_VOID);
      for (let s: number = 0; s < nStates; s = s + 1) {
        code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
      }
      code.localGet(st.pcLocal);
      code.u8(OP_BR_TABLE);
      code.u32(nStates);
      for (let s: number = 0; s < nStates; s = s + 1) code.u32(s);
      code.u32(0);
      for (let s: number = 0; s < nStates; s = s + 1) {
        code.u8(OP_END);
        const loopDepth: number = nStates - 1 - s;
        const bi: number = segBlock[s];
        const blk: rc<IrBlock> = fn.blocks[bi];
        st.curLoopDepth = loopDepth;
        st.curUnwindTarget = (blk.region >= 0 && blk.region < fn.tries.length) ? fn.tries[blk.region].handler : -1;
        if (segResumeVal[s] >= 0 && st.valueLocal[segResumeVal[s]] >= 0) {
          code.localGet(st.framePtrLocal);
          this.layouts.emitLoad(code, fn.values[segResumeVal[s]], 24);
          code.localSet(st.valueLocal[segResumeVal[s]]);
        }
        for (let ii: number = segStart[s]; ii < segEnd[s]; ii = ii + 1) {
          this.emitInstruction(st, code, blk.instructions[ii]);
        }
        if (segYieldNext[s] >= 0) {
          const yIns: rc<IrInstruction> = blk.instructions[segEnd[s]];
          if (yIns.operands.length > 0 && yieldTid >= 0 && !this.layouts.of(yieldTid).isVoid) {
            code.localGet(st.framePtrLocal);
            this.emitGetValue(st, code, yIns.operands[0]);
            this.emitConvert(code, fn.values[yIns.operands[0]], yieldTid);
            this.layouts.emitStore(code, yieldTid, 16);
          }
          code.localGet(st.framePtrLocal);
          code.i32Const(segYieldNext[s]);
          code.mem(OP_I32_STORE, 2, 4);
          this.emitSpillFrame(st, code);
          code.i32Const(1);
          code.u8(OP_RETURN);
        } else {
          this.emitTerminator(st, code, blk, loopDepth);
        }
      }
      code.u8(OP_END);
      code.i32Const(0);
      this.mod.setFuncBody(this.funcStepWasmIdx[fi], st.extraLocals, code);
      return;
    }

    if (isAsync) {
      this.emitReloadFrame(st, code);
      code.localGet(st.framePtrLocal); code.mem(OP_I32_LOAD, 2, 4); code.localSet(st.pcLocal);
      code.u8(OP_LOOP); code.u8(BLOCK_VOID);
      for (let b: number = 0; b < nBlocks; b = b + 1) {
        code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
      }
      code.localGet(st.pcLocal);
      code.u8(OP_BR_TABLE);
      code.u32(nBlocks);
      for (let b: number = 0; b < nBlocks; b = b + 1) code.u32(b);
      code.u32(0);
      for (let b: number = 0; b < nBlocks; b = b + 1) {
        code.u8(OP_END);
        const loopDepth: number = nBlocks - 1 - b;
        this.emitBlock(st, code, b, loopDepth);
      }
      code.u8(OP_END);
      this.mod.setFuncBody(this.funcStepWasmIdx[fi], st.extraLocals, code);
    }
  }

  compileFunction(fi: number): void {
    const fn: rc<IrFunction> = this.project.functions[fi];
    if (fn.generator || fn.asynchronous) {
      this.compileStateMachineFunction(fi);
      return;
    }

    const nativeSym: string = this.nativeSymbolFor(fn);
    if (nativeSym != "" && this.emitNativeShim(fi, nativeSym)) return;

    let st: FuncCompileState = new FuncCompileState(fi, fn);
    st.hasEnvParam = this.funcIsClosure[fi];
    if (st.hasEnvParam) {
      st.envLocal = 0;
      st.paramCount = 1;
    }

    // Mapear parámetros IR -> índices de parámetros Wasm
    let paramIdx: number = st.paramCount;
    for (let pi: number = 0; pi < fn.parameterTypes.length; pi = pi + 1) {
      const pl: WasmTypeLayout = this.layouts.of(fn.parameterTypes[pi]);
      if (pl.isVoid) { st.paramWasmIdx.push(-1); }
      else { st.paramWasmIdx.push(paramIdx); paramIdx = paramIdx + 1; }
    }
    st.paramCount = paramIdx;

    // Detectar qué places locales son celdas heap o necesitan dirección en el shadow stack
    let needsAddr: boolean[] = [];
    let isCell: boolean[] = [];
    for (let p: number = 0; p < fn.places.length; p = p + 1) {
      needsAddr.push(false);
      isCell.push(false);
    }
    for (let p: number = 0; p < fn.places.length; p = p + 1) {
      const pl: rc<IrPlace> = fn.places[p];
      if (pl.base >= 0 && pl.base < fn.places.length) needsAddr[pl.base] = true;
    }
    for (let bi: number = 0; bi < fn.blocks.length; bi = bi + 1) {
      const blk: rc<IrBlock> = fn.blocks[bi];
      for (let ii: number = 0; ii < blk.instructions.length; ii = ii + 1) {
        const ins: rc<IrInstruction> = blk.instructions[ii];
        if (ins.op == "cell" && ins.place >= 0 && ins.place < fn.places.length) {
          isCell[ins.place] = true;
        }
        if ((ins.op == "address" || ins.op == "borrow" || ins.op == "share") && ins.place >= 0 && ins.place < fn.places.length) {
          needsAddr[ins.place] = true;
        }
        if (ins.op == "iterator" && ins.result >= 0 && ins.place >= 0) {
          st.iterPlace.set(ins.result, ins.place);
        }
      }
    }

    // Asignar almacenamiento a cada place local
    let curParamOrdinal: number = 0;
    for (let p: number = 0; p < fn.places.length; p = p + 1) {
      const pl: rc<IrPlace> = fn.places[p];
      st.placeLocal.push(-1);
      st.placeFrameOff.push(-1);
      st.placeCellLocal.push(-1);
      st.placeParamWasm.push(-1);
      if (pl.kind != "local") continue;
      if (pl.global >= 0) continue;
      let pWasm: number = -1;
      if (pl.parameter) {
        if (curParamOrdinal < st.paramWasmIdx.length) pWasm = st.paramWasmIdx[curParamOrdinal];
        curParamOrdinal = curParamOrdinal + 1;
        st.placeParamWasm[p] = pWasm;
      }
      const tl: WasmTypeLayout = this.layouts.of(pl.typeId);
      if (tl.isVoid) continue;
      if (isCell[p]) {
        st.placeCellLocal[p] = st.allocLocal(VAL_I32);
      } else if (needsAddr[p]) {
        const al: number = tl.slotAlign > 0 ? tl.slotAlign : 4;
        st.frameSize = alignUp(st.frameSize, al);
        st.placeFrameOff[p] = st.frameSize;
        st.frameSize = st.frameSize + tl.slotSize;
      } else if (pWasm >= 0) {
        st.placeLocal[p] = pWasm;
      } else {
        st.placeLocal[p] = st.allocLocal(tl.wasmType);
      }
    }

    // Asignar un local Wasm para cada valor IR vN no void
    for (let v: number = 0; v < fn.values.length; v = v + 1) {
      const tl: WasmTypeLayout = this.layouts.of(fn.values[v]);
      if (tl.isVoid) st.valueLocal.push(-1);
      else st.valueLocal.push(st.allocLocal(tl.wasmType));
    }

    // Locales auxiliares
    if (st.frameSize > 0) {
      st.frameSize = alignUp(st.frameSize, 16);
      st.framePtrLocal = st.allocLocal(VAL_I32);
    }
    const retLayout: WasmTypeLayout = this.layouts.of(fn.returns);
    if (st.frameSize > 0 && !retLayout.isVoid) {
      st.retTempLocal = st.allocLocal(retLayout.wasmType);
    }
    if (fn.blocks.length > 1) {
      st.pcLocal = st.allocLocal(VAL_I32);
    }
    st.tmpI32A = st.allocLocal(VAL_I32);
    st.tmpI32B = st.allocLocal(VAL_I32);
    st.tmpF64A = st.allocLocal(VAL_F64);
    st.tmpF64B = st.allocLocal(VAL_F64);

    let code: ByteBuf = new ByteBuf();

    // Prólogo: reservar shadow stack y volcar parámetros direccionados
    if (st.frameSize > 0) {
      code.globalGet(this.rt.globSp);
      code.i32Const(st.frameSize);
      code.u8(OP_I32_SUB);
      code.localTee(st.framePtrLocal);
      code.i32Const(this.rt.stackBottom);
      code.u8(OP_I32_LT_U);
      code.u8(OP_IF); code.u8(BLOCK_VOID);
        code.u8(OP_UNREACHABLE);
      code.u8(OP_END);
      code.localGet(st.framePtrLocal);
      code.globalSet(this.rt.globSp);
      for (let p: number = 0; p < fn.places.length; p = p + 1) {
        if (st.placeFrameOff[p] >= 0 && st.placeParamWasm[p] >= 0) {
          code.localGet(st.framePtrLocal);
          code.localGet(st.placeParamWasm[p]);
          this.layouts.emitStore(code, fn.places[p].typeId, st.placeFrameOff[p]);
        }
      }
    }

    // Emitir bloques básicos
    const nBlocks: number = fn.blocks.length;
    if (nBlocks == 1) {
      this.emitBlock(st, code, 0, -1);
    } else if (nBlocks > 1) {
      code.i32Const(0);
      code.localSet(st.pcLocal);
      code.u8(OP_LOOP); code.u8(BLOCK_VOID);
      for (let b: number = 0; b < nBlocks; b = b + 1) {
        code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
      }
      code.localGet(st.pcLocal);
      code.u8(OP_BR_TABLE);
      code.u32(nBlocks);
      for (let b: number = 0; b < nBlocks; b = b + 1) code.u32(b);
      code.u32(0); // default
      for (let b: number = 0; b < nBlocks; b = b + 1) {
        code.u8(OP_END); // cierra $b_b
        const loopDepth: number = nBlocks - 1 - b;
        this.emitBlock(st, code, b, loopDepth);
      }
      code.u8(OP_END); // cierra $dispatch loop
      // Fallback tras loop si el validador requiere valor en pila
      if (!retLayout.isVoid) {
        code.u8(OP_UNREACHABLE);
      }
    }

    this.mod.setFuncBody(this.funcWasmIdx[fi], st.extraLocals, code);
  }

  emitEpilogueAndReturn(st: ref<FuncCompileState>, code: ref<ByteBuf>, retValIdx: number): void {
    if (st.funcKind == 1) {
      // Generador terminado: done = 1, devolver 0
      code.localGet(st.framePtrLocal); code.i32Const(1); code.mem(OP_I32_STORE, 2, 8);
      code.i32Const(0);
      code.u8(OP_RETURN);
      return;
    }
    if (st.funcKind == 2) {
      // Async terminado: resolver outPromId con caja de 8 bytes (o 0 si void)
      const bodyRetTid: number = st.fn.bodyReturns >= 0 ? st.fn.bodyReturns : st.fn.returns;
      const bodyRetL: WasmTypeLayout = this.layouts.of(bodyRetTid);
      if (bodyRetL.isVoid || retValIdx < 0 || st.valueLocal[retValIdx] < 0) {
        code.localGet(st.framePtrLocal); code.mem(OP_I32_LOAD, 2, 8);
        code.i32Const(0);
        code.call(this.rt.impPromiseResolve);
      } else {
        code.i32Const(8); code.call(this.rt.fnAlloc); code.localTee(st.tmpI32A);
        code.localGet(st.valueLocal[retValIdx]);
        this.emitConvert(code, st.fn.values[retValIdx], bodyRetTid);
        this.layouts.emitStore(code, bodyRetTid, 0);
        code.localGet(st.framePtrLocal); code.mem(OP_I32_LOAD, 2, 8);
        code.localGet(st.tmpI32A);
        code.call(this.rt.impPromiseResolve);
      }
      code.u8(OP_RETURN);
      return;
    }
    const retLayout: WasmTypeLayout = this.layouts.of(st.fn.returns);
    if (retLayout.isVoid) {
      if (st.frameSize > 0) {
        code.localGet(st.framePtrLocal);
        code.i32Const(st.frameSize);
        code.u8(OP_I32_ADD);
        code.globalSet(this.rt.globSp);
      }
      code.u8(OP_RETURN);
      return;
    }
    if (retValIdx >= 0 && st.valueLocal[retValIdx] >= 0) {
      code.localGet(st.valueLocal[retValIdx]);
    } else {
      this.layouts.emitZero(code, retLayout.wasmType);
    }
    if (st.frameSize > 0) {
      code.localSet(st.retTempLocal);
      code.localGet(st.framePtrLocal);
      code.i32Const(st.frameSize);
      code.u8(OP_I32_ADD);
      code.globalSet(this.rt.globSp);
      code.localGet(st.retTempLocal);
    }
    code.u8(OP_RETURN);
  }

  // Desenrolla la función actual por una excepción no atrapada en ella.
  emitExceptionUnwind(st: ref<FuncCompileState>, code: ref<ByteBuf>): void {
    if (st.funcKind == 2) {
      // En función async: limpiar estado de excepción y rechazar la Promise de salida
      code.i32Const(0); code.globalSet(this.rt.globExcActive);
      code.localGet(st.framePtrLocal); code.mem(OP_I32_LOAD, 2, 8);
      code.globalGet(this.rt.globExcVal);
      code.call(this.rt.impPromiseReject);
      code.u8(OP_RETURN);
      return;
    }
    if (st.funcKind == 1) {
      code.localGet(st.framePtrLocal); code.i32Const(1); code.mem(OP_I32_STORE, 2, 8);
      code.i32Const(0);
      code.u8(OP_RETURN);
      return;
    }
    this.emitEpilogueAndReturn(st, code, -1);
  }

  // Comprueba tras una llamada si se propagó una excepción y salta al handler del try o desenrolla la función.
  emitExceptionCheck(st: ref<FuncCompileState>, code: ref<ByteBuf>): void {
    if (!this.hasExceptions) return;
    code.globalGet(this.rt.globExcActive);
    code.u8(OP_IF); code.u8(BLOCK_VOID);
      if (st.curUnwindTarget >= 0 && st.curLoopDepth >= 0) {
        code.i32Const(st.curUnwindTarget);
        code.localSet(st.pcLocal);
        code.u8(OP_BR); code.u32(st.curLoopDepth + 1);
      } else {
        this.emitExceptionUnwind(st, code);
      }
    code.u8(OP_END);
  }

  emitTerminator(st: ref<FuncCompileState>, code: ref<ByteBuf>, blk: rc<IrBlock>, loopDepth: number): void {
    const term: string = blk.terminator;
    if (term == "return") {
      this.emitEpilogueAndReturn(st, code, blk.value);
      return;
    }
    if (term == "jump" || term == "invoke") {
      if (loopDepth >= 0) {
        code.i32Const(blk.targets[0]);
        code.localSet(st.pcLocal);
        code.u8(OP_BR); code.u32(loopDepth);
      }
      return;
    }
    if (term == "suspend") {
      // Guardar próximo pc (resumeBlock), volcar frame y suspender esperando a la Promise blk.value
      code.localGet(st.framePtrLocal);
      code.i32Const(blk.targets[0]);
      code.mem(OP_I32_STORE, 2, 4);
      this.emitSpillFrame(st, code);
      this.emitGetValue(st, code, blk.value);
      code.localGet(st.framePtrLocal);
      code.i32Const(st.stepTableSlot);
      code.call(this.rt.impPromiseAwait);
      code.u8(OP_RETURN);
      return;
    }
    if (term == "cancel") {
      code.localGet(st.framePtrLocal); code.mem(OP_I32_LOAD, 2, 8);
      code.i32Const(0);
      code.call(this.rt.impPromiseReject);
      code.u8(OP_RETURN);
      return;
    }
    if (term == "throw") {
      if (blk.value >= 0) this.emitGetValue(st, code, blk.value);
      else code.i32Const(0);
      code.globalSet(this.rt.globExcVal);
      code.i32Const(1);
      code.globalSet(this.rt.globExcActive);
      const target: number = blk.targets.length > 0 ? blk.targets[0] : st.curUnwindTarget;
      if (target >= 0 && loopDepth >= 0) {
        code.i32Const(target);
        code.localSet(st.pcLocal);
        code.u8(OP_BR); code.u32(loopDepth);
      } else {
        this.emitExceptionUnwind(st, code);
      }
      return;
    }
    if (term == "branch") {
      if (loopDepth >= 0) {
        code.i32Const(blk.targets[0]);
        code.i32Const(blk.targets[1]);
        this.emitGetValue(st, code, blk.value);
        code.u8(OP_SELECT);
        code.localSet(st.pcLocal);
        code.u8(OP_BR); code.u32(loopDepth);
      }
      return;
    }
    if (term == "trap" || term == "unreachable") {
      code.u8(OP_UNREACHABLE);
      return;
    }
    this.fail("Terminador IR no soportado en --target wasm: " + term, blk.source);
    code.u8(OP_UNREACHABLE);
  }

  emitBlock(st: ref<FuncCompileState>, code: ref<ByteBuf>, bi: number, loopDepth: number): void {
    const blk: rc<IrBlock> = st.fn.blocks[bi];
    st.curLoopDepth = loopDepth;
    st.curUnwindTarget = (blk.region >= 0 && blk.region < st.fn.tries.length) ? st.fn.tries[blk.region].handler : -1;
    for (let ii: number = 0; ii < blk.instructions.length; ii = ii + 1) {
      this.emitInstruction(st, code, blk.instructions[ii]);
    }
    this.emitTerminator(st, code, blk, loopDepth);
  }

  emitGetValue(st: ref<FuncCompileState>, code: ref<ByteBuf>, valIdx: number): void {
    if (valIdx < 0 || valIdx >= st.valueLocal.length) { code.i32Const(0); return; }
    const loc: number = st.valueLocal[valIdx];
    if (loc < 0) return;
    code.localGet(loc);
  }

  // Emite en la pila la dirección i32 del slot del place p.
  emitPlaceAddr(st: ref<FuncCompileState>, code: ref<ByteBuf>, pIdx: number): void {
    const pl: rc<IrPlace> = st.fn.places[pIdx];
    if (pl.kind == "local") {
      if (pl.global >= 0) {
        code.i32Const(this.globalAddr[pl.global]);
        return;
      }
      if (st.placeCellLocal[pIdx] >= 0) {
        code.localGet(st.placeCellLocal[pIdx]);
        return;
      }
      if (st.placeFrameOff[pIdx] >= 0) {
        code.localGet(st.framePtrLocal);
        if (st.placeFrameOff[pIdx] > 0) {
          code.i32Const(st.placeFrameOff[pIdx]);
          code.u8(OP_I32_ADD);
        }
        return;
      }
      this.fail("No se puede tomar la dirección de un local sin frame: " + pl.name, pl.source);
      code.i32Const(0);
      return;
    }
    if (pl.kind == "capture") {
      const capIdx: number = pl.field;
      const mode: string = capIdx >= 0 && capIdx < st.fn.captureModes.length ? st.fn.captureModes[capIdx] : "value";
      const off: number = 8 + capIdx * 8;
      code.localGet(st.envLocal);
      if (mode == "shared" || mode == "reference") {
        // El entorno guarda la dirección i32 de la celda/referencia
        code.mem(OP_I32_LOAD, 2, off);
      } else {
        code.i32Const(off);
        code.u8(OP_I32_ADD);
      }
      return;
    }
    if (pl.kind == "deref") {
      // p.base guarda un puntero i32 (ref/constRef/ptr/rc) que apunta al slot destino.
      this.emitLoadPlace(st, code, pl.base);
      return;
    }
    if (pl.kind == "field") {
      // Cargar el puntero del bloque record o box de interfaz desde p.base y sumar offset del campo.
      this.emitLoadPlace(st, code, pl.base);
      const baseType: number = this.layouts.unwrapReadonly(st.fn.places[pl.base].typeId);
      const baseDef: rc<IrType> = this.layouts.shape(baseType);
      if (baseDef.kind == "interface" || baseDef.kind == "intersection") {
        const fieldName: string = pl.field >= 0 && pl.field < baseDef.names.length ? baseDef.names[pl.field] : "";
        let candTids: number[] = [];
        let candOffs: number[] = [];
        let candIsRc: boolean[] = [];
        for (let tid: number = 0; tid < this.project.typeDefinitions.length; tid = tid + 1) {
          const td: rc<IrType> = this.project.typeDefinitions[tid];
          let isRc: boolean = false;
          let recTid: number = tid;
          if (td.kind == "rc" || td.kind == "constRc") {
            isRc = true;
            recTid = this.layouts.unwrapMemory(tid);
          } else if (td.kind != "record") {
            continue;
          }
          const recDef: rc<IrType> = this.layouts.shape(recTid);
          if (recDef.kind != "record") continue;
          const fi: number = indexOfStr(recDef.names, fieldName);
          if (fi < 0) continue;
          let hasAll: boolean = true;
          for (let nf: number = 0; nf < baseDef.names.length; nf = nf + 1) {
            if (indexOfStr(recDef.names, baseDef.names[nf]) < 0) { hasAll = false; break; }
          }
          if (!hasAll) continue;
          candTids.push(tid);
          candOffs.push(this.layouts.of(recTid).fieldOffsets[fi]);
          candIsRc.push(isRc);
        }
        const boxLoc: number = st.allocLocal(VAL_I32);
        const tagLoc: number = st.allocLocal(VAL_I32);
        const ptrLoc: number = st.allocLocal(VAL_I32);
        code.localSet(boxLoc);
        code.localGet(boxLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(tagLoc);
        code.localGet(boxLoc); code.mem(OP_I32_LOAD, 2, 8); code.localSet(ptrLoc);
        let allSame: boolean = candTids.length > 0;
        for (let c: number = 1; c < candTids.length; c = c + 1) {
          if (candOffs[c] != candOffs[0] || candIsRc[c] != candIsRc[0]) { allSame = false; break; }
        }
        if (allSame) {
          code.localGet(ptrLoc);
          if (candIsRc[0]) code.mem(OP_I32_LOAD, 2, 0);
          if (candOffs[0] > 0) { code.i32Const(candOffs[0]); code.u8(OP_I32_ADD); }
          return;
        }
        const addrLoc: number = st.allocLocal(VAL_I32);
        code.localGet(ptrLoc); code.localSet(addrLoc);
        code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
          for (let c: number = 0; c < candTids.length; c = c + 1) {
            code.localGet(tagLoc); code.i32Const(candTids[c]); code.u8(OP_I32_EQ);
            code.u8(OP_IF); code.u8(BLOCK_VOID);
              code.localGet(ptrLoc);
              if (candIsRc[c]) code.mem(OP_I32_LOAD, 2, 0);
              if (candOffs[c] > 0) { code.i32Const(candOffs[c]); code.u8(OP_I32_ADD); }
              code.localSet(addrLoc);
              code.u8(OP_BR); code.u32(1);
            code.u8(OP_END);
          }
        code.u8(OP_END);
        code.localGet(addrLoc);
        return;
      }
      const bl: WasmTypeLayout = this.layouts.of(baseType);
      const off: number = pl.field >= 0 && pl.field < bl.fieldOffsets.length ? bl.fieldOffsets[pl.field] : 0;
      if (off > 0) {
        code.i32Const(off);
        code.u8(OP_I32_ADD);
      }
      return;
    }
    if (pl.kind == "index") {
      // Cargar el puntero del array desde p.base y calcular dirección del elemento con bounds check.
      this.emitLoadPlace(st, code, pl.base);
      const idxType: number = st.fn.values[pl.index];
      this.emitGetValue(st, code, pl.index);
      this.emitToI32(code, idxType);
      const elemLayout: WasmTypeLayout = this.layouts.of(pl.typeId);
      code.i32Const(elemLayout.slotSize > 0 ? elemLayout.slotSize : 4);
      code.call(this.rt.fnArrGetAddr);
      return;
    }
    if (pl.kind == "checkedView") {
      const parentType: number = this.layouts.unwrapReadonly(st.fn.places[pl.base].typeId);
      const parentKind: string = this.layouts.shape(parentType).kind;
      if (parentKind == "Optional" || parentKind == "Result" || parentKind == "sum" || parentKind == "interface") {
        this.emitLoadPlace(st, code, pl.base);
        code.i32Const(8);
        code.u8(OP_I32_ADD);
        return;
      }
      this.emitPlaceAddr(st, code, pl.base);
      return;
    }
    this.fail("Tipo de place no soportado en --target wasm: " + pl.kind, pl.source);
    code.i32Const(0);
  }

  emitLoadPlace(st: ref<FuncCompileState>, code: ref<ByteBuf>, pIdx: number): void {
    const pl: rc<IrPlace> = st.fn.places[pIdx];
    const tl: WasmTypeLayout = this.layouts.of(pl.typeId);
    if (tl.isVoid) return;
    if (pl.kind == "capture") {
      const capIdx: number = pl.field;
      const mode: string = capIdx >= 0 && capIdx < st.fn.captureModes.length ? st.fn.captureModes[capIdx] : "value";
      if (mode == "self") {
        code.localGet(st.envLocal);
        return;
      }
    }
    if (pl.kind == "local" && pl.global < 0 && st.placeLocal[pIdx] >= 0) {
      code.localGet(st.placeLocal[pIdx]);
      return;
    }
    if (pl.kind == "index") {
      const baseType: number = this.layouts.unwrapMemory(st.fn.places[pl.base].typeId);
      if (this.layouts.of(baseType).isString) {
        this.emitLoadPlace(st, code, pl.base);
        const idxType: number = st.fn.values[pl.index];
        this.emitGetValue(st, code, pl.index);
        this.emitToI32(code, idxType);
        code.localTee(st.tmpI32B);
        code.localGet(st.tmpI32B);
        code.i32Const(1); code.u8(OP_I32_ADD);
        code.call(this.rt.fnStrSlice);
        return;
      }
    }
    this.emitPlaceAddr(st, code, pIdx);
    this.layouts.emitLoad(code, pl.typeId, 0);
  }

  emitStorePlace(st: ref<FuncCompileState>, code: ref<ByteBuf>, pIdx: number, valIdx: number): void {
    const pl: rc<IrPlace> = st.fn.places[pIdx];
    const tl: WasmTypeLayout = this.layouts.of(pl.typeId);
    if (tl.isVoid) return;
    if (pl.kind == "local" && pl.global < 0 && st.placeLocal[pIdx] >= 0) {
      this.emitGetValue(st, code, valIdx);
      code.localSet(st.placeLocal[pIdx]);
      return;
    }
    this.emitPlaceAddr(st, code, pIdx);
    this.emitGetValue(st, code, valIdx);
    this.layouts.emitStore(code, pl.typeId, 0);
  }

  emitToI32(code: ref<ByteBuf>, typeId: number): void {
    const l: WasmTypeLayout = this.layouts.of(typeId);
    if (l.wasmType == VAL_I32) return;
    if (l.wasmType == VAL_I64) { code.u8(OP_I32_WRAP_I64); return; }
    if (l.wasmType == VAL_F32) { code.u8(OP_I32_TRUNC_F32_S); return; }
    if (l.wasmType == VAL_F64) { code.u8(OP_I32_TRUNC_F64_S); return; }
  }

  emitToF64(code: ref<ByteBuf>, typeId: number): void {
    const l: WasmTypeLayout = this.layouts.of(typeId);
    if (l.wasmType == VAL_F64) return;
    if (l.wasmType == VAL_F32) { code.u8(OP_F64_PROMOTE_F32); return; }
    if (l.wasmType == VAL_I64) { code.u8(l.isSigned ? OP_F64_CONVERT_I64_S : OP_F64_CONVERT_I64_U); return; }
    if (l.wasmType == VAL_I32) { code.u8(l.isSigned ? OP_F64_CONVERT_I32_S : OP_F64_CONVERT_I32_U); return; }
  }

  emitToString(st: ref<FuncCompileState>, code: ref<ByteBuf>, valIdx: number): void {
    const tid: number = st.fn.values[valIdx];
    const innerTid: number = this.layouts.unwrapMemory(tid);
    const l: WasmTypeLayout = this.layouts.of(innerTid);
    this.emitGetValue(st, code, valIdx);
    // Si venía por referencia (ref/constRef), desreferenciar primero
    const rawKind: string = this.layouts.shape(tid).kind;
    if (rawKind == "ref" || rawKind == "constRef") {
      this.layouts.emitLoad(code, innerTid, 0);
    }
    if (l.isString) return;
    if (l.isBool) { code.call(this.rt.fnBoolToStr); return; }
    if (l.wasmType == VAL_I64) { code.call(this.rt.fnI64ToStr); return; }
    const innerDef: rc<IrType> = this.layouts.shape(innerTid);
    if (innerDef.kind == "Optional" && innerDef.arguments.length > 0) {
      const optInner: number = innerDef.arguments[0];
      const optLoc: number = st.allocLocal(VAL_I32);
      code.localSet(optLoc);
      code.localGet(optLoc); code.mem(OP_I32_LOAD, 2, 0); code.i32Const(1); code.u8(OP_I32_EQ);
      code.u8(OP_IF); code.u8(VAL_I32);
        code.localGet(optLoc); this.layouts.emitLoad(code, optInner, 8);
        this.emitStackValToString(code, optInner);
      code.u8(OP_ELSE);
        code.localGet(optLoc); code.mem(OP_I32_LOAD, 2, 0); code.i32Const(2); code.u8(OP_I32_EQ);
        code.u8(OP_IF); code.u8(VAL_I32);
          code.i32Const(this.rt.strNullPtr);
        code.u8(OP_ELSE);
          code.i32Const(this.rt.strUndefinedPtr);
        code.u8(OP_END);
      code.u8(OP_END);
      return;
    }
    if (l.isFloat || l.isInt) {
      this.emitToF64(code, innerTid);
      code.call(this.rt.fnF64ToStr);
      return;
    }
    // Fallback para objetos/null
    code.u8(OP_DROP);
    code.i32Const(this.rt.internString("[object]"));
  }

  // Emite conversión entre dos tipos numéricos/booleanos del IR.
  emitConvert(code: ref<ByteBuf>, fromId: number, toId: number): void {
    const fromL: WasmTypeLayout = this.layouts.of(fromId);
    const toL: WasmTypeLayout = this.layouts.of(toId);
    if (fromL.isVoid || toL.isVoid) return;
    if (fromL.wasmType == toL.wasmType) {
      // Aplicar máscara de ancho si el destino es i8/u8/i16/u16
      if (toL.isInt && toL.bits == 8) {
        if (toL.isSigned) code.u8(OP_I32_EXTEND8_S);
        else { code.i32Const(255); code.u8(OP_I32_AND); }
      } else if (toL.isInt && toL.bits == 16) {
        if (toL.isSigned) code.u8(OP_I32_EXTEND16_S);
        else { code.i32Const(65535); code.u8(OP_I32_AND); }
      } else if (toL.isBool && !fromL.isBool) {
        code.i32Const(0); code.u8(OP_I32_NE);
      }
      return;
    }
    if (toL.isBool) {
      if (fromL.wasmType == VAL_I64) { code.i64Const(0 as i64); code.u8(OP_I64_NE); return; }
      if (fromL.wasmType == VAL_F32) { code.f32Const(0); code.u8(OP_F32_NE); return; }
      if (fromL.wasmType == VAL_F64) { code.f64Const(0); code.u8(OP_F64_NE); return; }
      code.i32Const(0); code.u8(OP_I32_NE); return;
    }
    if (toL.wasmType == VAL_F64) {
      this.emitToF64(code, fromId);
      return;
    }
    if (toL.wasmType == VAL_F32) {
      if (fromL.wasmType == VAL_F64) { code.u8(OP_F32_DEMOTE_F64); return; }
      if (fromL.wasmType == VAL_I64) { code.u8(fromL.isSigned ? OP_F32_CONVERT_I64_S : OP_F32_CONVERT_I64_U); return; }
      code.u8(fromL.isSigned ? OP_F32_CONVERT_I32_S : OP_F32_CONVERT_I32_U); return;
    }
    if (toL.wasmType == VAL_I64) {
      if (fromL.wasmType == VAL_I32) { code.u8(fromL.isSigned ? OP_I64_EXTEND_I32_S : OP_I64_EXTEND_I32_U); return; }
      if (fromL.wasmType == VAL_F32) { code.u8(toL.isSigned ? OP_I64_TRUNC_F32_S : OP_I64_TRUNC_F32_U); return; }
      code.u8(toL.isSigned ? OP_I64_TRUNC_F64_S : OP_I64_TRUNC_F64_U); return;
    }
    // Destino VAL_I32
    if (fromL.wasmType == VAL_I64) { code.u8(OP_I32_WRAP_I64); }
    else if (fromL.wasmType == VAL_F32) { code.u8(toL.isSigned ? OP_I32_TRUNC_F32_S : OP_I32_TRUNC_F32_U); }
    else if (fromL.wasmType == VAL_F64) { code.u8(toL.isSigned ? OP_I32_TRUNC_F64_S : OP_I32_TRUNC_F64_U); }
    if (toL.isInt && toL.bits == 8) {
      if (toL.isSigned) code.u8(OP_I32_EXTEND8_S);
      else { code.i32Const(255); code.u8(OP_I32_AND); }
    } else if (toL.isInt && toL.bits == 16) {
      if (toL.isSigned) code.u8(OP_I32_EXTEND16_S);
      else { code.i32Const(65535); code.u8(OP_I32_AND); }
    }
  }

  emitInstruction(st: ref<FuncCompileState>, code: ref<ByteBuf>, ins: rc<IrInstruction>): void {
    const op: string = ins.op;
    const resLoc: number = ins.result >= 0 ? st.valueLocal[ins.result] : -1;

    if (op == "endBorrow" || op == "dropValue" || op == "dropRemaining" || op == "dropFrame") {
      return;
    }
    if (op == "store") {
      this.emitStorePlace(st, code, ins.place, ins.operands[0]);
      return;
    }
    if (op == "load" || op == "move") {
      if (resLoc < 0) return;
      this.emitLoadPlace(st, code, ins.place);
      code.localSet(resLoc);
      return;
    }
    if (op == "address" || op == "borrow") {
      if (resLoc < 0) return;
      this.emitPlaceAddr(st, code, ins.place);
      code.localSet(resLoc);
      return;
    }
    if (op == "cell") {
      // Aloja una celda compartida en heap y guarda su puntero i32 en placeCellLocal[ins.place].
      const pl: rc<IrPlace> = st.fn.places[ins.place];
      if (st.funcKind != 0 && pl.parameter && ins.place < st.cellFrameOff.length && st.cellFrameOff[ins.place] >= 0 && ins.text != "copy") {
        return;
      }
      const cellLoc: number = st.placeCellLocal[ins.place];
      const tl: WasmTypeLayout = this.layouts.of(pl.typeId);
      const sz: number = tl.slotSize > 8 ? tl.slotSize : 8;
      code.i32Const(sz); code.call(this.rt.fnAlloc); code.localSet(st.tmpI32A);
      if (cellLoc >= 0) {
        if (ins.text == "copy") {
          // Si ya existía una celda previa, copiar su valor; si no y era parámetro, copiar el parámetro
          code.localGet(cellLoc);
          code.u8(OP_IF); code.u8(BLOCK_VOID);
            code.localGet(st.tmpI32A);
            code.localGet(cellLoc);
            this.layouts.emitLoad(code, pl.typeId, 0);
            this.layouts.emitStore(code, pl.typeId, 0);
          code.u8(OP_ELSE);
            if (st.funcKind == 0 && st.placeParamWasm[ins.place] >= 0) {
              code.localGet(st.tmpI32A);
              code.localGet(st.placeParamWasm[ins.place]);
              this.layouts.emitStore(code, pl.typeId, 0);
            }
          code.u8(OP_END);
        } else if (st.funcKind == 0 && st.placeParamWasm[ins.place] >= 0) {
          code.localGet(st.tmpI32A);
          code.localGet(st.placeParamWasm[ins.place]);
          this.layouts.emitStore(code, pl.typeId, 0);
        }
        code.localGet(st.tmpI32A);
        code.localSet(cellLoc);
      }
      return;
    }
    if (op == "share") {
      if (resLoc < 0) return;
      this.emitPlaceAddr(st, code, ins.place);
      code.localSet(resLoc);
      return;
    }
    if (op == "constant") {
      if (resLoc < 0) return;
      const tl: WasmTypeLayout = this.layouts.of(ins.typeId);
      if (tl.isString) {
        code.i32Const(this.rt.internString(ins.text));
      } else if (tl.isBool) {
        code.i32Const(ins.text == "true" ? 1 : 0);
      } else if (tl.wasmType == VAL_F64) {
        code.f64Const(parseNumberLiteral(ins.text));
      } else if (tl.wasmType == VAL_F32) {
        code.f32Const(parseNumberLiteral(ins.text));
      } else if (tl.wasmType == VAL_I64) {
        code.i64Const(parseI64Literal(ins.text));
      } else {
        code.i32Const(parseNumberLiteral(ins.text));
      }
      code.localSet(resLoc);
      return;
    }
    if (op == "convert") {
      if (resLoc < 0) return;
      const srcId: number = st.fn.values[ins.operands[0]];
      const srcL: WasmTypeLayout = this.layouts.of(srcId);
      const dstL: WasmTypeLayout = this.layouts.of(ins.typeId);
      const dstDef: rc<IrType> = this.layouts.shape(ins.typeId);
      const needDeref: boolean = srcL.isPointerLike && !dstL.isPointerLike;
      const effSrcId: number = needDeref ? this.layouts.unwrapMemory(srcId) : srcId;
      // Conversión de un valor concreto a una unión (sum)
      if (dstDef.kind == "sum" && this.layouts.shape(effSrcId).kind != "sum") {
        const tagList: number[] = dstDef.variants.length > 0 ? dstDef.variants : dstDef.arguments;
        const tag: number = indexOfNum(tagList, effSrcId);
        code.i32Const(dstL.bodySize); code.call(this.rt.fnAlloc); code.localSet(st.tmpI32A);
        code.localGet(st.tmpI32A); code.i32Const(tag >= 0 ? tag : 0); code.mem(OP_I32_STORE, 2, 0);
        code.localGet(st.tmpI32A);
        this.emitGetValue(st, code, ins.operands[0]);
        if (needDeref) this.layouts.emitLoad(code, effSrcId, 0);
        this.layouts.emitStore(code, effSrcId, 8);
        code.localGet(st.tmpI32A);
        code.localSet(resLoc);
        return;
      }
      // Conversión de un valor T a Optional<T>
      if (dstDef.kind == "Optional" && this.layouts.shape(effSrcId).kind != "Optional") {
        const innerOpt: number = dstDef.arguments.length > 0 ? dstDef.arguments[0] : effSrcId;
        code.i32Const(dstL.bodySize > 0 ? dstL.bodySize : 16); code.call(this.rt.fnAlloc); code.localSet(st.tmpI32A);
        code.localGet(st.tmpI32A); code.i32Const(1); code.mem(OP_I32_STORE, 2, 0);
        code.localGet(st.tmpI32A);
        this.emitGetValue(st, code, ins.operands[0]);
        if (needDeref) this.layouts.emitLoad(code, effSrcId, 0);
        this.emitConvert(code, effSrcId, innerOpt);
        this.layouts.emitStore(code, innerOpt, 8);
        code.localGet(st.tmpI32A);
        code.localSet(resLoc);
        return;
      }
      // Conversión de rc<Concrete> -> rc<Interface> (envuelve en box de interfaz y en rc)
      if ((dstDef.kind == "rc" || dstDef.kind == "constRc") && dstDef.arguments.length > 0) {
        const dstInner: number = dstDef.arguments[0];
        const dstInnerKind: string = this.layouts.shape(dstInner).kind;
        const srcRawKind: string = this.layouts.shape(srcId).kind;
        const srcInner: number = this.layouts.unwrapMemory(srcId);
        if ((dstInnerKind == "interface" || dstInnerKind == "intersection")
            && this.layouts.shape(srcInner).kind != "interface" && this.layouts.shape(srcInner).kind != "intersection") {
          const rcInLoc: number = st.allocLocal(VAL_I32);
          const boxLoc: number = st.allocLocal(VAL_I32);
          const rcOutLoc: number = st.allocLocal(VAL_I32);
          this.emitGetValue(st, code, ins.operands[0]);
          code.localSet(rcInLoc);
          code.i32Const(16); code.call(this.rt.fnAlloc); code.localSet(boxLoc);
          code.localGet(boxLoc);
          if (srcRawKind == "rc" || srcRawKind == "constRc") {
            code.localGet(rcInLoc); code.mem(OP_I32_LOAD, 2, 8);
          } else {
            code.i32Const(srcInner);
          }
          code.mem(OP_I32_STORE, 2, 0);
          code.localGet(boxLoc);
          code.localGet(rcInLoc);
          if (srcL.isPointerLike) this.layouts.emitLoad(code, srcInner, 0);
          this.layouts.emitStore(code, srcInner, 8);
          code.i32Const(16); code.call(this.rt.fnAlloc); code.localSet(rcOutLoc);
          code.localGet(rcOutLoc); code.localGet(boxLoc); code.mem(OP_I32_STORE, 2, 0);
          code.localGet(rcOutLoc); code.localGet(boxLoc); code.mem(OP_I32_LOAD, 2, 0); code.mem(OP_I32_STORE, 2, 8);
          code.localGet(rcOutLoc); code.localSet(resLoc);
          return;
        }
      }
      // Conversión de un valor concreto a una interfaz (box: [concreteTypeId en +0][valor en +8])
      if ((dstDef.kind == "interface" || dstDef.kind == "intersection")
          && this.layouts.shape(effSrcId).kind != "interface" && this.layouts.shape(effSrcId).kind != "intersection") {
        const srcRawKind: string = this.layouts.shape(srcId).kind;
        code.i32Const(dstL.bodySize > 0 ? dstL.bodySize : 16); code.call(this.rt.fnAlloc); code.localSet(st.tmpI32A);
        code.localGet(st.tmpI32A);
        if (srcRawKind == "rc" || srcRawKind == "constRc") {
          this.emitGetValue(st, code, ins.operands[0]);
          code.mem(OP_I32_LOAD, 2, 8);
        } else {
          code.i32Const(effSrcId);
        }
        code.mem(OP_I32_STORE, 2, 0);
        code.localGet(st.tmpI32A);
        this.emitGetValue(st, code, ins.operands[0]);
        if (needDeref) this.layouts.emitLoad(code, effSrcId, 0);
        this.layouts.emitStore(code, effSrcId, 8);
        code.localGet(st.tmpI32A);
        code.localSet(resLoc);
        return;
      }
      this.emitGetValue(st, code, ins.operands[0]);
      if (needDeref) this.layouts.emitLoad(code, effSrcId, 0);
      this.emitConvert(code, effSrcId, ins.typeId);
      code.localSet(resLoc);
      return;
    }
    if (op == "unary") {
      if (resLoc < 0) return;
      const srcId: number = st.fn.values[ins.operands[0]];
      const l: WasmTypeLayout = this.layouts.of(srcId);
      this.emitGetValue(st, code, ins.operands[0]);
      if (ins.text == "!") {
        code.u8(OP_I32_EQZ);
      } else if (ins.text == "-") {
        if (l.wasmType == VAL_F64) code.u8(OP_F64_NEG);
        else if (l.wasmType == VAL_F32) code.u8(OP_F32_NEG);
        else if (l.wasmType == VAL_I64) {
          const tmp64: number = st.allocLocal(VAL_I64);
          code.localSet(tmp64);
          code.i64Const(0 as i64);
          code.localGet(tmp64);
          code.u8(OP_I64_SUB);
        } else {
          code.localSet(st.tmpI32A);
          code.i32Const(0);
          code.localGet(st.tmpI32A);
          code.u8(OP_I32_SUB);
        }
      } else if (ins.text == "~") {
        if (l.wasmType == VAL_F64) {
          code.u8(OP_I32_TRUNC_F64_S);
          code.i32Const(-1); code.u8(OP_I32_XOR);
          code.u8(OP_F64_CONVERT_I32_S);
        } else if (l.wasmType == VAL_I64) {
          code.i64Const(-1 as i64); code.u8(OP_I64_XOR);
        } else {
          code.i32Const(-1); code.u8(OP_I32_XOR);
        }
      }
      code.localSet(resLoc);
      return;
    }
    if (op == "binary") {
      if (resLoc < 0) return;
      this.emitBinary(st, code, ins, resLoc);
      return;
    }
    if (op == "own") {
      // own(val): aloja 16 bytes [val en +0 (hasta 8B)][concreteTypeId en +8 (i32)] para ptr<T>/rc<T>
      if (resLoc < 0) return;
      const srcId: number = st.fn.values[ins.operands[0]];
      code.i32Const(16);
      code.call(this.rt.fnAlloc);
      code.localTee(st.tmpI32A);
      this.emitGetValue(st, code, ins.operands[0]);
      this.layouts.emitStore(code, srcId, 0);
      code.localGet(st.tmpI32A);
      code.i32Const(srcId);
      code.mem(OP_I32_STORE, 2, 8);
      code.localGet(st.tmpI32A);
      code.localSet(resLoc);
      return;
    }
    if (op == "emptyRecord") {
      if (resLoc < 0) return;
      const rl: WasmTypeLayout = this.layouts.of(ins.typeId);
      code.i32Const(rl.bodySize > 0 ? rl.bodySize : 8);
      code.call(this.rt.fnAlloc);
      code.localSet(resLoc);
      return;
    }
    if (op == "record" || op == "variant") {
      if (resLoc < 0) return;
      const def: rc<IrType> = this.layouts.shape(ins.typeId);
      const rl: WasmTypeLayout = this.layouts.of(ins.typeId);
      code.i32Const(rl.bodySize > 0 ? rl.bodySize : 8);
      code.call(this.rt.fnAlloc);
      code.localSet(st.tmpI32A);
      for (let k: number = 0; k < ins.names.length; k = k + 1) {
        const fi: number = indexOfStr(def.names, ins.names[k]);
        if (fi < 0) continue;
        const off: number = rl.fieldOffsets[fi];
        code.localGet(st.tmpI32A);
        this.emitGetValue(st, code, ins.operands[k]);
        this.layouts.emitStore(code, def.fields[fi], off);
      }
      if (op == "variant" && def.tag != "") {
        const ki: number = indexOfStr(def.names, "kind");
        if (ki >= 0 && indexOfStr(ins.names, "kind") < 0) {
          code.localGet(st.tmpI32A);
          code.i32Const(this.rt.internString(def.tag));
          this.layouts.emitStore(code, def.fields[ki], rl.fieldOffsets[ki]);
        }
      }
      // Inicializar campos Optional omitidos a none()
      for (let fi: number = 0; fi < def.fields.length; fi = fi + 1) {
        if (indexOfStr(ins.names, def.names[fi]) >= 0) continue;
        if (this.layouts.shape(def.fields[fi]).kind == "Optional") {
          const ol: WasmTypeLayout = this.layouts.of(def.fields[fi]);
          code.localGet(st.tmpI32A);
          code.i32Const(ol.bodySize); code.call(this.rt.fnAlloc);
          code.localTee(st.tmpI32B);
          code.i32Const(0); code.mem(OP_I32_STORE, 2, 0);
          code.localGet(st.tmpI32B);
          this.layouts.emitStore(code, def.fields[fi], rl.fieldOffsets[fi]);
        }
      }
      code.localGet(st.tmpI32A);
      code.localSet(resLoc);
      return;
    }
    if (op == "aggregate") {
      if (resLoc < 0) return;
      const def: rc<IrType> = this.layouts.shape(ins.typeId);
      if (def.kind == "tuple" || def.kind == "pack") {
        const tl: WasmTypeLayout = this.layouts.of(ins.typeId);
        code.i32Const(tl.bodySize > 0 ? tl.bodySize : 8);
        code.call(this.rt.fnAlloc);
        code.localSet(st.tmpI32A);
        for (let k: number = 0; k < ins.operands.length && k < def.arguments.length; k = k + 1) {
          code.localGet(st.tmpI32A);
          this.emitGetValue(st, code, ins.operands[k]);
          this.layouts.emitStore(code, def.arguments[k], tl.fieldOffsets[k]);
        }
        code.localGet(st.tmpI32A);
        code.localSet(resLoc);
        return;
      }
      // Array o fixedArray
      const elemType: number = def.arguments.length > 0 ? def.arguments[0] : -1;
      const elemLayout: WasmTypeLayout = elemType >= 0 ? this.layouts.of(elemType) : this.layouts.of(ins.typeId);
      const elemSz: number = elemLayout.slotSize > 0 ? elemLayout.slotSize : 4;
      const cap: number = ins.operands.length > 4 ? ins.operands.length : 4;
      code.i32Const(cap);
      code.i32Const(elemSz);
      code.call(this.rt.fnArrNew);
      code.localSet(st.tmpI32A);
      for (let k: number = 0; k < ins.operands.length; k = k + 1) {
        const kindTag: string = k < ins.names.length ? ins.names[k] : "value";
        if (kindTag == "spread") {
          // Copiar todos los elementos del array spread
          this.emitGetValue(st, code, ins.operands[k]);
          code.localSet(st.tmpI32B);
          const idxLoc: number = st.allocLocal(VAL_I32);
          const lenLoc: number = st.allocLocal(VAL_I32);
          code.localGet(st.tmpI32B); code.mem(OP_I32_LOAD, 2, 0); code.localSet(lenLoc);
          code.i32Const(0); code.localSet(idxLoc);
          code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
            code.u8(OP_LOOP); code.u8(BLOCK_VOID);
              code.localGet(idxLoc); code.localGet(lenLoc); code.u8(OP_I32_GE_S); code.u8(OP_BR_IF); code.u32(1);
              code.localGet(st.tmpI32A); code.i32Const(elemSz); code.call(this.rt.fnArrPushSlot);
              code.localGet(st.tmpI32B); code.localGet(idxLoc); code.i32Const(elemSz); code.call(this.rt.fnArrGetAddr);
              this.layouts.emitLoad(code, elemType, 0);
              this.layouts.emitStore(code, elemType, 0);
              code.localGet(idxLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.localSet(idxLoc);
              code.u8(OP_BR); code.u32(0);
            code.u8(OP_END);
          code.u8(OP_END);
        } else {
          code.localGet(st.tmpI32A); code.i32Const(elemSz); code.call(this.rt.fnArrPushSlot);
          this.emitGetValue(st, code, ins.operands[k]);
          this.layouts.emitStore(code, elemType, 0);
        }
      }
      code.localGet(st.tmpI32A);
      code.localSet(resLoc);
      return;
    }
    if (op == "none") {
      if (resLoc < 0) return;
      const ol: WasmTypeLayout = this.layouts.of(ins.typeId);
      code.i32Const(ol.bodySize > 0 ? ol.bodySize : 16);
      code.call(this.rt.fnAlloc);
      code.localTee(st.tmpI32A);
      code.i32Const(ins.text == "null" ? 2 : 0);
      code.mem(OP_I32_STORE, 2, 0);
      code.localGet(st.tmpI32A);
      code.localSet(resLoc);
      return;
    }
    if (op == "some") {
      if (resLoc < 0) return;
      const ol: WasmTypeLayout = this.layouts.of(ins.typeId);
      const innerType: number = this.layouts.shape(ins.typeId).arguments[0];
      code.i32Const(ol.bodySize > 0 ? ol.bodySize : 16);
      code.call(this.rt.fnAlloc);
      code.localTee(st.tmpI32A);
      code.i32Const(1);
      code.mem(OP_I32_STORE, 2, 0);
      code.localGet(st.tmpI32A);
      this.emitGetValue(st, code, ins.operands[0]);
      this.layouts.emitStore(code, innerType, 8);
      code.localGet(st.tmpI32A);
      code.localSet(resLoc);
      return;
    }
    if (op == "result") {
      if (resLoc < 0) return;
      const rl: WasmTypeLayout = this.layouts.of(ins.typeId);
      const isErr: boolean = ins.text == "Err";
      const valType: number = st.fn.values[ins.operands[0]];
      code.i32Const(rl.bodySize > 0 ? rl.bodySize : 16);
      code.call(this.rt.fnAlloc);
      code.localTee(st.tmpI32A);
      code.i32Const(isErr ? 0 : 1);
      code.mem(OP_I32_STORE, 2, 0);
      code.localGet(st.tmpI32A);
      this.emitGetValue(st, code, ins.operands[0]);
      this.layouts.emitStore(code, valType, 8);
      code.localGet(st.tmpI32A);
      code.localSet(resLoc);
      return;
    }
    if (op == "isPresent") {
      if (resLoc < 0) return;
      const opTid: number = st.fn.values[ins.operands[0]];
      this.emitGetValue(st, code, ins.operands[0]);
      this.emitDerefToInner(code, opTid);
      code.mem(OP_I32_LOAD, 2, 0); // tag: 0=none, 1=some, 2=null
      if (ins.text == "?null") { code.i32Const(2); code.u8(OP_I32_EQ); }
      else if (ins.text == "?undefined") { code.i32Const(0); code.u8(OP_I32_EQ); }
      else { code.i32Const(1); code.u8(OP_I32_EQ); }
      code.localSet(resLoc);
      return;
    }
    if (op == "unwrap") {
      if (resLoc < 0) return;
      const opTid: number = st.fn.values[ins.operands[0]];
      this.emitGetValue(st, code, ins.operands[0]);
      this.emitDerefToInner(code, opTid);
      code.localTee(st.tmpI32A);
      // Verificar que tag == 1 (presente / Ok)
      code.mem(OP_I32_LOAD, 2, 0);
      code.i32Const(1); code.u8(OP_I32_NE);
      code.u8(OP_IF); code.u8(BLOCK_VOID); code.u8(OP_UNREACHABLE); code.u8(OP_END);
      code.localGet(st.tmpI32A);
      this.layouts.emitLoad(code, ins.typeId, 8);
      code.localSet(resLoc);
      return;
    }
    if (op == "property") {
      if (resLoc < 0) return;
      const opTid: number = st.fn.values[ins.operands[0]];
      const innerTid: number = this.layouts.unwrapMemory(opTid);
      const innerDef: rc<IrType> = this.layouts.shape(innerTid);
      if (ins.text == "length" || ins.text == "size") {
        if (innerDef.kind == "tuple" || innerDef.kind == "pack") {
          code.f64Const(innerDef.arguments.length);
          code.localSet(resLoc);
          return;
        }
        this.emitGetValue(st, code, ins.operands[0]);
        this.emitDerefToInner(code, opTid);
        // Tanto string como array tienen su longitud i32 en offset 0
        code.mem(OP_I32_LOAD, 2, 0);
        const rl: WasmTypeLayout = this.layouts.of(ins.typeId);
        if (rl.wasmType == VAL_F64) code.u8(OP_F64_CONVERT_I32_S);
        else if (rl.wasmType == VAL_I64) code.u8(OP_I64_EXTEND_I32_S);
        code.localSet(resLoc);
        return;
      }
      if (ins.text == "ok") {
        this.emitGetValue(st, code, ins.operands[0]);
        this.emitDerefToInner(code, opTid);
        code.mem(OP_I32_LOAD, 2, 0);
        code.i32Const(1); code.u8(OP_I32_EQ);
        code.localSet(resLoc);
        return;
      }
      if (ins.text == "kind") {
        this.emitGetValue(st, code, ins.operands[0]);
        this.emitDerefToInner(code, opTid);
        code.mem(OP_I32_LOAD, 2, 0);
        code.i32Const(1); code.u8(OP_I32_EQ);
        code.u8(OP_IF); code.u8(VAL_I32);
          code.i32Const(this.rt.internString(innerDef.kind == "Optional" ? "Some" : "Ok"));
        code.u8(OP_ELSE);
          code.i32Const(this.rt.internString(innerDef.kind == "Optional" ? "None" : "Err"));
        code.u8(OP_END);
        code.localSet(resLoc);
        return;
      }
      this.fail("Propiedad IR no soportada en --target wasm: " + ins.text, ins.source);
      return;
    }
    if (op == "extractIndex") {
      if (resLoc < 0) return;
      const baseOpTid: number = st.fn.values[ins.operands[0]];
      const baseTid: number = this.layouts.unwrapMemory(baseOpTid);
      const baseDef: rc<IrType> = this.layouts.shape(baseTid);
      if (baseDef.kind == "tuple" || baseDef.kind == "pack") {
        // Índice literal en tupla
        let idx: number = 0;
        for (let bi: number = 0; bi < st.fn.blocks.length; bi = bi + 1) {
          const blk: rc<IrBlock> = st.fn.blocks[bi];
          for (let ii: number = 0; ii < blk.instructions.length; ii = ii + 1) {
            if (blk.instructions[ii].result == ins.operands[1] && blk.instructions[ii].op == "constant") {
              idx = Math.floor(parseNumberLiteral(blk.instructions[ii].text));
            }
          }
        }
        const bl: WasmTypeLayout = this.layouts.of(baseTid);
        this.emitGetValue(st, code, ins.operands[0]);
        this.emitDerefToInner(code, baseOpTid);
        const off: number = idx >= 0 && idx < bl.fieldOffsets.length ? bl.fieldOffsets[idx] : 0;
        this.layouts.emitLoad(code, ins.typeId, off);
        code.localSet(resLoc);
        return;
      }
      // Array o string indexado
      const innerBaseTid: number = this.layouts.unwrapMemory(baseOpTid);
      if (this.layouts.of(innerBaseTid).isString) {
        this.emitGetValue(st, code, ins.operands[0]);
        this.emitDerefToInner(code, baseOpTid);
        this.emitGetValue(st, code, ins.operands[1]);
        this.emitToI32(code, st.fn.values[ins.operands[1]]);
        code.localTee(st.tmpI32B);
        code.localGet(st.tmpI32B);
        code.i32Const(1); code.u8(OP_I32_ADD);
        code.call(this.rt.fnStrSlice);
        code.localSet(resLoc);
        return;
      }
      this.emitGetValue(st, code, ins.operands[0]);
      this.emitDerefToInner(code, baseOpTid);
      this.emitGetValue(st, code, ins.operands[1]);
      this.emitToI32(code, st.fn.values[ins.operands[1]]);
      const elemLayout: WasmTypeLayout = this.layouts.of(ins.typeId);
      code.i32Const(elemLayout.slotSize > 0 ? elemLayout.slotSize : 4);
      code.call(this.rt.fnArrGetAddr);
      this.layouts.emitLoad(code, ins.typeId, 0);
      code.localSet(resLoc);
      return;
    }
    if (op == "typeTag") {
      if (resLoc < 0) return;
      const tid: number = this.layouts.unwrapMemory(ins.signature);
      const tname: string = this.project.types[tid];
      const tl: WasmTypeLayout = this.layouts.of(tid);
      let tag: string = "object";
      if (tl.isFloat || tl.isInt) tag = "number";
      else if (tl.isString) tag = "string";
      else if (tl.isBool) tag = "boolean";
      else if (tl.isVoid) tag = "undefined";
      else if (this.layouts.shape(tid).kind == "function") tag = "function";
      else if (tname == "symbol" || tname == "bigint") tag = tname;
      code.i32Const(this.rt.internString(tag));
      code.localSet(resLoc);
      return;
    }
    if (op == "typeTest") {
      if (resLoc < 0) return;
      const opTid: number = st.fn.values[ins.operands[0]];
      const rawKind: string = this.layouts.shape(opTid).kind;
      const derefTid: number = (rawKind == "ref" || rawKind == "constRef") && this.layouts.shape(opTid).arguments.length > 0
        ? this.layouts.shape(opTid).arguments[0] : opTid;
      const derefKind: string = this.layouts.shape(derefTid).kind;
      const innerTid: number = this.layouts.unwrapMemory(opTid);
      const innerDef: rc<IrType> = this.layouts.shape(innerTid);
      if (innerDef.kind == "sum") {
        const tagList: number[] = innerDef.variants.length > 0 ? innerDef.variants : innerDef.arguments;
        const expectedTag: number = indexOfNum(tagList, ins.signature);
        this.emitGetValue(st, code, ins.operands[0]);
        if (rawKind == "ref" || rawKind == "constRef") code.mem(OP_I32_LOAD, 2, 0);
        code.mem(OP_I32_LOAD, 2, 0);
        code.i32Const(expectedTag);
        code.u8(OP_I32_EQ);
      } else if (derefKind == "rc" || derefKind == "constRc" || innerDef.kind == "interface" || innerDef.kind == "intersection") {
        // instanceof sobre herencia de clases (rc<Base>) o interfaces (box)
        const targetInner: number = this.layouts.unwrapMemory(ins.signature);
        const targetDef: rc<IrType> = this.layouts.shape(targetInner);
        let matches: number[] = [targetInner];
        if (ins.signature != targetInner) matches.push(ins.signature);
        for (let k: number = 0; k < targetDef.variants.length; k = k + 1) {
          const v: number = targetDef.variants[k];
          if (indexOfNum(matches, v) < 0) matches.push(v);
        }
        // También añadir descendientes transitivos cuyo discriminatorType apunte a un tipo en matches
        let grew: boolean = true;
        while (grew) {
          grew = false;
          for (let tid: number = 0; tid < this.project.typeDefinitions.length; tid = tid + 1) {
            const td: rc<IrType> = this.project.typeDefinitions[tid];
            if (td.kind == "record" && td.discriminatorType >= 0 && indexOfNum(matches, td.discriminatorType) >= 0 && indexOfNum(matches, tid) < 0) {
              matches.push(tid);
              grew = true;
            }
          }
        }
        const tagLoc: number = st.allocLocal(VAL_I32);
        this.emitGetValue(st, code, ins.operands[0]);
        if (rawKind == "ref" || rawKind == "constRef") code.mem(OP_I32_LOAD, 2, 0);
        if (derefKind == "rc" || derefKind == "constRc") {
          code.mem(OP_I32_LOAD, 2, 8); // concreteTypeId guardado por own()
        } else {
          code.mem(OP_I32_LOAD, 2, 0); // concreteTypeId en box de interfaz
        }
        code.localSet(tagLoc);
        code.i32Const(0);
        for (let k: number = 0; k < matches.length; k = k + 1) {
          code.localGet(tagLoc);
          code.i32Const(matches[k]);
          code.u8(OP_I32_EQ);
          code.u8(OP_I32_OR);
        }
      } else {
        const targetInner: number = this.layouts.unwrapMemory(ins.signature);
        code.i32Const(innerTid == ins.signature || innerTid == targetInner ? 1 : 0);
      }
      code.localSet(resLoc);
      return;
    }
    if (op == "caught") {
      code.i32Const(0);
      code.globalSet(this.rt.globExcActive);
      if (resLoc >= 0) {
        code.globalGet(this.rt.globExcVal);
        code.localSet(resLoc);
      }
      return;
    }
    if (op == "resume") {
      // Comprobar si la Promise esperada fue rechazada (resumeOk == 0 en framePtr+12)
      code.localGet(st.framePtrLocal); code.mem(OP_I32_LOAD, 2, 12); code.u8(OP_I32_EQZ);
      code.u8(OP_IF); code.u8(BLOCK_VOID);
        code.localGet(st.framePtrLocal); code.mem(OP_I32_LOAD, 2, 20);
        code.globalSet(this.rt.globExcVal);
        code.i32Const(1); code.globalSet(this.rt.globExcActive);
        if (st.curUnwindTarget >= 0 && st.curLoopDepth >= 0) {
          code.i32Const(st.curUnwindTarget);
          code.localSet(st.pcLocal);
          code.u8(OP_BR); code.u32(st.curLoopDepth + 1);
        } else {
          this.emitExceptionUnwind(st, code);
        }
      code.u8(OP_END);
      if (resLoc >= 0) {
        code.localGet(st.framePtrLocal); code.mem(OP_I32_LOAD, 2, 16); // resumeBoxPtr
        this.layouts.emitLoad(code, ins.typeId, 0);
        code.localSet(resLoc);
      }
      return;
    }
    if (op == "iterator") {
      if (resLoc < 0) return;
      code.i32Const(0);
      code.localSet(resLoc);
      return;
    }
    if (op == "iterHasNext" || op == "iterNext") {
      if (resLoc < 0) return;
      const curVal: number = ins.operands[0];
      const iterP: number = st.iterPlace.get(curVal) ?? -1;
      if (iterP < 0) { this.fail("Iterador sin origen en --target wasm", ins.source); return; }
      const pl: rc<IrPlace> = st.fn.places[iterP];
      const innerTid: number = this.layouts.unwrapMemory(pl.typeId);
      const innerDef: rc<IrType> = this.layouts.shape(innerTid);
      this.emitLoadPlace(st, code, iterP);
      this.emitDerefToInner(code, pl.typeId);
      code.localSet(st.tmpI32A); // arrPtr, strPtr o genPtr
      if (innerDef.kind == "Generator") {
        if (op == "iterHasNext") {
          let p1: number[] = [VAL_I32];
          let r1: number[] = [VAL_I32];
          const genStepSig: number = this.mod.addType(p1, r1);
          // Si no hay valor en búfer (hasBuffered == 0 en +12), avanzar el generador una vez
          code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 12); code.u8(OP_I32_EQZ);
          code.u8(OP_IF); code.u8(BLOCK_VOID);
            code.localGet(st.tmpI32A);
            code.localGet(st.tmpI32A);
            code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 0);
            code.u8(OP_CALL_INDIRECT); code.u32(genStepSig); code.u32(0);
            code.mem(OP_I32_STORE, 2, 12);
          code.u8(OP_END);
          code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 12);
          code.localSet(resLoc);
        } else {
          // Consumir el valor en búfer y devolver *(genPtr + 16)
          code.localGet(st.tmpI32A); code.i32Const(0); code.mem(OP_I32_STORE, 2, 12);
          code.localGet(st.tmpI32A);
          this.layouts.emitLoad(code, ins.typeId, 16);
          code.localSet(resLoc);
        }
        return;
      }
      if (op == "iterHasNext") {
        this.emitGetValue(st, code, curVal);
        code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 0);
        code.u8(OP_I32_LT_S);
        code.localSet(resLoc);
      } else {
        if (this.layouts.of(innerTid).isString) {
          const byteLoc: number = st.allocLocal(VAL_I32);
          const stepLoc: number = st.allocLocal(VAL_I32);
          const curLoc: number = st.allocLocal(VAL_I32);
          const lenLoc: number = st.allocLocal(VAL_I32);
          const nextLoc: number = st.allocLocal(VAL_I32);
          this.emitGetValue(st, code, curVal); code.localSet(curLoc);
          code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 0); code.localSet(lenLoc);
          // Ancho del codepoint UTF-8 a partir del byte inicial en strPtr + 4 + cursor.
          code.localGet(st.tmpI32A); code.localGet(curLoc); code.u8(OP_I32_ADD);
          code.mem(OP_I32_LOAD8_U, 0, 4); code.localSet(byteLoc);
          code.localGet(byteLoc); code.i32Const(0xF0); code.u8(OP_I32_GE_U);
          code.u8(OP_IF); code.u8(BLOCK_VOID);
            code.i32Const(4); code.localSet(stepLoc);
          code.u8(OP_ELSE);
            code.localGet(byteLoc); code.i32Const(0xE0); code.u8(OP_I32_GE_U);
            code.u8(OP_IF); code.u8(BLOCK_VOID);
              code.i32Const(3); code.localSet(stepLoc);
            code.u8(OP_ELSE);
              code.localGet(byteLoc); code.i32Const(0xC0); code.u8(OP_I32_GE_U);
              code.u8(OP_IF); code.u8(BLOCK_VOID);
                code.i32Const(2); code.localSet(stepLoc);
              code.u8(OP_ELSE);
                code.i32Const(1); code.localSet(stepLoc);
              code.u8(OP_END);
            code.u8(OP_END);
          code.u8(OP_END);
          code.localGet(curLoc); code.localGet(stepLoc); code.u8(OP_I32_ADD); code.localSet(nextLoc);
          code.localGet(nextLoc); code.localGet(lenLoc); code.u8(OP_I32_GT_S);
          code.u8(OP_IF); code.u8(BLOCK_VOID);
            code.localGet(lenLoc); code.localSet(nextLoc);
          code.u8(OP_END);
          code.localGet(st.tmpI32A);
          code.localGet(curLoc);
          code.localGet(nextLoc);
          code.call(this.rt.fnStrSlice);
          code.localSet(resLoc);
          code.localGet(nextLoc);
          code.localSet(st.valueLocal[curVal]);
          return;
        } else if (innerDef.kind == "Map" && this.layouts.shape(ins.typeId).kind == "tuple") {
          // Construir tupla [key, val] desde Map.keysData y Map.valsData
          const kTid: number = innerDef.arguments[0];
          const vTid: number = innerDef.arguments[1];
          const kSz: number = this.layouts.of(kTid).slotSize > 0 ? this.layouts.of(kTid).slotSize : 4;
          const vSz: number = this.layouts.of(vTid).slotSize > 0 ? this.layouts.of(vTid).slotSize : 4;
          const tupL: WasmTypeLayout = this.layouts.of(ins.typeId);
          const tupLoc: number = st.allocLocal(VAL_I32);
          code.i32Const(tupL.bodySize > 0 ? tupL.bodySize : 16); code.call(this.rt.fnAlloc); code.localSet(tupLoc);
          code.localGet(tupLoc);
          code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 8);
          this.emitGetValue(st, code, curVal); code.i32Const(kSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
          this.layouts.emitLoad(code, kTid, 0);
          this.layouts.emitStore(code, kTid, tupL.fieldOffsets[0]);
          code.localGet(tupLoc);
          code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 12);
          this.emitGetValue(st, code, curVal); code.i32Const(vSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
          this.layouts.emitLoad(code, vTid, 0);
          this.layouts.emitStore(code, vTid, tupL.fieldOffsets[1]);
          code.localGet(tupLoc); code.localSet(resLoc);
        } else {
          // Array o Set (ambos tienen [count en +0][cap en +4][dataPtr en +8])
          const elemLayout: WasmTypeLayout = this.layouts.of(ins.typeId);
          code.localGet(st.tmpI32A);
          this.emitGetValue(st, code, curVal);
          code.i32Const(elemLayout.slotSize > 0 ? elemLayout.slotSize : 4);
          code.call(this.rt.fnArrGetAddr);
          this.layouts.emitLoad(code, ins.typeId, 0);
          code.localSet(resLoc);
        }
        // cursor++
        this.emitGetValue(st, code, curVal);
        code.i32Const(1); code.u8(OP_I32_ADD);
        code.localSet(st.valueLocal[curVal]);
      }
      return;
    }
    if (op == "collection") {
      if (resLoc < 0) return;
      const def: rc<IrType> = this.layouts.shape(ins.typeId);
      if (def.kind == "Map") {
        const kTid: number = def.arguments.length > 0 ? def.arguments[0] : 0;
        const vTid: number = def.arguments.length > 1 ? def.arguments[1] : 0;
        const kL: WasmTypeLayout = this.layouts.of(kTid);
        const vL: WasmTypeLayout = this.layouts.of(vTid);
        const kSz: number = kL.slotSize > 0 ? kL.slotSize : 4;
        const vSz: number = vL.slotSize > 0 ? vL.slotSize : 4;
        const mLoc: number = st.allocLocal(VAL_I32);
        code.i32Const(4); code.i32Const(kSz); code.i32Const(vSz);
        code.call(this.rt.fnMapNew);
        code.localSet(mLoc);
        if (ins.operands.length > 0) {
          const srcTid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[0]]);
          const srcDef: rc<IrType> = this.layouts.shape(srcTid);
          if (srcDef.kind == "array" && srcDef.arguments.length > 0) {
            const elemTid: number = this.layouts.unwrapMemory(srcDef.arguments[0]);
            const elemL: WasmTypeLayout = this.layouts.of(elemTid);
            const srcLoc: number = st.allocLocal(VAL_I32);
            const nLoc: number = st.allocLocal(VAL_I32);
            const iLoc: number = st.allocLocal(VAL_I32);
            const pairLoc: number = st.allocLocal(VAL_I32);
            const keyLoc: number = st.allocLocal(kL.wasmType);
            const valLoc: number = st.allocLocal(vL.wasmType);
            const idxLoc: number = st.allocLocal(VAL_I32);
            const cntLoc: number = st.allocLocal(VAL_I32);
            const kOff: number = elemL.fieldOffsets.length > 0 ? elemL.fieldOffsets[0] : 0;
            const vOff: number = elemL.fieldOffsets.length > 1 ? elemL.fieldOffsets[1] : 8;
            this.emitGetValue(st, code, ins.operands[0]);
            this.emitDerefToInner(code, st.fn.values[ins.operands[0]]);
            code.localSet(srcLoc);
            code.localGet(srcLoc); code.u8(OP_I32_EQZ);
            code.u8(OP_IF); code.u8(BLOCK_VOID);
            code.u8(OP_ELSE);
              code.localGet(srcLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(nLoc);
              code.i32Const(0); code.localSet(iLoc);
              code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
                code.u8(OP_LOOP); code.u8(BLOCK_VOID);
                  code.localGet(iLoc); code.localGet(nLoc); code.u8(OP_I32_GE_S); code.u8(OP_BR_IF); code.u32(1);
                  code.localGet(srcLoc); code.localGet(iLoc); code.i32Const(elemL.slotSize > 0 ? elemL.slotSize : 4);
                  code.call(this.rt.fnArrGetAddr);
                  this.layouts.emitLoad(code, elemTid, 0); code.localSet(pairLoc);
                  code.localGet(pairLoc); code.u8(OP_I32_EQZ); code.u8(OP_IF); code.u8(BLOCK_VOID);
                  code.u8(OP_ELSE);
                    code.localGet(pairLoc); this.layouts.emitLoad(code, kTid, kOff); code.localSet(keyLoc);
                    code.localGet(pairLoc); this.layouts.emitLoad(code, vTid, vOff); code.localSet(valLoc);
                    this.emitFindKeyIndex(st, code, mLoc, kTid, keyLoc, idxLoc);
                    code.localGet(idxLoc); code.i32Const(0); code.u8(OP_I32_GE_S);
                    code.u8(OP_IF); code.u8(BLOCK_VOID);
                      code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 12);
                      code.localGet(idxLoc); code.i32Const(vSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
                      code.localGet(valLoc); this.layouts.emitStore(code, vTid, 0);
                    code.u8(OP_ELSE);
                      code.localGet(mLoc); code.i32Const(kSz); code.i32Const(vSz); code.call(this.rt.fnMapEnsureCap);
                      code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(cntLoc);
                      code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 8);
                      code.localGet(cntLoc); code.i32Const(kSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
                      code.localGet(keyLoc); this.layouts.emitStore(code, kTid, 0);
                      code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 12);
                      code.localGet(cntLoc); code.i32Const(vSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
                      code.localGet(valLoc); this.layouts.emitStore(code, vTid, 0);
                      code.localGet(mLoc); code.localGet(cntLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.mem(OP_I32_STORE, 2, 0);
                    code.u8(OP_END);
                  code.u8(OP_END);
                  code.localGet(iLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.localSet(iLoc);
                  code.u8(OP_BR); code.u32(0);
                code.u8(OP_END);
              code.u8(OP_END);
            code.u8(OP_END);
          }
        }
        code.localGet(mLoc);
        code.localSet(resLoc);
        return;
      }
      if (def.kind == "Set") {
        const kTid: number = def.arguments.length > 0 ? def.arguments[0] : 0;
        const kL: WasmTypeLayout = this.layouts.of(kTid);
        const kSz: number = kL.slotSize > 0 ? kL.slotSize : 4;
        const mLoc: number = st.allocLocal(VAL_I32);
        code.i32Const(4); code.i32Const(kSz); code.i32Const(0);
        code.call(this.rt.fnMapNew);
        code.localSet(mLoc);
        if (ins.operands.length > 0) {
          const srcTid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[0]]);
          const srcDef: rc<IrType> = this.layouts.shape(srcTid);
          if (srcDef.kind == "array") {
            const srcLoc: number = st.allocLocal(VAL_I32);
            const nLoc: number = st.allocLocal(VAL_I32);
            const iLoc: number = st.allocLocal(VAL_I32);
            const keyLoc: number = st.allocLocal(kL.wasmType);
            const idxLoc: number = st.allocLocal(VAL_I32);
            const cntLoc: number = st.allocLocal(VAL_I32);
            this.emitGetValue(st, code, ins.operands[0]);
            this.emitDerefToInner(code, st.fn.values[ins.operands[0]]);
            code.localSet(srcLoc);
            code.localGet(srcLoc); code.u8(OP_I32_EQZ);
            code.u8(OP_IF); code.u8(BLOCK_VOID);
            code.u8(OP_ELSE);
              code.localGet(srcLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(nLoc);
              code.i32Const(0); code.localSet(iLoc);
              code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
                code.u8(OP_LOOP); code.u8(BLOCK_VOID);
                  code.localGet(iLoc); code.localGet(nLoc); code.u8(OP_I32_GE_S); code.u8(OP_BR_IF); code.u32(1);
                  code.localGet(srcLoc); code.localGet(iLoc); code.i32Const(kSz);
                  code.call(this.rt.fnArrGetAddr);
                  this.layouts.emitLoad(code, kTid, 0); code.localSet(keyLoc);
                  this.emitFindKeyIndex(st, code, mLoc, kTid, keyLoc, idxLoc);
                  code.localGet(idxLoc); code.i32Const(0); code.u8(OP_I32_LT_S);
                  code.u8(OP_IF); code.u8(BLOCK_VOID);
                    code.localGet(mLoc); code.i32Const(kSz); code.i32Const(0); code.call(this.rt.fnMapEnsureCap);
                    code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(cntLoc);
                    code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 8);
                    code.localGet(cntLoc); code.i32Const(kSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
                    code.localGet(keyLoc); this.layouts.emitStore(code, kTid, 0);
                    code.localGet(mLoc); code.localGet(cntLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.mem(OP_I32_STORE, 2, 0);
                  code.u8(OP_END);
                  code.localGet(iLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.localSet(iLoc);
                  code.u8(OP_BR); code.u32(0);
                code.u8(OP_END);
              code.u8(OP_END);
            code.u8(OP_END);
          }
        }
        code.localGet(mLoc);
        code.localSet(resLoc);
        return;
      }
      this.fail("Colección IR no soportada en --target wasm: " + def.kind, ins.source);
      return;
    }
    if (op == "closure") {
      if (resLoc < 0) return;
      const slot: number = this.funcTableSlot[ins.callee];
      const envSize: number = 8 + ins.operands.length * 8;
      code.i32Const(envSize); code.call(this.rt.fnAlloc); code.localSet(st.tmpI32A);
      code.localGet(st.tmpI32A); code.i32Const(slot >= 0 ? slot : 0); code.mem(OP_I32_STORE, 2, 0);
      for (let k: number = 0; k < ins.operands.length; k = k + 1) {
        const capTid: number = st.fn.values[ins.operands[k]];
        code.localGet(st.tmpI32A);
        this.emitGetValue(st, code, ins.operands[k]);
        this.layouts.emitStore(code, capTid, 8 + k * 8);
      }
      code.localGet(st.tmpI32A);
      code.localSet(resLoc);
      return;
    }
    if (op == "call" || op == "taskCreate") {
      const targetIdx: number = this.funcWasmIdx[ins.callee];
      if (targetIdx < 0) {
        this.fail("Función no disponible en --target wasm: " + this.project.functions[ins.callee].name, ins.source);
        return;
      }
      const targetFn: rc<IrFunction> = this.project.functions[ins.callee];
      if (this.funcIsClosure[ins.callee]) code.i32Const(0); // envPtr nulo en llamada directa
      for (let k: number = 0; k < ins.operands.length; k = k + 1) {
        const opTid: number = st.fn.values[ins.operands[k]];
        if (!this.layouts.of(opTid).isVoid) {
          this.emitGetValue(st, code, ins.operands[k]);
          if (k < targetFn.parameterTypes.length) {
            this.emitConvert(code, opTid, targetFn.parameterTypes[k]);
          }
        }
      }
      code.call(targetIdx);
      const retL: WasmTypeLayout = this.layouts.of(targetFn.returns);
      if (!retL.isVoid) {
        if (resLoc >= 0) code.localSet(resLoc);
        else code.u8(OP_DROP);
      }
      this.emitExceptionCheck(st, code);
      return;
    }
    if (op == "interfaceCall") {
      // Despacho dinámico sobre box de interfaz ([tag en +0][val en +8]) o clase heredada rc<Base> ([val en +0][tag en +8]).
      const recvOpTid: number = st.fn.values[ins.operands[0]];
      const recvKind: string = this.layouts.shape(recvOpTid).kind;
      const ifaceTid: number = this.layouts.unwrapMemory(recvOpTid);
      const ifaceKind: string = this.layouts.shape(ifaceTid).kind;
      const isIfaceBox: boolean = ifaceKind == "interface" || ifaceKind == "intersection";
      const boxLoc: number = st.allocLocal(VAL_I32);
      const tagLoc: number = st.allocLocal(VAL_I32);
      this.emitGetValue(st, code, ins.operands[0]);
      if (recvKind == "ref" || recvKind == "constRef") code.mem(OP_I32_LOAD, 2, 0);
      if (isIfaceBox) {
        // Si venía como rc<Interface> / constRc<Interface>, abrir el rc primero
        const afterRefTid: number = (recvKind == "ref" || recvKind == "constRef") && this.layouts.shape(recvOpTid).arguments.length > 0
          ? this.layouts.shape(recvOpTid).arguments[0] : recvOpTid;
        const afterRefKind: string = this.layouts.shape(afterRefTid).kind;
        if (afterRefKind == "rc" || afterRefKind == "constRc") code.mem(OP_I32_LOAD, 2, 0);
        code.localTee(boxLoc);
        code.mem(OP_I32_LOAD, 2, 0);
        code.localSet(tagLoc);
      } else {
        code.localTee(boxLoc);
        code.mem(OP_I32_LOAD, 2, 8);
        code.localSet(tagLoc);
      }
      code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
      for (let di: number = 0; di < this.project.dispatches.length; di = di + 1) {
        const d = this.project.dispatches[di];
        if (d.interfaceType != ifaceTid || d.name != ins.text) continue;
        const targetIdx: number = this.funcWasmIdx[d.callee];
        if (targetIdx < 0) continue;
        const targetFn: rc<IrFunction> = this.project.functions[d.callee];
        const concInner: number = this.layouts.unwrapMemory(d.concreteType);
        code.localGet(tagLoc); code.i32Const(d.concreteType); code.u8(OP_I32_EQ);
        if (concInner != d.concreteType) {
          code.localGet(tagLoc); code.i32Const(concInner); code.u8(OP_I32_EQ);
          code.u8(OP_I32_OR);
        }
        code.u8(OP_IF); code.u8(BLOCK_VOID);
          if (this.funcIsClosure[d.callee]) code.i32Const(0);
          if (targetFn.parameterTypes.length > 0) {
            const p0Tid: number = targetFn.parameterTypes[0];
            const p0Kind: string = this.layouts.shape(p0Tid).kind;
            if (isIfaceBox) {
              code.localGet(boxLoc);
              if (p0Kind == "ref" || p0Kind == "constRef") {
                code.i32Const(8); code.u8(OP_I32_ADD);
              } else if (p0Kind == "rc" || p0Kind == "constRc") {
                // Reenvolver el valor en un rc temporal [val en +0][tag en +8]
                const tmpRc: number = st.allocLocal(VAL_I32);
                code.u8(OP_DROP);
                code.i32Const(16); code.call(this.rt.fnAlloc); code.localSet(tmpRc);
                code.localGet(tmpRc); code.localGet(boxLoc); this.layouts.emitLoad(code, concInner, 8); this.layouts.emitStore(code, concInner, 0);
                code.localGet(tmpRc); code.localGet(tagLoc); code.mem(OP_I32_STORE, 2, 8);
                code.localGet(tmpRc);
              } else {
                this.layouts.emitLoad(code, concInner, 8);
              }
            } else {
              // Herencia de clases: boxLoc es rcPtr ([recordPtr en +0][tag en +8])
              code.localGet(boxLoc);
              if (p0Kind != "rc" && p0Kind != "constRc" && p0Kind != "ref" && p0Kind != "constRef" && p0Kind != "ptr" && p0Kind != "constPtr") {
                this.layouts.emitLoad(code, concInner, 0);
              }
            }
          }
          for (let k: number = 1; k < ins.operands.length; k = k + 1) {
            const opTid: number = st.fn.values[ins.operands[k]];
            if (!this.layouts.of(opTid).isVoid) {
              this.emitGetValue(st, code, ins.operands[k]);
              if (k < targetFn.parameterTypes.length) {
                this.emitConvert(code, opTid, targetFn.parameterTypes[k]);
              }
            }
          }
          code.call(targetIdx);
          const retL: WasmTypeLayout = this.layouts.of(targetFn.returns);
          if (!retL.isVoid) {
            if (resLoc >= 0) code.localSet(resLoc);
            else code.u8(OP_DROP);
          }
          code.u8(OP_BR); code.u32(1);
        code.u8(OP_END);
      }
      code.u8(OP_UNREACHABLE);
      code.u8(OP_END);
      this.emitExceptionCheck(st, code);
      return;
    }
    if (op == "callIndirect") {
      // Operando 0 es closurePtr: [tableIdx en +0][captures en +8...]
      const fnDef: rc<IrType> = this.layouts.shape(ins.signature);
      let sigParams: number[] = [VAL_I32]; // envPtr
      for (let k: number = 0; k + 1 < fnDef.arguments.length; k = k + 1) {
        const pl: WasmTypeLayout = this.layouts.of(fnDef.arguments[k]);
        if (!pl.isVoid) sigParams.push(pl.wasmType);
      }
      let sigResults: number[] = [];
      const retTid: number = fnDef.arguments.length > 0 ? fnDef.arguments[fnDef.arguments.length - 1] : ins.typeId;
      const rl: WasmTypeLayout = this.layouts.of(retTid);
      if (!rl.isVoid) sigResults.push(rl.wasmType);
      const typeIdx: number = this.mod.addType(sigParams, sigResults);

      // Poner envPtr primero
      this.emitGetValue(st, code, ins.operands[0]);
      // Poner argumentos reales
      for (let k: number = 1; k < ins.operands.length; k = k + 1) {
        const opTid: number = st.fn.values[ins.operands[k]];
        if (!this.layouts.of(opTid).isVoid) this.emitGetValue(st, code, ins.operands[k]);
      }
      // Poner tableIdx al final (requerido por call_indirect)
      this.emitGetValue(st, code, ins.operands[0]);
      code.mem(OP_I32_LOAD, 2, 0);
      code.u8(OP_CALL_INDIRECT);
      code.u32(typeIdx);
      code.u32(0); // table 0
      if (!rl.isVoid) {
        if (resLoc >= 0) code.localSet(resLoc);
        else code.u8(OP_DROP);
      }
      this.emitExceptionCheck(st, code);
      return;
    }
    if (op == "intrinsic") {
      this.emitIntrinsic(st, code, ins);
      return;
    }
    if (op == "runtimeCall") {
      this.emitRuntimeCall(st, code, ins, resLoc);
      return;
    }
    this.fail("Operación IR no soportada en --target wasm: " + op, ins.source);
  }

  emitBinary(st: ref<FuncCompileState>, code: ref<ByteBuf>, ins: rc<IrInstruction>, resLoc: number): void {
    const aIdx: number = ins.operands[0];
    const bIdx: number = ins.operands[1];
    const aTid: number = st.fn.values[aIdx];
    const bTid: number = st.fn.values[bIdx];
    const aL: WasmTypeLayout = this.layouts.of(aTid);
    const bL: WasmTypeLayout = this.layouts.of(bTid);
    const op: string = ins.text;

    // Operaciones sobre strings
    if (aL.isString || bL.isString) {
      if (op == "+") {
        this.emitToString(st, code, aIdx);
        this.emitToString(st, code, bIdx);
        code.call(this.rt.fnStrConcat);
        code.localSet(resLoc);
        return;
      }
      if (op == "==" || op == "===" || op == "!=" || op == "!==") {
        this.emitGetValue(st, code, aIdx);
        this.emitGetValue(st, code, bIdx);
        code.call(this.rt.fnStrEq);
        if (op == "!=" || op == "!==") code.u8(OP_I32_EQZ);
        code.localSet(resLoc);
        return;
      }
    }

    // Lógicos booleanos
    if (op == "&&") {
      this.emitGetValue(st, code, aIdx);
      this.emitGetValue(st, code, bIdx);
      code.u8(OP_I32_AND);
      code.localSet(resLoc);
      return;
    }
    if (op == "||") {
      this.emitGetValue(st, code, aIdx);
      this.emitGetValue(st, code, bIdx);
      code.u8(OP_I32_OR);
      code.localSet(resLoc);
      return;
    }

    // Determinar tipo común de operación
    const useF64: boolean = aL.wasmType == VAL_F64 || bL.wasmType == VAL_F64;
    const useF32: boolean = !useF64 && (aL.wasmType == VAL_F32 || bL.wasmType == VAL_F32);
    const useI64: boolean = !useF64 && !useF32 && (aL.wasmType == VAL_I64 || bL.wasmType == VAL_I64);
    const signed: boolean = aL.isSigned || bL.isSigned;

    // Potencia **
    if (op == "**") {
      this.emitGetValue(st, code, aIdx); this.emitToF64(code, aTid);
      this.emitGetValue(st, code, bIdx); this.emitToF64(code, bTid);
      code.call(this.rt.impMathPow);
      const resL: WasmTypeLayout = this.layouts.of(ins.typeId);
      if (resL.wasmType == VAL_F32) code.u8(OP_F32_DEMOTE_F64);
      else if (resL.wasmType == VAL_I64) code.u8(resL.isSigned ? OP_I64_TRUNC_F64_S : OP_I64_TRUNC_F64_U);
      else if (resL.wasmType == VAL_I32) code.u8(resL.isSigned ? OP_I32_TRUNC_F64_S : OP_I32_TRUNC_F64_U);
      code.localSet(resLoc);
      return;
    }

    // Bitwise en number (f64): semántica JS 32-bit ToInt32
    if (useF64 && (op == "&" || op == "|" || op == "^" || op == "<<" || op == ">>" || op == ">>>")) {
      this.emitGetValue(st, code, aIdx); this.emitToF64(code, aTid); code.u8(OP_I32_TRUNC_F64_S);
      this.emitGetValue(st, code, bIdx); this.emitToF64(code, bTid); code.u8(OP_I32_TRUNC_F64_S);
      if (op == "&") code.u8(OP_I32_AND);
      else if (op == "|") code.u8(OP_I32_OR);
      else if (op == "^") code.u8(OP_I32_XOR);
      else if (op == "<<") code.u8(OP_I32_SHL);
      else if (op == ">>") code.u8(OP_I32_SHR_S);
      else code.u8(OP_I32_SHR_U);
      code.u8(op == ">>>" ? OP_F64_CONVERT_I32_U : OP_F64_CONVERT_I32_S);
      code.localSet(resLoc);
      return;
    }

    if (useF64) {
      this.emitGetValue(st, code, aIdx); this.emitToF64(code, aTid);
      this.emitGetValue(st, code, bIdx); this.emitToF64(code, bTid);
      if (op == "+") code.u8(OP_F64_ADD);
      else if (op == "-") code.u8(OP_F64_SUB);
      else if (op == "*") code.u8(OP_F64_MUL);
      else if (op == "/") code.u8(OP_F64_DIV);
      else if (op == "%") {
        // a - trunc(a / b) * b
        code.localSet(st.tmpF64B); code.localSet(st.tmpF64A);
        code.localGet(st.tmpF64A);
        code.localGet(st.tmpF64A); code.localGet(st.tmpF64B); code.u8(OP_F64_DIV); code.u8(OP_F64_TRUNC);
        code.localGet(st.tmpF64B); code.u8(OP_F64_MUL);
        code.u8(OP_F64_SUB);
      }
      else if (op == "==" || op == "===") code.u8(OP_F64_EQ);
      else if (op == "!=" || op == "!==") code.u8(OP_F64_NE);
      else if (op == "<") code.u8(OP_F64_LT);
      else if (op == "<=") code.u8(OP_F64_LE);
      else if (op == ">") code.u8(OP_F64_GT);
      else if (op == ">=") code.u8(OP_F64_GE);
      else this.fail("Operador binario f64 no soportado: " + op, ins.source);
      code.localSet(resLoc);
      return;
    }

    if (useF32) {
      this.emitGetValue(st, code, aIdx);
      if (aL.wasmType != VAL_F32) code.u8(aL.isSigned ? OP_F32_CONVERT_I32_S : OP_F32_CONVERT_I32_U);
      this.emitGetValue(st, code, bIdx);
      if (bL.wasmType != VAL_F32) code.u8(bL.isSigned ? OP_F32_CONVERT_I32_S : OP_F32_CONVERT_I32_U);
      if (op == "+") code.u8(OP_F32_ADD);
      else if (op == "-") code.u8(OP_F32_SUB);
      else if (op == "*") code.u8(OP_F32_MUL);
      else if (op == "/") code.u8(OP_F32_DIV);
      else if (op == "==" || op == "===") code.u8(OP_F32_EQ);
      else if (op == "!=" || op == "!==") code.u8(OP_F32_NE);
      else if (op == "<") code.u8(OP_F32_LT);
      else if (op == "<=") code.u8(OP_F32_LE);
      else if (op == ">") code.u8(OP_F32_GT);
      else if (op == ">=") code.u8(OP_F32_GE);
      else this.fail("Operador binario f32 no soportado: " + op, ins.source);
      code.localSet(resLoc);
      return;
    }

    if (useI64) {
      this.emitGetValue(st, code, aIdx);
      if (aL.wasmType == VAL_I32) code.u8(aL.isSigned ? OP_I64_EXTEND_I32_S : OP_I64_EXTEND_I32_U);
      this.emitGetValue(st, code, bIdx);
      if (bL.wasmType == VAL_I32) code.u8(bL.isSigned ? OP_I64_EXTEND_I32_S : OP_I64_EXTEND_I32_U);
      if (op == "+") code.u8(OP_I64_ADD);
      else if (op == "-") code.u8(OP_I64_SUB);
      else if (op == "*") code.u8(OP_I64_MUL);
      else if (op == "/") code.u8(signed ? OP_I64_DIV_S : OP_I64_DIV_U);
      else if (op == "%") code.u8(signed ? OP_I64_REM_S : OP_I64_REM_U);
      else if (op == "&") code.u8(OP_I64_AND);
      else if (op == "|") code.u8(OP_I64_OR);
      else if (op == "^") code.u8(OP_I64_XOR);
      else if (op == "<<") code.u8(OP_I64_SHL);
      else if (op == ">>") code.u8(signed ? OP_I64_SHR_S : OP_I64_SHR_U);
      else if (op == ">>>") code.u8(OP_I64_SHR_U);
      else if (op == "==" || op == "===") code.u8(OP_I64_EQ);
      else if (op == "!=" || op == "!==") code.u8(OP_I64_NE);
      else if (op == "<") code.u8(signed ? OP_I64_LT_S : OP_I64_LT_U);
      else if (op == "<=") code.u8(signed ? OP_I64_LE_S : OP_I64_LE_U);
      else if (op == ">") code.u8(signed ? OP_I64_GT_S : OP_I64_GT_U);
      else if (op == ">=") code.u8(signed ? OP_I64_GE_S : OP_I64_GE_U);
      else this.fail("Operador binario i64 no soportado: " + op, ins.source);
      code.localSet(resLoc);
      return;
    }

    // i32 / u32 / i16 / u16 / i8 / u8 / boolean / punteros
    this.emitGetValue(st, code, aIdx);
    this.emitGetValue(st, code, bIdx);
    if (op == "+") code.u8(OP_I32_ADD);
    else if (op == "-") code.u8(OP_I32_SUB);
    else if (op == "*") code.u8(OP_I32_MUL);
    else if (op == "/") code.u8(signed ? OP_I32_DIV_S : OP_I32_DIV_U);
    else if (op == "%") code.u8(signed ? OP_I32_REM_S : OP_I32_REM_U);
    else if (op == "&") code.u8(OP_I32_AND);
    else if (op == "|") code.u8(OP_I32_OR);
    else if (op == "^") code.u8(OP_I32_XOR);
    else if (op == "<<") code.u8(OP_I32_SHL);
    else if (op == ">>") code.u8(signed ? OP_I32_SHR_S : OP_I32_SHR_U);
    else if (op == ">>>") code.u8(OP_I32_SHR_U);
    else if (op == "==" || op == "===") code.u8(OP_I32_EQ);
    else if (op == "!=" || op == "!==") code.u8(OP_I32_NE);
    else if (op == "<") code.u8(signed ? OP_I32_LT_S : OP_I32_LT_U);
    else if (op == "<=") code.u8(signed ? OP_I32_LE_S : OP_I32_LE_U);
    else if (op == ">") code.u8(signed ? OP_I32_GT_S : OP_I32_GT_U);
    else if (op == ">=") code.u8(signed ? OP_I32_GE_S : OP_I32_GE_U);
    else this.fail("Operador binario i32 no soportado: " + op, ins.source);
    code.localSet(resLoc);
  }

  emitIntrinsic(st: ref<FuncCompileState>, code: ref<ByteBuf>, ins: rc<IrInstruction>): void {
    const isErr: boolean = ins.text == "printError" || ins.text == "writeError";
    const isWrite: boolean = ins.text == "write" || ins.text == "writeError";
    if (ins.text != "print" && ins.text != "printError" && !isWrite) {
      this.fail("Intrínseco no soportado en --target wasm: " + ins.text, ins.source);
      return;
    }
    const targetFn: number = isWrite
      ? (isErr ? this.rt.fnEwriteStrObj : this.rt.fnWriteStrObj)
      : (isErr ? this.rt.fnEprintStrObj : this.rt.fnPrintStrObj);
    if (ins.operands.length == 0) {
      code.i32Const(this.rt.strEmptyPtr);
      code.call(targetFn);
      return;
    }
    this.emitToString(st, code, ins.operands[0]);
    for (let k: number = 1; k < ins.operands.length; k = k + 1) {
      this.emitToString(st, code, ins.operands[k]);
      code.call(this.rt.fnStrConcat);
    }
    code.call(targetFn);
  }

  // Desreferencia cualquier cadena de ref/constRef/rc/constRc/ptr/constPtr/readonly hasta el valor interior.
  emitDerefToInner(code: ref<ByteBuf>, tid: number): void {
    let cur: number = tid;
    let guard: number = 0;
    while (cur >= 0 && cur < this.project.typeDefinitions.length && guard < 8) {
      const def: rc<IrType> = this.layouts.shape(cur);
      const kd: string = def.kind;
      if (kd == "readonly" && def.arguments.length > 0) {
        cur = def.arguments[0];
        guard = guard + 1;
        continue;
      }
      if ((kd == "ref" || kd == "constRef" || kd == "rc" || kd == "constRc" || kd == "ptr" || kd == "constPtr") && def.arguments.length > 0) {
        const next: number = def.arguments[0];
        this.layouts.emitLoad(code, next, 0);
        cur = next;
        guard = guard + 1;
        continue;
      }
      break;
    }
  }

  // Carga el argumento k de un runtimeCall, desreferenciando ref/constRef y rc/constRc de contenedores si aplica.
  emitRuntimeArg(st: ref<FuncCompileState>, code: ref<ByteBuf>, ins: rc<IrInstruction>, k: number): void {
    let cur: number = st.fn.values[ins.operands[k]];
    this.emitGetValue(st, code, ins.operands[k]);
    let guard: number = 0;
    while (cur >= 0 && cur < this.project.typeDefinitions.length && guard < 8) {
      const def: rc<IrType> = this.layouts.shape(cur);
      const kd: string = def.kind;
      if (kd == "readonly" && def.arguments.length > 0) {
        cur = def.arguments[0];
        guard = guard + 1;
        continue;
      }
      if ((kd == "ref" || kd == "constRef") && def.arguments.length > 0) {
        const next: number = def.arguments[0];
        this.layouts.emitLoad(code, next, 0);
        cur = next;
        guard = guard + 1;
        continue;
      }
      if ((kd == "rc" || kd == "constRc") && def.arguments.length > 0) {
        const next: number = def.arguments[0];
        const nk: string = this.layouts.shape(this.layouts.unwrapReadonly(next)).kind;
        if (nk == "array" || nk == "fixedArray" || nk == "Map" || nk == "Set" || nk == "Optional" || nk == "Result" || nk == "string") {
          this.layouts.emitLoad(code, next, 0);
          cur = next;
          guard = guard + 1;
          continue;
        }
      }
      break;
    }
  }

  // Emite comparación de igualdad (i32 0/1) de los 2 valores en la cima de la pila del tipo tid.
  emitValEq(code: ref<ByteBuf>, tid: number): void {
    const l: WasmTypeLayout = this.layouts.of(tid);
    if (l.isString) { code.call(this.rt.fnStrEq); return; }
    if (l.wasmType == VAL_F64) { code.u8(OP_F64_EQ); return; }
    if (l.wasmType == VAL_F32) { code.u8(OP_F32_EQ); return; }
    if (l.wasmType == VAL_I64) { code.u8(OP_I64_EQ); return; }
    code.u8(OP_I32_EQ);
  }

  // Busca targetLoc (de tipo keyTid) en un contenedor [count en +0][...][dataPtr en +8]; deja índice (o -1) en outIdxLoc.
  emitFindKeyIndex(st: ref<FuncCompileState>, code: ref<ByteBuf>, contLoc: number, keyTid: number, targetLoc: number, outIdxLoc: number): void {
    const keySz: number = this.layouts.of(keyTid).slotSize > 0 ? this.layouts.of(keyTid).slotSize : 4;
    const iLoc: number = st.allocLocal(VAL_I32);
    const lenLoc: number = st.allocLocal(VAL_I32);
    const dataLoc: number = st.allocLocal(VAL_I32);
    code.i32Const(-1); code.localSet(outIdxLoc);
    code.localGet(contLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(lenLoc);
    code.localGet(contLoc); code.mem(OP_I32_LOAD, 2, 8); code.localSet(dataLoc);
    code.i32Const(0); code.localSet(iLoc);
    code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
      code.u8(OP_LOOP); code.u8(BLOCK_VOID);
        code.localGet(iLoc); code.localGet(lenLoc); code.u8(OP_I32_GE_S); code.u8(OP_BR_IF); code.u32(1);
        code.localGet(dataLoc); code.localGet(iLoc); code.i32Const(keySz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
        this.layouts.emitLoad(code, keyTid, 0);
        code.localGet(targetLoc);
        this.emitValEq(code, keyTid);
        code.u8(OP_IF); code.u8(BLOCK_VOID);
          code.localGet(iLoc); code.localSet(outIdxLoc);
          code.u8(OP_BR); code.u32(2);
        code.u8(OP_END);
        code.localGet(iLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.localSet(iLoc);
        code.u8(OP_BR); code.u32(0);
      code.u8(OP_END);
    code.u8(OP_END);
  }

  // Convierte un valor ya en la cima de la pila (tipo innerTid) a puntero string i32.
  emitStackValToString(code: ref<ByteBuf>, innerTid: number): void {
    const l: WasmTypeLayout = this.layouts.of(innerTid);
    if (l.isString) return;
    if (l.isBool) { code.call(this.rt.fnBoolToStr); return; }
    if (l.wasmType == VAL_I64) { code.call(this.rt.fnI64ToStr); return; }
    if (l.wasmType == VAL_I32 || l.wasmType == VAL_F32 || l.wasmType == VAL_F64) {
      this.emitToF64(code, innerTid);
      code.call(this.rt.fnF64ToStr);
      return;
    }
    code.u8(OP_DROP);
    code.i32Const(this.rt.internString("[object]"));
  }

  // Serializa un valor en local valLoc (tipo tid) a JSON string i32 (dejándolo en cima de pila).
  emitJsonStringifyLocal(st: ref<FuncCompileState>, code: ref<ByteBuf>, tid: number, valLoc: number, depth: number): void {
    const rawDef: rc<IrType> = this.layouts.shape(tid);
    if ((rawDef.kind == "rc" || rawDef.kind == "constRc" || rawDef.kind == "ref" || rawDef.kind == "constRef" || rawDef.kind == "readonly")
        && rawDef.arguments.length > 0) {
      const nextTid: number = rawDef.arguments[0];
      if (rawDef.kind == "readonly") {
        this.emitJsonStringifyLocal(st, code, nextTid, valLoc, depth);
        return;
      }
      const derefLoc: number = st.allocLocal(this.layouts.of(nextTid).wasmType);
      code.localGet(valLoc);
      this.layouts.emitLoad(code, nextTid, 0);
      code.localSet(derefLoc);
      this.emitJsonStringifyLocal(st, code, nextTid, derefLoc, depth);
      return;
    }
    const innerTid: number = this.layouts.unwrapMemory(tid);
    const l: WasmTypeLayout = this.layouts.of(innerTid);
    const def: rc<IrType> = this.layouts.shape(innerTid);
    if (this.project.types[innerTid] == "JsonValue") { code.localGet(valLoc); code.call(this.rt.impJsonStringify); return; }
    if (l.isString) { code.localGet(valLoc); code.call(this.rt.fnJsonEscapeStr); return; }
    if (l.isBool) { code.localGet(valLoc); code.call(this.rt.fnBoolToStr); return; }
    if (l.wasmType == VAL_I64) { code.localGet(valLoc); code.call(this.rt.fnI64ToStr); return; }
    if (l.isFloat || l.isInt) { code.localGet(valLoc); this.emitToF64(code, innerTid); code.call(this.rt.fnF64ToStr); return; }
    if (depth > 8) { code.i32Const(this.rt.strNullPtr); return; }
    if (def.kind == "Optional" && def.arguments.length > 0) {
      const optInner: number = def.arguments[0];
      const elemLoc: number = st.allocLocal(this.layouts.of(optInner).wasmType);
      code.localGet(valLoc); code.mem(OP_I32_LOAD, 2, 0); code.i32Const(1); code.u8(OP_I32_EQ);
      code.u8(OP_IF); code.u8(VAL_I32);
        code.localGet(valLoc); this.layouts.emitLoad(code, optInner, 8); code.localSet(elemLoc);
        this.emitJsonStringifyLocal(st, code, optInner, elemLoc, depth + 1);
      code.u8(OP_ELSE);
        code.i32Const(this.rt.strNullPtr);
      code.u8(OP_END);
      return;
    }
    if ((def.kind == "array" || def.kind == "fixedArray") && def.arguments.length > 0) {
      const elemTid: number = def.arguments[0];
      const elemSz: number = this.layouts.of(elemTid).slotSize > 0 ? this.layouts.of(elemTid).slotSize : 4;
      const elemLoc: number = st.allocLocal(this.layouts.of(elemTid).wasmType);
      const accLoc: number = st.allocLocal(VAL_I32);
      const iLoc: number = st.allocLocal(VAL_I32);
      const lenLoc: number = st.allocLocal(VAL_I32);
      code.i32Const(this.rt.internString("[")); code.localSet(accLoc);
      code.localGet(valLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(lenLoc);
      code.i32Const(0); code.localSet(iLoc);
      code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
        code.u8(OP_LOOP); code.u8(BLOCK_VOID);
          code.localGet(iLoc); code.localGet(lenLoc); code.u8(OP_I32_GE_S); code.u8(OP_BR_IF); code.u32(1);
          code.localGet(iLoc); code.i32Const(0); code.u8(OP_I32_GT_S);
          code.u8(OP_IF); code.u8(BLOCK_VOID);
            code.localGet(accLoc); code.i32Const(this.rt.internString(",")); code.call(this.rt.fnStrConcat); code.localSet(accLoc);
          code.u8(OP_END);
          code.localGet(valLoc); code.mem(OP_I32_LOAD, 2, 8);
          code.localGet(iLoc); code.i32Const(elemSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
          this.layouts.emitLoad(code, elemTid, 0); code.localSet(elemLoc);
          code.localGet(accLoc);
          this.emitJsonStringifyLocal(st, code, elemTid, elemLoc, depth + 1);
          code.call(this.rt.fnStrConcat); code.localSet(accLoc);
          code.localGet(iLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.localSet(iLoc);
          code.u8(OP_BR); code.u32(0);
        code.u8(OP_END);
      code.u8(OP_END);
      code.localGet(accLoc); code.i32Const(this.rt.internString("]")); code.call(this.rt.fnStrConcat);
      return;
    }
    if (def.kind == "record") {
      const accLoc: number = st.allocLocal(VAL_I32);
      code.i32Const(this.rt.internString("{")); code.localSet(accLoc);
      for (let f: number = 0; f < def.fields.length; f = f + 1) {
        const fTid: number = def.fields[f];
        const fl: WasmTypeLayout = this.layouts.of(fTid);
        if (fl.isVoid) continue;
        const prefix: string = (f > 0 ? ",\"" : "\"") + def.names[f] + "\":";
        const fLoc: number = st.allocLocal(fl.wasmType);
        code.localGet(valLoc); this.layouts.emitLoad(code, fTid, l.fieldOffsets[f]); code.localSet(fLoc);
        code.localGet(accLoc); code.i32Const(this.rt.internString(prefix)); code.call(this.rt.fnStrConcat);
        this.emitJsonStringifyLocal(st, code, fTid, fLoc, depth + 1);
        code.call(this.rt.fnStrConcat); code.localSet(accLoc);
      }
      code.localGet(accLoc); code.i32Const(this.rt.internString("}")); code.call(this.rt.fnStrConcat);
      return;
    }
    code.i32Const(this.rt.strNullPtr);
  }

  // Emite llamada indirecta a un callback de Array (adapta nº de parámetros: (x), (x,i), (x,i,arr)).
  emitArrayCallbackCall(st: ref<FuncCompileState>, code: ref<ByteBuf>, cbLoc: number, cbTid: number, elemLoc: number, elemTid: number, idxLoc: number, arrLoc: number): number {
    const cbDef: rc<IrType> = this.layouts.shape(cbTid);
    const nParams: number = cbDef.arguments.length > 0 ? cbDef.arguments.length - 1 : 1;
    const retTid: number = cbDef.arguments.length > 0 ? cbDef.arguments[cbDef.arguments.length - 1] : -1;
    let sigParams: number[] = [VAL_I32];
    for (let k: number = 0; k < nParams; k = k + 1) {
      const pl: WasmTypeLayout = this.layouts.of(cbDef.arguments[k]);
      if (!pl.isVoid) sigParams.push(pl.wasmType);
    }
    let sigResults: number[] = [];
    if (retTid >= 0 && !this.layouts.of(retTid).isVoid) sigResults.push(this.layouts.of(retTid).wasmType);
    const typeIdx: number = this.mod.addType(sigParams, sigResults);

    code.localGet(cbLoc); // envPtr
    if (nParams >= 1) {
      code.localGet(elemLoc);
      this.emitConvert(code, elemTid, cbDef.arguments[0]);
    }
    if (nParams >= 2) {
      code.localGet(idxLoc);
      if (this.layouts.of(cbDef.arguments[1]).wasmType == VAL_F64) code.u8(OP_F64_CONVERT_I32_S);
      else if (this.layouts.of(cbDef.arguments[1]).wasmType == VAL_I64) code.u8(OP_I64_EXTEND_I32_S);
    }
    if (nParams >= 3) {
      code.localGet(arrLoc);
    }
    code.localGet(cbLoc); code.mem(OP_I32_LOAD, 2, 0);
    code.u8(OP_CALL_INDIRECT); code.u32(typeIdx); code.u32(0);
    return retTid;
  }

  emitRuntimeCall(st: ref<FuncCompileState>, code: ref<ByteBuf>, ins: rc<IrInstruction>, resLoc: number): void {
    if (ins.contract < 0 || ins.contract >= this.project.runtimeContracts.length) {
      this.fail("Contrato runtime inválido en --target wasm", ins.source);
      return;
    }
    const c: IrRuntimeContract = this.project.runtimeContracts[ins.contract];
    const name: string = c.name;

    // Conversiones a texto / número
    if (name == "builtin.String" || name == "builtin.numberToString" || name == "builtin.booleanToString") {
      if (resLoc >= 0) {
        this.emitToString(st, code, ins.operands[0]);
        code.localSet(resLoc);
      }
      return;
    }
    if (name == "builtin.Number") {
      if (resLoc >= 0) {
        const argTid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[0]]);
        this.emitRuntimeArg(st, code, ins, 0);
        if (this.layouts.of(argTid).isString) code.call(this.rt.fnStrToF64);
        else this.emitToF64(code, argTid);
        code.localSet(resLoc);
      }
      return;
    }
    if (name == "builtin.console") {
      if (resLoc >= 0) { code.i32Const(0); code.localSet(resLoc); }
      return;
    }
    if (name == "Console.log" || name == "Console.info" || name == "Console.debug" || name == "Console.warn" || name == "Console.error") {
      const isErr: boolean = name == "Console.warn" || name == "Console.error";
      const sep: number = this.rt.internString(" ");
      let start: number = 0;
      if (ins.operands.length > 0 && this.project.types[this.layouts.unwrapMemory(st.fn.values[ins.operands[0]])] == "Console") {
        start = 1;
      }
      if (ins.operands.length <= start) {
        code.i32Const(this.rt.strEmptyPtr);
      } else {
        this.emitToString(st, code, ins.operands[start]);
        for (let k: number = start + 1; k < ins.operands.length; k = k + 1) {
          code.i32Const(sep); code.call(this.rt.fnStrConcat);
          this.emitToString(st, code, ins.operands[k]); code.call(this.rt.fnStrConcat);
        }
      }
      code.call(isErr ? this.rt.fnEprintStrObj : this.rt.fnPrintStrObj);
      return;
    }

    // JSON.stringify
    if (name == "!JSON.stringify" || name == "JSON.stringify") {
      if (resLoc >= 0) {
        const argTid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[0]]);
        const valLoc: number = st.allocLocal(this.layouts.of(argTid).wasmType);
        this.emitRuntimeArg(st, code, ins, 0); code.localSet(valLoc);
        this.emitJsonStringifyLocal(st, code, argTid, valLoc, 0);
        code.localSet(resLoc);
      }
      return;
    }

    // Desplazamiento sin signo >>>
    if (name == "numeric.unsignedShiftRight") {
      if (resLoc >= 0) {
        this.emitRuntimeArg(st, code, ins, 0); this.emitToI32(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[0]]));
        this.emitRuntimeArg(st, code, ins, 1); this.emitToI32(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]));
        code.u8(OP_I32_SHR_U);
        if (this.layouts.of(ins.typeId).wasmType == VAL_F64) code.u8(OP_F64_CONVERT_I32_U);
        code.localSet(resLoc);
      }
      return;
    }

    // Optional & Result helpers
    if (name == "builtin.optionalSome") {
      if (resLoc >= 0) {
        const ol: WasmTypeLayout = this.layouts.of(ins.typeId);
        const innerType: number = this.layouts.shape(ins.typeId).arguments[0];
        code.i32Const(ol.bodySize > 0 ? ol.bodySize : 16); code.call(this.rt.fnAlloc); code.localTee(st.tmpI32A);
        code.i32Const(1); code.mem(OP_I32_STORE, 2, 0);
        code.localGet(st.tmpI32A); this.emitGetValue(st, code, ins.operands[0]); this.layouts.emitStore(code, innerType, 8);
        code.localGet(st.tmpI32A); code.localSet(resLoc);
      }
      return;
    }
    if (name == "builtin.optionalNone") {
      if (resLoc >= 0) {
        const ol: WasmTypeLayout = this.layouts.of(ins.typeId);
        code.i32Const(ol.bodySize > 0 ? ol.bodySize : 16); code.call(this.rt.fnAlloc); code.localTee(st.tmpI32A);
        code.i32Const(0); code.mem(OP_I32_STORE, 2, 0);
        code.localGet(st.tmpI32A); code.localSet(resLoc);
      }
      return;
    }
    if (name == "builtin.optionalIsPresent" || name == "builtin.resultIsOk" || name == "Optional.isPresent" || name == "Result.isOk") {
      if (resLoc >= 0) {
        this.emitRuntimeArg(st, code, ins, 0);
        code.mem(OP_I32_LOAD, 2, 0);
        code.i32Const(1); code.u8(OP_I32_EQ);
        code.localSet(resLoc);
      }
      return;
    }
    if (name == "Optional.isEmpty" || name == "Result.isErr") {
      if (resLoc >= 0) {
        this.emitRuntimeArg(st, code, ins, 0);
        code.mem(OP_I32_LOAD, 2, 0);
        code.i32Const(1); code.u8(OP_I32_NE);
        code.localSet(resLoc);
      }
      return;
    }
    if (name == "builtin.optionalValue" || name == "Optional.value" || name == "Result.value") {
      if (resLoc >= 0) {
        this.emitRuntimeArg(st, code, ins, 0); code.localTee(st.tmpI32A);
        code.mem(OP_I32_LOAD, 2, 0); code.i32Const(1); code.u8(OP_I32_NE);
        code.u8(OP_IF); code.u8(BLOCK_VOID); code.u8(OP_UNREACHABLE); code.u8(OP_END);
        code.localGet(st.tmpI32A); this.layouts.emitLoad(code, ins.typeId, 8);
        code.localSet(resLoc);
      }
      return;
    }
    if (name == "Result.error") {
      if (resLoc >= 0) {
        this.emitRuntimeArg(st, code, ins, 0); code.localTee(st.tmpI32A);
        code.mem(OP_I32_LOAD, 2, 0); code.i32Const(0); code.u8(OP_I32_NE);
        code.u8(OP_IF); code.u8(BLOCK_VOID); code.u8(OP_UNREACHABLE); code.u8(OP_END);
        code.localGet(st.tmpI32A); this.layouts.emitLoad(code, ins.typeId, 8);
        code.localSet(resLoc);
      }
      return;
    }
    if (name == "builtin.optionalValueOr" || name == "builtin.resultValueOr" || name == "Optional.valueOr" || name == "Result.valueOr") {
      if (resLoc >= 0) {
        const rl: WasmTypeLayout = this.layouts.of(ins.typeId);
        this.emitRuntimeArg(st, code, ins, 0); code.localTee(st.tmpI32A);
        code.mem(OP_I32_LOAD, 2, 0); code.i32Const(1); code.u8(OP_I32_EQ);
        code.u8(OP_IF); code.u8(rl.wasmType);
          code.localGet(st.tmpI32A); this.layouts.emitLoad(code, ins.typeId, 8);
        code.u8(OP_ELSE);
          this.emitGetValue(st, code, ins.operands[1]);
        code.u8(OP_END);
        code.localSet(resLoc);
      }
      return;
    }
    if (name == "builtin.ok" || name == "builtin.resultOk" || name == "builtin.err" || name == "builtin.resultErr") {
      if (resLoc >= 0) {
        const isErr: boolean = name == "builtin.err" || name == "builtin.resultErr";
        const rl: WasmTypeLayout = this.layouts.of(ins.typeId);
        const valTid: number = st.fn.values[ins.operands[0]];
        code.i32Const(rl.bodySize > 0 ? rl.bodySize : 16); code.call(this.rt.fnAlloc); code.localTee(st.tmpI32A);
        code.i32Const(isErr ? 0 : 1); code.mem(OP_I32_STORE, 2, 0);
        code.localGet(st.tmpI32A); this.emitGetValue(st, code, ins.operands[0]); this.layouts.emitStore(code, valTid, 8);
        code.localGet(st.tmpI32A); code.localSet(resLoc);
      }
      return;
    }

    // Métodos de Array
    if (name.startsWith("array.")) {
      this.emitArrayRuntimeCall(st, code, ins, name, resLoc);
      return;
    }

    // Métodos de Map y Set
    if (name.startsWith("Map.") || name.startsWith("Set.")) {
      this.emitMapSetRuntimeCall(st, code, ins, name, resLoc);
      return;
    }

    // Métodos de String
    if (name.startsWith("string.")) {
      this.emitStringRuntimeCall(st, code, ins, name, resLoc);
      return;
    }

    // !Math.*
    if (name.startsWith("!Math.")) {
      if (resLoc < 0) return;
      const m: string = name.slice(6, name.length);
      if (m == "random") { code.call(this.rt.impMathRandom); code.localSet(resLoc); return; }
      if (m == "floor" || m == "ceil" || m == "trunc" || m == "round" || m == "abs" || m == "sqrt"
          || m == "sin" || m == "cos" || m == "tan" || m == "asin" || m == "acos" || m == "atan"
          || m == "log" || m == "log2" || m == "log10" || m == "exp" || m == "cbrt" || m == "sign") {
        this.emitRuntimeArg(st, code, ins, 0); this.emitToF64(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[0]]));
        if (m == "floor") code.u8(OP_F64_FLOOR);
        else if (m == "ceil") code.u8(OP_F64_CEIL);
        else if (m == "trunc") code.u8(OP_F64_TRUNC);
        else if (m == "round") { code.f64Const(0.5); code.u8(OP_F64_ADD); code.u8(OP_F64_FLOOR); }
        else if (m == "abs") code.u8(OP_F64_ABS);
        else if (m == "sqrt") code.u8(OP_F64_SQRT);
        else if (m == "sin") code.call(this.rt.impMathSin);
        else if (m == "cos") code.call(this.rt.impMathCos);
        else if (m == "tan") code.call(this.rt.impMathTan);
        else if (m == "asin") code.call(this.rt.impMathAsin);
        else if (m == "acos") code.call(this.rt.impMathAcos);
        else if (m == "atan") code.call(this.rt.impMathAtan);
        else if (m == "log") code.call(this.rt.impMathLog);
        else if (m == "log2") code.call(this.rt.impMathLog2);
        else if (m == "log10") code.call(this.rt.impMathLog10);
        else if (m == "exp") code.call(this.rt.impMathExp);
        else if (m == "cbrt") code.call(this.rt.impMathCbrt);
        else {
          // Math.sign(x)
          code.localTee(st.tmpF64A); code.f64Const(0); code.u8(OP_F64_GT);
          code.u8(OP_IF); code.u8(VAL_F64); code.f64Const(1);
          code.u8(OP_ELSE);
            code.localGet(st.tmpF64A); code.f64Const(0); code.u8(OP_F64_LT);
            code.u8(OP_IF); code.u8(VAL_F64); code.f64Const(-1);
            code.u8(OP_ELSE); code.localGet(st.tmpF64A); code.u8(OP_END);
          code.u8(OP_END);
        }
        code.localSet(resLoc);
        return;
      }
      if (m == "min" || m == "max" || m == "pow" || m == "atan2" || m == "hypot" || m == "imul") {
        this.emitRuntimeArg(st, code, ins, 0); this.emitToF64(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[0]]));
        this.emitRuntimeArg(st, code, ins, 1); this.emitToF64(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]));
        if (m == "min") code.u8(OP_F64_MIN);
        else if (m == "max") code.u8(OP_F64_MAX);
        else if (m == "pow") code.call(this.rt.impMathPow);
        else if (m == "atan2") code.call(this.rt.impMathAtan2);
        else if (m == "hypot") {
          code.localSet(st.tmpF64B); code.localSet(st.tmpF64A);
          code.localGet(st.tmpF64A); code.localGet(st.tmpF64A); code.u8(OP_F64_MUL);
          code.localGet(st.tmpF64B); code.localGet(st.tmpF64B); code.u8(OP_F64_MUL);
          code.u8(OP_F64_ADD); code.u8(OP_F64_SQRT);
        } else {
          // imul
          code.u8(OP_I32_TRUNC_F64_S); code.localSet(st.tmpI32B);
          code.u8(OP_I32_TRUNC_F64_S); code.localGet(st.tmpI32B); code.u8(OP_I32_MUL);
          code.u8(OP_F64_CONVERT_I32_S);
        }
        code.localSet(resLoc);
        return;
      }
    }
    if (name == "!Date.now") {
      if (resLoc >= 0) { code.call(this.rt.impDateNow); code.localSet(resLoc); }
      return;
    }

    // Generadores (Fase 5)
    if (name == "Generator.close") {
      this.emitRuntimeArg(st, code, ins, 0);
      code.i32Const(1); code.mem(OP_I32_STORE, 2, 8);
      return;
    }
    if (name == "Generator.next") {
      if (resLoc < 0) return;
      const genLoc: number = st.allocLocal(VAL_I32);
      const hasLoc: number = st.allocLocal(VAL_I32);
      const resBoxLoc: number = st.allocLocal(VAL_I32);
      let p1: number[] = [VAL_I32];
      let r1: number[] = [VAL_I32];
      const genStepSig: number = this.mod.addType(p1, r1);
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(genLoc);
      if (ins.operands.length >= 2) {
        const sentTid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]);
        if (!this.layouts.of(sentTid).isVoid) {
          code.localGet(genLoc);
          this.emitRuntimeArg(st, code, ins, 1);
          this.layouts.emitStore(code, sentTid, 24);
        }
      }
      // Si ya había un valor en búfer (hasBuffered en +12), consumirlo; si no, avanzar stepFn
      code.localGet(genLoc); code.mem(OP_I32_LOAD, 2, 12);
      code.u8(OP_IF); code.u8(VAL_I32);
        code.localGet(genLoc); code.i32Const(0); code.mem(OP_I32_STORE, 2, 12);
        code.i32Const(1);
      code.u8(OP_ELSE);
        code.localGet(genLoc);
        code.localGet(genLoc); code.mem(OP_I32_LOAD, 2, 0);
        code.u8(OP_CALL_INDIRECT); code.u32(genStepSig); code.u32(0);
      code.u8(OP_END);
      code.localSet(hasLoc);
      // IteratorResult<Y>: [done: i32 en +0][pad][value: 8B en +8]
      code.i32Const(16); code.call(this.rt.fnAlloc); code.localSet(resBoxLoc);
      code.localGet(resBoxLoc); code.localGet(hasLoc); code.u8(OP_I32_EQZ); code.mem(OP_I32_STORE, 2, 0);
      code.localGet(hasLoc);
      code.u8(OP_IF); code.u8(BLOCK_VOID);
        code.localGet(resBoxLoc); code.localGet(genLoc); code.mem(OP_I32_LOAD, 2, 16); code.mem(OP_I32_STORE, 2, 8);
        code.localGet(resBoxLoc); code.localGet(genLoc); code.mem(OP_I32_LOAD, 2, 20); code.mem(OP_I32_STORE, 2, 12);
      code.u8(OP_END);
      code.localGet(resBoxLoc); code.localSet(resLoc);
      return;
    }
    if (name == "IteratorResult.done") {
      if (resLoc < 0) return;
      this.emitRuntimeArg(st, code, ins, 0);
      code.mem(OP_I32_LOAD, 2, 0);
      code.localSet(resLoc);
      return;
    }
    if (name == "IteratorResult.value") {
      if (resLoc < 0) return;
      const irLoc: number = st.allocLocal(VAL_I32);
      const optLoc: number = st.allocLocal(VAL_I32);
      const ol: WasmTypeLayout = this.layouts.of(ins.typeId);
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(irLoc);
      code.i32Const(ol.bodySize > 0 ? ol.bodySize : 16); code.call(this.rt.fnAlloc); code.localSet(optLoc);
      code.localGet(optLoc); code.localGet(irLoc); code.mem(OP_I32_LOAD, 2, 0); code.u8(OP_I32_EQZ); code.mem(OP_I32_STORE, 2, 0);
      code.localGet(optLoc); code.localGet(irLoc); code.mem(OP_I32_LOAD, 2, 8); code.mem(OP_I32_STORE, 2, 8);
      code.localGet(optLoc); code.localGet(irLoc); code.mem(OP_I32_LOAD, 2, 12); code.mem(OP_I32_STORE, 2, 12);
      code.localGet(optLoc); code.localSet(resLoc);
      return;
    }

    // Promise y sleep (Fase 5)
    if (name == "builtin.sleep") {
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitToF64(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[0]]));
      code.call(this.rt.impPromiseSleep);
      if (resLoc >= 0) code.localSet(resLoc);
      else code.u8(OP_DROP);
      return;
    }
    if (name == "!Promise.resolve") {
      const promDef: rc<IrType> = this.layouts.shape(ins.typeId);
      const valTid: number = promDef.arguments.length > 0 ? promDef.arguments[0] : -1;
      if (ins.operands.length > 0 && valTid >= 0 && !this.layouts.of(valTid).isVoid) {
        code.i32Const(8); code.call(this.rt.fnAlloc); code.localTee(st.tmpI32A);
        this.emitGetValue(st, code, ins.operands[0]);
        this.emitConvert(code, st.fn.values[ins.operands[0]], valTid);
        this.layouts.emitStore(code, valTid, 0);
        code.localGet(st.tmpI32A);
      } else {
        code.i32Const(0);
      }
      code.call(this.rt.impPromiseResolved);
      if (resLoc >= 0) code.localSet(resLoc);
      else code.u8(OP_DROP);
      return;
    }
    if (name == "!Promise.reject") {
      if (ins.operands.length > 0) this.emitGetValue(st, code, ins.operands[0]);
      else code.i32Const(0);
      code.call(this.rt.impPromiseRejected);
      if (resLoc >= 0) code.localSet(resLoc);
      else code.u8(OP_DROP);
      return;
    }
    if (name == "!Promise.all") {
      const promDef: rc<IrType> = this.layouts.shape(ins.typeId);
      const arrTid: number = promDef.arguments.length > 0 ? this.layouts.unwrapMemory(promDef.arguments[0]) : -1;
      const arrDef: rc<IrType> = arrTid >= 0 ? this.layouts.shape(arrTid) : promDef;
      const elemTid: number = arrDef.arguments.length > 0 ? arrDef.arguments[0] : -1;
      const elemSz: number = elemTid >= 0 && this.layouts.of(elemTid).slotSize > 0 ? this.layouts.of(elemTid).slotSize : 4;
      this.emitRuntimeArg(st, code, ins, 0);
      code.i32Const(elemSz);
      code.call(this.rt.impPromiseAll);
      if (resLoc >= 0) code.localSet(resLoc);
      else code.u8(OP_DROP);
      return;
    }
    if (name == "!Promise.race" || name == "!Promise.any") {
      this.emitRuntimeArg(st, code, ins, 0);
      code.call(name == "!Promise.race" ? this.rt.impPromiseRace : this.rt.impPromiseAny);
      if (resLoc >= 0) code.localSet(resLoc);
      else code.u8(OP_DROP);
      return;
    }
    if (name == "!Promise.allSettled") {
      const promDef: rc<IrType> = this.layouts.shape(ins.typeId);
      const arrTid: number = promDef.arguments.length > 0 ? this.layouts.unwrapMemory(promDef.arguments[0]) : -1;
      const arrDef: rc<IrType> = arrTid >= 0 ? this.layouts.shape(arrTid) : promDef;
      const resTid: number = arrDef.arguments.length > 0 ? this.layouts.unwrapMemory(arrDef.arguments[0]) : -1;
      const resDef: rc<IrType> = resTid >= 0 ? this.layouts.shape(resTid) : promDef;
      const valTid: number = resDef.arguments.length > 0 ? resDef.arguments[0] : -1;
      const elemSz: number = valTid >= 0 && this.layouts.of(valTid).slotSize > 0 ? this.layouts.of(valTid).slotSize : 4;
      this.emitRuntimeArg(st, code, ins, 0);
      code.i32Const(elemSz);
      code.call(this.rt.impPromiseAllSettled);
      if (resLoc >= 0) code.localSet(resLoc);
      else code.u8(OP_DROP);
      return;
    }
    if (name == "Promise.then" || name == "Promise.catch") {
      const isCatch: boolean = name == "Promise.catch";
      const cbTid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]);
      const cbDef: rc<IrType> = this.layouts.shape(cbTid);
      const nParams: number = cbDef.arguments.length > 0 ? cbDef.arguments.length - 1 : 0;
      const cbRetTid: number = cbDef.arguments.length > 0 ? cbDef.arguments[cbDef.arguments.length - 1] : -1;
      const cbRetL: WasmTypeLayout = cbRetTid >= 0 ? this.layouts.of(cbRetTid) : this.layouts.of(ins.typeId);
      const returnsProm: boolean = cbRetTid >= 0 && this.layouts.shape(cbRetTid).kind == "Promise";

      // Crear adaptador Wasm: (cbPtr: i32, inBoxOrErr: i32) -> i32 (outBoxPtr o promId)
      let pAdapt: number[] = [VAL_I32, VAL_I32];
      let rAdapt: number[] = [VAL_I32];
      const adaptFnIdx: number = this.mod.reserveFunc(pAdapt, rAdapt);
      const adaptSlot: number = this.mod.addTableFunc(adaptFnIdx);
      let cbSigP: number[] = [VAL_I32];
      for (let k: number = 0; k < nParams; k = k + 1) {
        const pl: WasmTypeLayout = this.layouts.of(cbDef.arguments[k]);
        if (!pl.isVoid) cbSigP.push(pl.wasmType);
      }
      let cbSigR: number[] = [];
      if (cbRetTid >= 0 && !cbRetL.isVoid) cbSigR.push(cbRetL.wasmType);
      const cbTypeIdx: number = this.mod.addType(cbSigP, cbSigR);

      let ab: ByteBuf = new ByteBuf();
      let aLocs: number[] = [VAL_I32]; // local 2 = outBoxPtr
      if (cbRetTid >= 0 && !cbRetL.isVoid) aLocs.push(cbRetL.wasmType); // local 3 = retVal
      ab.localGet(0); // envPtr
      if (nParams >= 1 && !this.layouts.of(cbDef.arguments[0]).isVoid) {
        ab.localGet(1);
        if (!isCatch) this.layouts.emitLoad(ab, cbDef.arguments[0], 0);
      }
      ab.localGet(0); ab.mem(OP_I32_LOAD, 2, 0);
      ab.u8(OP_CALL_INDIRECT); ab.u32(cbTypeIdx); ab.u32(0);
      if (cbRetTid >= 0 && !cbRetL.isVoid) {
        if (returnsProm) {
          // Devolver directamente el promId (i32)
        } else {
          ab.localSet(3);
          ab.i32Const(8); ab.call(this.rt.fnAlloc); ab.localTee(2);
          ab.localGet(3);
          this.layouts.emitStore(ab, cbRetTid, 0);
          ab.localGet(2);
        }
      } else {
        ab.i32Const(0);
      }
      this.mod.setFuncBody(adaptFnIdx, aLocs, ab);

      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRuntimeArg(st, code, ins, 1);
      code.i32Const(adaptSlot);
      code.i32Const(isCatch ? 1 : 0);
      code.i32Const(returnsProm ? 1 : 0);
      code.call(this.rt.impPromiseThen);
      if (resLoc >= 0) code.localSet(resLoc);
      else code.u8(OP_DROP);
      return;
    }

    if (name == "!String.fromCharCode" || name == "!String.fromCodePoint") {
      const cpLoc: number = st.allocLocal(VAL_I32);
      const outLoc: number = st.allocLocal(VAL_I32);
      if (ins.operands.length > 0) {
        this.emitRuntimeArg(st, code, ins, 0);
        this.emitToI32(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[0]]));
        if (name == "!String.fromCharCode") { code.i32Const(65535); code.u8(OP_I32_AND); }
      } else {
        code.i32Const(0);
      }
      code.localSet(cpLoc);
      code.i32Const(12);
      code.call(this.rt.fnAlloc);
      code.localSet(outLoc);
      code.localGet(cpLoc); code.i32Const(128); code.u8(OP_I32_LT_U);
      code.u8(OP_IF); code.u8(BLOCK_VOID);
        code.localGet(outLoc); code.i32Const(1); code.mem(OP_I32_STORE, 2, 0);
        code.localGet(outLoc); code.localGet(cpLoc); code.mem(OP_I32_STORE8, 0, 4);
        code.localGet(outLoc); code.i32Const(0); code.mem(OP_I32_STORE8, 0, 5);
      code.u8(OP_ELSE);
        code.localGet(cpLoc); code.i32Const(2048); code.u8(OP_I32_LT_U);
        code.u8(OP_IF); code.u8(BLOCK_VOID);
          code.localGet(outLoc); code.i32Const(2); code.mem(OP_I32_STORE, 2, 0);
          code.localGet(outLoc); code.i32Const(192); code.localGet(cpLoc); code.i32Const(6); code.u8(OP_I32_SHR_U); code.u8(OP_I32_OR); code.mem(OP_I32_STORE8, 0, 4);
          code.localGet(outLoc); code.i32Const(128); code.localGet(cpLoc); code.i32Const(63); code.u8(OP_I32_AND); code.u8(OP_I32_OR); code.mem(OP_I32_STORE8, 0, 5);
          code.localGet(outLoc); code.i32Const(0); code.mem(OP_I32_STORE8, 0, 6);
        code.u8(OP_ELSE);
          code.localGet(cpLoc); code.i32Const(65536); code.u8(OP_I32_LT_U);
          code.u8(OP_IF); code.u8(BLOCK_VOID);
            code.localGet(outLoc); code.i32Const(3); code.mem(OP_I32_STORE, 2, 0);
            code.localGet(outLoc); code.i32Const(224); code.localGet(cpLoc); code.i32Const(12); code.u8(OP_I32_SHR_U); code.u8(OP_I32_OR); code.mem(OP_I32_STORE8, 0, 4);
            code.localGet(outLoc); code.i32Const(128); code.localGet(cpLoc); code.i32Const(6); code.u8(OP_I32_SHR_U); code.i32Const(63); code.u8(OP_I32_AND); code.u8(OP_I32_OR); code.mem(OP_I32_STORE8, 0, 5);
            code.localGet(outLoc); code.i32Const(128); code.localGet(cpLoc); code.i32Const(63); code.u8(OP_I32_AND); code.u8(OP_I32_OR); code.mem(OP_I32_STORE8, 0, 6);
            code.localGet(outLoc); code.i32Const(0); code.mem(OP_I32_STORE8, 0, 7);
          code.u8(OP_ELSE);
            code.localGet(outLoc); code.i32Const(4); code.mem(OP_I32_STORE, 2, 0);
            code.localGet(outLoc); code.i32Const(240); code.localGet(cpLoc); code.i32Const(18); code.u8(OP_I32_SHR_U); code.i32Const(7); code.u8(OP_I32_AND); code.u8(OP_I32_OR); code.mem(OP_I32_STORE8, 0, 4);
            code.localGet(outLoc); code.i32Const(128); code.localGet(cpLoc); code.i32Const(12); code.u8(OP_I32_SHR_U); code.i32Const(63); code.u8(OP_I32_AND); code.u8(OP_I32_OR); code.mem(OP_I32_STORE8, 0, 5);
            code.localGet(outLoc); code.i32Const(128); code.localGet(cpLoc); code.i32Const(6); code.u8(OP_I32_SHR_U); code.i32Const(63); code.u8(OP_I32_AND); code.u8(OP_I32_OR); code.mem(OP_I32_STORE8, 0, 6);
            code.localGet(outLoc); code.i32Const(128); code.localGet(cpLoc); code.i32Const(63); code.u8(OP_I32_AND); code.u8(OP_I32_OR); code.mem(OP_I32_STORE8, 0, 7);
            code.localGet(outLoc); code.i32Const(0); code.mem(OP_I32_STORE8, 0, 8);
          code.u8(OP_END);
        code.u8(OP_END);
      code.u8(OP_END);
      if (resLoc >= 0) { code.localGet(outLoc); code.localSet(resLoc); }
      return;
    }

    this.fail("Capacidad runtime no soportada aún en --target wasm: " + name, ins.source);
  }

  emitStringRuntimeCall(st: ref<FuncCompileState>, code: ref<ByteBuf>, ins: rc<IrInstruction>, name: string, resLoc: number): void {
    if (resLoc < 0) return;
    if (name == "string.slice" || name == "string.substring") {
      this.emitRuntimeArg(st, code, ins, 0); code.localTee(st.tmpI32A);
      if (ins.operands.length >= 2) {
        this.emitRuntimeArg(st, code, ins, 1); this.emitToI32(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]));
      } else { code.i32Const(0); }
      if (ins.operands.length >= 3) {
        this.emitRuntimeArg(st, code, ins, 2); this.emitToI32(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[2]]));
      } else { code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 0); }
      code.call(this.rt.fnStrSlice);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.indexOf") {
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRuntimeArg(st, code, ins, 1);
      if (ins.operands.length >= 3) {
        this.emitRuntimeArg(st, code, ins, 2); this.emitToI32(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[2]]));
        code.call(this.rt.fnStrIndexOfFrom);
      } else {
        code.call(this.rt.fnStrIndexOf);
      }
      if (this.layouts.of(ins.typeId).wasmType == VAL_F64) code.u8(OP_F64_CONVERT_I32_S);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.lastIndexOf") {
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRuntimeArg(st, code, ins, 1);
      code.call(this.rt.fnStrLastIndexOf);
      if (this.layouts.of(ins.typeId).wasmType == VAL_F64) code.u8(OP_F64_CONVERT_I32_S);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.includes") {
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRuntimeArg(st, code, ins, 1);
      code.call(this.rt.fnStrIndexOf);
      code.i32Const(0); code.u8(OP_I32_GE_S);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.startsWith") {
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRuntimeArg(st, code, ins, 1);
      code.call(this.rt.fnStrIndexOf);
      code.u8(OP_I32_EQZ);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.endsWith") {
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRuntimeArg(st, code, ins, 1);
      code.call(this.rt.fnStrEndsWith);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.trim" || name == "string.trimStart" || name == "string.trimEnd") {
      this.emitRuntimeArg(st, code, ins, 0);
      code.i32Const(name == "string.trim" ? 3 : (name == "string.trimStart" ? 1 : 2));
      code.call(this.rt.fnStrTrim);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.toLowerCase" || name == "string.toUpperCase") {
      this.emitRuntimeArg(st, code, ins, 0);
      code.i32Const(name == "string.toUpperCase" ? 1 : 0);
      code.call(this.rt.fnStrCase);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.repeat") {
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRuntimeArg(st, code, ins, 1); this.emitToI32(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]));
      code.call(this.rt.fnStrRepeat);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.padStart" || name == "string.padEnd") {
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRuntimeArg(st, code, ins, 1); this.emitToI32(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]));
      if (ins.operands.length >= 3) this.emitRuntimeArg(st, code, ins, 2);
      else code.i32Const(this.rt.internString(" "));
      code.i32Const(name == "string.padStart" ? 1 : 0);
      code.call(this.rt.fnStrPad);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.replace" || name == "string.replaceAll") {
      const arg1Tid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]);
      if (this.isRegexpRecord(arg1Tid)) {
        this.emitRuntimeArg(st, code, ins, 0);
        this.emitRegexpSourceAndFlags(st, code, ins, 1);
        this.emitRuntimeArg(st, code, ins, 2);
        code.i32Const(name == "string.replaceAll" ? 1 : 0);
        code.call(this.rt.impRegexpReplace);
        code.localSet(resLoc);
        return;
      }
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRuntimeArg(st, code, ins, 1);
      this.emitRuntimeArg(st, code, ins, 2);
      code.i32Const(name == "string.replaceAll" ? 1 : 0);
      code.call(this.rt.fnStrReplace);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.split") {
      const arg1Tid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]);
      if (this.isRegexpRecord(arg1Tid)) {
        this.emitRuntimeArg(st, code, ins, 0);
        this.emitRegexpSourceAndFlags(st, code, ins, 1);
        code.call(this.rt.impRegexpSplit);
        code.localSet(resLoc);
        return;
      }
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRuntimeArg(st, code, ins, 1);
      code.call(this.rt.fnStrSplit);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.match") {
      const arrLoc: number = st.allocLocal(VAL_I32);
      const optLoc: number = st.allocLocal(VAL_I32);
      const ol: WasmTypeLayout = this.layouts.of(ins.typeId);
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRegexpSourceAndFlags(st, code, ins, 1);
      code.call(this.rt.impRegexpMatch);
      code.localSet(arrLoc);
      code.i32Const(ol.bodySize > 0 ? ol.bodySize : 16); code.call(this.rt.fnAlloc); code.localSet(optLoc);
      code.localGet(arrLoc); code.u8(OP_I32_EQZ);
      code.u8(OP_IF); code.u8(BLOCK_VOID);
        code.localGet(optLoc); code.i32Const(0); code.mem(OP_I32_STORE, 2, 0);
      code.u8(OP_ELSE);
        code.localGet(optLoc); code.i32Const(1); code.mem(OP_I32_STORE, 2, 0);
        code.localGet(optLoc); code.localGet(arrLoc); code.mem(OP_I32_STORE, 2, 8);
      code.u8(OP_END);
      code.localGet(optLoc); code.localSet(resLoc);
      return;
    }
    if (name == "string.matchAll") {
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRegexpSourceAndFlags(st, code, ins, 1);
      code.call(this.rt.impRegexpMatchAll);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.search") {
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRegexpSourceAndFlags(st, code, ins, 1);
      code.call(this.rt.impRegexpSearch);
      if (this.layouts.of(ins.typeId).wasmType == VAL_I32) code.u8(OP_I32_TRUNC_F64_S);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.charCodeAt") {
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(st.tmpI32A);
      this.emitRuntimeArg(st, code, ins, 1); this.emitToI32(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]])); code.localSet(st.tmpI32B);
      code.localGet(st.tmpI32B); code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 0); code.u8(OP_I32_LT_U);
      code.u8(OP_IF); code.u8(VAL_F64);
        code.localGet(st.tmpI32A); code.localGet(st.tmpI32B); code.u8(OP_I32_ADD); code.mem(OP_I32_LOAD8_U, 0, 4);
        code.u8(OP_F64_CONVERT_I32_U);
      code.u8(OP_ELSE);
        code.f64Const(0 / 0);
      code.u8(OP_END);
      code.localSet(resLoc);
      return;
    }
    if (name == "string.charAt") {
      this.emitRuntimeArg(st, code, ins, 0);
      this.emitRuntimeArg(st, code, ins, 1); this.emitToI32(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]])); code.localTee(st.tmpI32B);
      code.localGet(st.tmpI32B); code.i32Const(1); code.u8(OP_I32_ADD);
      code.call(this.rt.fnStrSlice);
      code.localSet(resLoc);
      return;
    }
    this.fail("Método de string no soportado aún en --target wasm: " + name, ins.source);
  }

  isRegexpRecord(tid: number): boolean {
    const def: rc<IrType> = this.layouts.shape(tid);
    return def.kind == "record" && indexOfStr(def.names, "source") >= 0 && indexOfStr(def.names, "flags") >= 0;
  }

  // Extrae los campos (source, flags) de un argumento RegExp (record o rc<RegExp> o ref) dejándolos en pila.
  emitRegexpSourceAndFlags(st: ref<FuncCompileState>, code: ref<ByteBuf>, ins: rc<IrInstruction>, k: number): void {
    const rawTid: number = st.fn.values[ins.operands[k]];
    const innerTid: number = this.layouts.unwrapMemory(rawTid);
    const def: rc<IrType> = this.layouts.shape(innerTid);
    const l: WasmTypeLayout = this.layouts.of(innerTid);
    const srcIdx: number = indexOfStr(def.names, "source");
    const flgIdx: number = indexOfStr(def.names, "flags");
    const srcOff: number = srcIdx >= 0 ? l.fieldOffsets[srcIdx] : 0;
    const flgOff: number = flgIdx >= 0 ? l.fieldOffsets[flgIdx] : 4;
    const reLoc: number = st.allocLocal(VAL_I32);
    this.emitGetValue(st, code, ins.operands[k]);
    // Desenvolver tantos niveles de ref/constRef/rc/constRc como existan hasta llegar al puntero record
    let cur: number = rawTid;
    let guard: number = 0;
    while (cur >= 0 && cur < this.project.typeDefinitions.length && guard < 8) {
      const kd: string = this.layouts.shape(cur).kind;
      if ((kd == "ref" || kd == "constRef" || kd == "rc" || kd == "constRc" || kd == "ptr" || kd == "constPtr") && this.layouts.shape(cur).arguments.length > 0) {
        code.mem(OP_I32_LOAD, 2, 0);
        cur = this.layouts.shape(cur).arguments[0];
        guard = guard + 1;
        continue;
      }
      if (kd == "readonly" && this.layouts.shape(cur).arguments.length > 0) {
        cur = this.layouts.shape(cur).arguments[0];
        guard = guard + 1;
        continue;
      }
      break;
    }
    code.localSet(reLoc);
    code.localGet(reLoc); code.mem(OP_I32_LOAD, 2, srcOff);
    code.localGet(reLoc); code.mem(OP_I32_LOAD, 2, flgOff);
  }

  emitArrayRuntimeCall(st: ref<FuncCompileState>, code: ref<ByteBuf>, ins: rc<IrInstruction>, name: string, resLoc: number): void {
    const arrTid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[0]]);
    const arrDef: rc<IrType> = this.layouts.shape(arrTid);
    const elemTid: number = arrDef.arguments.length > 0 ? arrDef.arguments[0] : (ins.operands.length > 1 ? st.fn.values[ins.operands[1]] : -1);
    const elemL: WasmTypeLayout = this.layouts.of(elemTid);
    const elemSz: number = elemL.slotSize > 0 ? elemL.slotSize : 4;

    if (name == "array.push") {
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(st.tmpI32A);
      for (let k: number = 1; k < ins.operands.length; k = k + 1) {
        code.localGet(st.tmpI32A); code.i32Const(elemSz); code.call(this.rt.fnArrPushSlot);
        this.emitGetValue(st, code, ins.operands[k]);
        this.emitConvert(code, st.fn.values[ins.operands[k]], elemTid);
        this.layouts.emitStore(code, elemTid, 0);
      }
      if (resLoc >= 0) {
        code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 0);
        if (this.layouts.of(ins.typeId).wasmType == VAL_F64) code.u8(OP_F64_CONVERT_I32_S);
        code.localSet(resLoc);
      }
      return;
    }
    if (name == "array.pop") {
      const ol: WasmTypeLayout = this.layouts.of(ins.typeId);
      const isOpt: boolean = this.layouts.shape(ins.typeId).kind == "Optional";
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(st.tmpI32A);
      code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 0); code.localSet(st.tmpI32B);
      if (isOpt) {
        const optLoc: number = st.allocLocal(VAL_I32);
        code.i32Const(ol.bodySize > 0 ? ol.bodySize : 16); code.call(this.rt.fnAlloc); code.localSet(optLoc);
        code.localGet(st.tmpI32B); code.i32Const(0); code.u8(OP_I32_GT_S);
        code.u8(OP_IF); code.u8(BLOCK_VOID);
          code.localGet(st.tmpI32B); code.i32Const(1); code.u8(OP_I32_SUB); code.localSet(st.tmpI32B);
          code.localGet(st.tmpI32A); code.localGet(st.tmpI32B); code.mem(OP_I32_STORE, 2, 0);
          code.localGet(optLoc); code.i32Const(1); code.mem(OP_I32_STORE, 2, 0);
          code.localGet(optLoc);
          code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 8);
          code.localGet(st.tmpI32B); code.i32Const(elemSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
          this.layouts.emitLoad(code, elemTid, 0);
          this.layouts.emitStore(code, elemTid, 8);
        code.u8(OP_ELSE);
          code.localGet(optLoc); code.i32Const(0); code.mem(OP_I32_STORE, 2, 0);
        code.u8(OP_END);
        if (resLoc >= 0) { code.localGet(optLoc); code.localSet(resLoc); }
      } else {
        code.localGet(st.tmpI32B); code.i32Const(1); code.u8(OP_I32_LT_S);
        code.u8(OP_IF); code.u8(BLOCK_VOID); code.u8(OP_UNREACHABLE); code.u8(OP_END);
        code.localGet(st.tmpI32B); code.i32Const(1); code.u8(OP_I32_SUB); code.localSet(st.tmpI32B);
        code.localGet(st.tmpI32A); code.localGet(st.tmpI32B); code.mem(OP_I32_STORE, 2, 0);
        if (resLoc >= 0) {
          code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 8);
          code.localGet(st.tmpI32B); code.i32Const(elemSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
          this.layouts.emitLoad(code, elemTid, 0);
          code.localSet(resLoc);
        }
      }
      return;
    }
    if (name == "array.shift") {
      const ol: WasmTypeLayout = this.layouts.of(ins.typeId);
      const isOpt: boolean = this.layouts.shape(ins.typeId).kind == "Optional";
      const arrLoc: number = st.allocLocal(VAL_I32);
      const optLoc: number = st.allocLocal(VAL_I32);
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(arrLoc);
      if (isOpt) {
        code.i32Const(ol.bodySize > 0 ? ol.bodySize : 16); code.call(this.rt.fnAlloc); code.localSet(optLoc);
        code.localGet(arrLoc); code.mem(OP_I32_LOAD, 2, 0); code.i32Const(0); code.u8(OP_I32_GT_S);
        code.u8(OP_IF); code.u8(BLOCK_VOID);
          code.localGet(optLoc); code.i32Const(1); code.mem(OP_I32_STORE, 2, 0);
          code.localGet(optLoc);
          code.localGet(arrLoc); code.mem(OP_I32_LOAD, 2, 8);
          this.layouts.emitLoad(code, elemTid, 0);
          this.layouts.emitStore(code, elemTid, 8);
          code.localGet(arrLoc); code.i32Const(elemSz); code.call(this.rt.fnArrShiftLeft);
        code.u8(OP_ELSE);
          code.localGet(optLoc); code.i32Const(0); code.mem(OP_I32_STORE, 2, 0);
        code.u8(OP_END);
        if (resLoc >= 0) { code.localGet(optLoc); code.localSet(resLoc); }
      } else {
        code.localGet(arrLoc); code.mem(OP_I32_LOAD, 2, 0); code.i32Const(1); code.u8(OP_I32_LT_S);
        code.u8(OP_IF); code.u8(BLOCK_VOID); code.u8(OP_UNREACHABLE); code.u8(OP_END);
        if (resLoc >= 0) {
          code.localGet(arrLoc); code.mem(OP_I32_LOAD, 2, 8);
          this.layouts.emitLoad(code, elemTid, 0);
          code.localSet(resLoc);
        }
        code.localGet(arrLoc); code.i32Const(elemSz); code.call(this.rt.fnArrShiftLeft);
      }
      return;
    }
    if (name == "array.unshift") {
      const arrLoc: number = st.allocLocal(VAL_I32);
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(arrLoc);
      // Insertar en orden inverso al frente para mantener el orden de argumentos
      for (let k: number = ins.operands.length - 1; k >= 1; k = k - 1) {
        code.localGet(arrLoc); code.i32Const(elemSz); code.call(this.rt.fnArrUnshiftSlot);
        this.emitGetValue(st, code, ins.operands[k]);
        this.emitConvert(code, st.fn.values[ins.operands[k]], elemTid);
        this.layouts.emitStore(code, elemTid, 0);
      }
      if (resLoc >= 0) {
        code.localGet(arrLoc); code.mem(OP_I32_LOAD, 2, 0);
        if (this.layouts.of(ins.typeId).wasmType == VAL_F64) code.u8(OP_F64_CONVERT_I32_S);
        code.localSet(resLoc);
      }
      return;
    }
    if (name == "array.slice") {
      if (resLoc >= 0) {
        this.emitRuntimeArg(st, code, ins, 0); code.localTee(st.tmpI32A);
        if (ins.operands.length >= 2) {
          this.emitRuntimeArg(st, code, ins, 1); this.emitToI32(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]));
        } else { code.i32Const(0); }
        if (ins.operands.length >= 3) {
          this.emitRuntimeArg(st, code, ins, 2); this.emitToI32(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[2]]));
        } else { code.localGet(st.tmpI32A); code.mem(OP_I32_LOAD, 2, 0); }
        code.i32Const(elemSz);
        code.call(this.rt.fnArrSlice);
        code.localSet(resLoc);
      }
      return;
    }
    if (name == "array.reverse") {
      this.emitRuntimeArg(st, code, ins, 0);
      code.i32Const(elemSz);
      code.call(this.rt.fnArrReverse);
      if (resLoc >= 0) code.localSet(resLoc);
      else code.u8(OP_DROP);
      return;
    }
    if (name == "array.concat") {
      if (resLoc < 0) return;
      const outLoc: number = st.allocLocal(VAL_I32);
      const srcLoc: number = st.allocLocal(VAL_I32);
      const iLoc: number = st.allocLocal(VAL_I32);
      const lenLoc: number = st.allocLocal(VAL_I32);
      this.emitRuntimeArg(st, code, ins, 0); code.i32Const(elemSz); code.call(this.rt.fnArrClone); code.localSet(outLoc);
      for (let k: number = 1; k < ins.operands.length; k = k + 1) {
        const argTid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[k]]);
        if (this.layouts.of(argTid).isArray) {
          this.emitRuntimeArg(st, code, ins, k); code.localSet(srcLoc);
          code.localGet(srcLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(lenLoc);
          code.i32Const(0); code.localSet(iLoc);
          code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
            code.u8(OP_LOOP); code.u8(BLOCK_VOID);
              code.localGet(iLoc); code.localGet(lenLoc); code.u8(OP_I32_GE_S); code.u8(OP_BR_IF); code.u32(1);
              code.localGet(outLoc); code.i32Const(elemSz); code.call(this.rt.fnArrPushSlot);
              code.localGet(srcLoc); code.mem(OP_I32_LOAD, 2, 8);
              code.localGet(iLoc); code.i32Const(elemSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
              this.layouts.emitLoad(code, elemTid, 0);
              this.layouts.emitStore(code, elemTid, 0);
              code.localGet(iLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.localSet(iLoc);
              code.u8(OP_BR); code.u32(0);
            code.u8(OP_END);
          code.u8(OP_END);
        } else {
          code.localGet(outLoc); code.i32Const(elemSz); code.call(this.rt.fnArrPushSlot);
          this.emitRuntimeArg(st, code, ins, k);
          this.emitConvert(code, argTid, elemTid);
          this.layouts.emitStore(code, elemTid, 0);
        }
      }
      code.localGet(outLoc); code.localSet(resLoc);
      return;
    }
    if (name == "array.indexOf" || name == "array.includes") {
      if (resLoc < 0) return;
      const arrLoc: number = st.allocLocal(VAL_I32);
      const targetLoc: number = st.allocLocal(elemL.wasmType);
      const idxLoc: number = st.allocLocal(VAL_I32);
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(arrLoc);
      this.emitRuntimeArg(st, code, ins, 1);
      this.emitConvert(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]), elemTid);
      code.localSet(targetLoc);
      this.emitFindKeyIndex(st, code, arrLoc, elemTid, targetLoc, idxLoc);
      code.localGet(idxLoc);
      if (name == "array.includes") {
        code.i32Const(0); code.u8(OP_I32_GE_S);
      } else if (this.layouts.of(ins.typeId).wasmType == VAL_F64) {
        code.u8(OP_F64_CONVERT_I32_S);
      }
      code.localSet(resLoc);
      return;
    }
    if (name == "array.join") {
      if (resLoc < 0) return;
      const arrLoc: number = st.allocLocal(VAL_I32);
      const sepLoc: number = st.allocLocal(VAL_I32);
      const accLoc: number = st.allocLocal(VAL_I32);
      const iLoc: number = st.allocLocal(VAL_I32);
      const lenLoc: number = st.allocLocal(VAL_I32);
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(arrLoc);
      if (ins.operands.length >= 2) this.emitRuntimeArg(st, code, ins, 1);
      else code.i32Const(this.rt.internString(","));
      code.localSet(sepLoc);
      code.i32Const(this.rt.strEmptyPtr); code.localSet(accLoc);
      code.localGet(arrLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(lenLoc);
      code.i32Const(0); code.localSet(iLoc);
      code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
        code.u8(OP_LOOP); code.u8(BLOCK_VOID);
          code.localGet(iLoc); code.localGet(lenLoc); code.u8(OP_I32_GE_S); code.u8(OP_BR_IF); code.u32(1);
          code.localGet(iLoc); code.i32Const(0); code.u8(OP_I32_GT_S);
          code.u8(OP_IF); code.u8(BLOCK_VOID);
            code.localGet(accLoc); code.localGet(sepLoc); code.call(this.rt.fnStrConcat); code.localSet(accLoc);
          code.u8(OP_END);
          code.localGet(accLoc);
          code.localGet(arrLoc); code.mem(OP_I32_LOAD, 2, 8);
          code.localGet(iLoc); code.i32Const(elemSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
          this.layouts.emitLoad(code, elemTid, 0);
          this.emitStackValToString(code, elemTid);
          code.call(this.rt.fnStrConcat); code.localSet(accLoc);
          code.localGet(iLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.localSet(iLoc);
          code.u8(OP_BR); code.u32(0);
        code.u8(OP_END);
      code.u8(OP_END);
      code.localGet(accLoc); code.localSet(resLoc);
      return;
    }

    // Métodos de orden superior con callback (closure + call_indirect)
    if (name == "array.forEach" || name == "array.map" || name == "array.filter"
        || name == "array.find" || name == "array.findIndex" || name == "array.some" || name == "array.every") {
      const arrLoc: number = st.allocLocal(VAL_I32);
      const cbLoc: number = st.allocLocal(VAL_I32);
      const cbTid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]);
      const iLoc: number = st.allocLocal(VAL_I32);
      const lenLoc: number = st.allocLocal(VAL_I32);
      const elemLoc: number = st.allocLocal(elemL.wasmType);
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(arrLoc);
      this.emitRuntimeArg(st, code, ins, 1); code.localSet(cbLoc);
      code.localGet(arrLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(lenLoc);
      code.i32Const(0); code.localSet(iLoc);

      let outLoc: number = -1;
      let outElemTid: number = elemTid;
      let outElemSz: number = elemSz;
      if (name == "array.map" || name == "array.filter") {
        const resDef: rc<IrType> = this.layouts.shape(ins.typeId);
        if (resDef.arguments.length > 0) {
          outElemTid = resDef.arguments[0];
          outElemSz = this.layouts.of(outElemTid).slotSize > 0 ? this.layouts.of(outElemTid).slotSize : 4;
        }
        outLoc = st.allocLocal(VAL_I32);
        code.localGet(lenLoc); code.i32Const(outElemSz); code.call(this.rt.fnArrNew); code.localSet(outLoc);
      } else if (name == "array.find") {
        outLoc = st.allocLocal(VAL_I32);
        const ol: WasmTypeLayout = this.layouts.of(ins.typeId);
        code.i32Const(ol.bodySize > 0 ? ol.bodySize : 16); code.call(this.rt.fnAlloc); code.localTee(outLoc);
        code.i32Const(0); code.mem(OP_I32_STORE, 2, 0);
      } else if (name == "array.findIndex") {
        outLoc = st.allocLocal(VAL_I32);
        code.i32Const(-1); code.localSet(outLoc);
      } else if (name == "array.some") {
        outLoc = st.allocLocal(VAL_I32);
        code.i32Const(0); code.localSet(outLoc);
      } else if (name == "array.every") {
        outLoc = st.allocLocal(VAL_I32);
        code.i32Const(1); code.localSet(outLoc);
      }

      code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
        code.u8(OP_LOOP); code.u8(BLOCK_VOID);
          code.localGet(iLoc); code.localGet(lenLoc); code.u8(OP_I32_GE_S); code.u8(OP_BR_IF); code.u32(1);
          code.localGet(arrLoc); code.mem(OP_I32_LOAD, 2, 8);
          code.localGet(iLoc); code.i32Const(elemSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
          this.layouts.emitLoad(code, elemTid, 0); code.localSet(elemLoc);

          if (name == "array.forEach") {
            const rt: number = this.emitArrayCallbackCall(st, code, cbLoc, cbTid, elemLoc, elemTid, iLoc, arrLoc);
            if (rt >= 0 && !this.layouts.of(rt).isVoid) code.u8(OP_DROP);
          } else if (name == "array.map") {
            code.localGet(outLoc); code.i32Const(outElemSz); code.call(this.rt.fnArrPushSlot);
            const rt: number = this.emitArrayCallbackCall(st, code, cbLoc, cbTid, elemLoc, elemTid, iLoc, arrLoc);
            if (rt >= 0) this.emitConvert(code, rt, outElemTid);
            this.layouts.emitStore(code, outElemTid, 0);
          } else if (name == "array.filter") {
            this.emitArrayCallbackCall(st, code, cbLoc, cbTid, elemLoc, elemTid, iLoc, arrLoc);
            code.u8(OP_IF); code.u8(BLOCK_VOID);
              code.localGet(outLoc); code.i32Const(outElemSz); code.call(this.rt.fnArrPushSlot);
              code.localGet(elemLoc);
              this.layouts.emitStore(code, outElemTid, 0);
            code.u8(OP_END);
          } else if (name == "array.find") {
            this.emitArrayCallbackCall(st, code, cbLoc, cbTid, elemLoc, elemTid, iLoc, arrLoc);
            code.u8(OP_IF); code.u8(BLOCK_VOID);
              code.localGet(outLoc); code.i32Const(1); code.mem(OP_I32_STORE, 2, 0);
              code.localGet(outLoc); code.localGet(elemLoc); this.layouts.emitStore(code, elemTid, 8);
              code.u8(OP_BR); code.u32(2);
            code.u8(OP_END);
          } else if (name == "array.findIndex") {
            this.emitArrayCallbackCall(st, code, cbLoc, cbTid, elemLoc, elemTid, iLoc, arrLoc);
            code.u8(OP_IF); code.u8(BLOCK_VOID);
              code.localGet(iLoc); code.localSet(outLoc);
              code.u8(OP_BR); code.u32(2);
            code.u8(OP_END);
          } else if (name == "array.some") {
            this.emitArrayCallbackCall(st, code, cbLoc, cbTid, elemLoc, elemTid, iLoc, arrLoc);
            code.u8(OP_IF); code.u8(BLOCK_VOID);
              code.i32Const(1); code.localSet(outLoc);
              code.u8(OP_BR); code.u32(2);
            code.u8(OP_END);
          } else if (name == "array.every") {
            this.emitArrayCallbackCall(st, code, cbLoc, cbTid, elemLoc, elemTid, iLoc, arrLoc);
            code.u8(OP_I32_EQZ);
            code.u8(OP_IF); code.u8(BLOCK_VOID);
              code.i32Const(0); code.localSet(outLoc);
              code.u8(OP_BR); code.u32(2);
            code.u8(OP_END);
          }
          code.localGet(iLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.localSet(iLoc);
          code.u8(OP_BR); code.u32(0);
        code.u8(OP_END);
      code.u8(OP_END);

      if (resLoc >= 0 && outLoc >= 0) {
        code.localGet(outLoc);
        if (name == "array.findIndex" && this.layouts.of(ins.typeId).wasmType == VAL_F64) code.u8(OP_F64_CONVERT_I32_S);
        code.localSet(resLoc);
      }
      return;
    }

    if (name == "array.reduce") {
      if (resLoc < 0) return;
      const arrLoc: number = st.allocLocal(VAL_I32);
      const cbLoc: number = st.allocLocal(VAL_I32);
      const cbTid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]);
      const cbDef: rc<IrType> = this.layouts.shape(cbTid);
      const nParams: number = cbDef.arguments.length > 0 ? cbDef.arguments.length - 1 : 2;
      const accTid: number = ins.typeId;
      const accL: WasmTypeLayout = this.layouts.of(accTid);
      const accLoc: number = st.allocLocal(accL.wasmType);
      const iLoc: number = st.allocLocal(VAL_I32);
      const lenLoc: number = st.allocLocal(VAL_I32);
      const elemLoc: number = st.allocLocal(elemL.wasmType);

      let sigParams: number[] = [VAL_I32];
      for (let k: number = 0; k < nParams; k = k + 1) {
        const pl: WasmTypeLayout = this.layouts.of(cbDef.arguments[k]);
        if (!pl.isVoid) sigParams.push(pl.wasmType);
      }
      let sigResults: number[] = [];
      if (!accL.isVoid) sigResults.push(accL.wasmType);
      const typeIdx: number = this.mod.addType(sigParams, sigResults);

      this.emitRuntimeArg(st, code, ins, 0); code.localSet(arrLoc);
      this.emitRuntimeArg(st, code, ins, 1); code.localSet(cbLoc);
      code.localGet(arrLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(lenLoc);
      if (ins.operands.length >= 3) {
        this.emitRuntimeArg(st, code, ins, 2);
        this.emitConvert(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[2]]), accTid);
        code.localSet(accLoc);
        code.i32Const(0); code.localSet(iLoc);
      } else {
        code.localGet(lenLoc); code.i32Const(1); code.u8(OP_I32_LT_S);
        code.u8(OP_IF); code.u8(BLOCK_VOID); code.u8(OP_UNREACHABLE); code.u8(OP_END);
        code.localGet(arrLoc); code.mem(OP_I32_LOAD, 2, 8);
        this.layouts.emitLoad(code, elemTid, 0);
        this.emitConvert(code, elemTid, accTid);
        code.localSet(accLoc);
        code.i32Const(1); code.localSet(iLoc);
      }

      code.u8(OP_BLOCK); code.u8(BLOCK_VOID);
        code.u8(OP_LOOP); code.u8(BLOCK_VOID);
          code.localGet(iLoc); code.localGet(lenLoc); code.u8(OP_I32_GE_S); code.u8(OP_BR_IF); code.u32(1);
          code.localGet(arrLoc); code.mem(OP_I32_LOAD, 2, 8);
          code.localGet(iLoc); code.i32Const(elemSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
          this.layouts.emitLoad(code, elemTid, 0); code.localSet(elemLoc);

          code.localGet(cbLoc); // envPtr
          code.localGet(accLoc);
          if (nParams >= 1) this.emitConvert(code, accTid, cbDef.arguments[0]);
          if (nParams >= 2) { code.localGet(elemLoc); this.emitConvert(code, elemTid, cbDef.arguments[1]); }
          if (nParams >= 3) {
            code.localGet(iLoc);
            if (this.layouts.of(cbDef.arguments[2]).wasmType == VAL_F64) code.u8(OP_F64_CONVERT_I32_S);
          }
          if (nParams >= 4) code.localGet(arrLoc);
          code.localGet(cbLoc); code.mem(OP_I32_LOAD, 2, 0);
          code.u8(OP_CALL_INDIRECT); code.u32(typeIdx); code.u32(0);
          code.localSet(accLoc);

          code.localGet(iLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.localSet(iLoc);
          code.u8(OP_BR); code.u32(0);
        code.u8(OP_END);
      code.u8(OP_END);
      code.localGet(accLoc); code.localSet(resLoc);
      return;
    }

    this.fail("Método de Array no soportado aún en --target wasm: " + name, ins.source);
  }

  emitMapSetRuntimeCall(st: ref<FuncCompileState>, code: ref<ByteBuf>, ins: rc<IrInstruction>, name: string, resLoc: number): void {
    const colTid: number = this.layouts.unwrapMemory(st.fn.values[ins.operands[0]]);
    const colDef: rc<IrType> = this.layouts.shape(colTid);
    const isMap: boolean = colDef.kind == "Map" || name.startsWith("Map.");
    const kTid: number = colDef.arguments.length > 0 ? colDef.arguments[0] : -1;
    const vTid: number = isMap && colDef.arguments.length > 1 ? colDef.arguments[1] : -1;
    const kL: WasmTypeLayout = this.layouts.of(kTid);
    const kSz: number = kL.slotSize > 0 ? kL.slotSize : 4;
    const vSz: number = vTid >= 0 && this.layouts.of(vTid).slotSize > 0 ? this.layouts.of(vTid).slotSize : 0;

    if (name == "Map.clear" || name == "Set.clear") {
      this.emitRuntimeArg(st, code, ins, 0);
      code.i32Const(0); code.mem(OP_I32_STORE, 2, 0);
      return;
    }
    if (name == "Map.keys" || name == "Set.values") {
      if (resLoc >= 0) {
        this.emitRuntimeArg(st, code, ins, 0);
        code.i32Const(kSz); code.i32Const(0);
        code.call(this.rt.fnMapKeysOrVals);
        code.localSet(resLoc);
      }
      return;
    }
    if (name == "Map.values") {
      if (resLoc >= 0) {
        this.emitRuntimeArg(st, code, ins, 0);
        code.i32Const(vSz > 0 ? vSz : 4); code.i32Const(1);
        code.call(this.rt.fnMapKeysOrVals);
        code.localSet(resLoc);
      }
      return;
    }
    if (name == "Map.has" || name == "Set.has") {
      if (resLoc < 0) return;
      const mLoc: number = st.allocLocal(VAL_I32);
      const keyLoc: number = st.allocLocal(kL.wasmType);
      const idxLoc: number = st.allocLocal(VAL_I32);
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(mLoc);
      this.emitRuntimeArg(st, code, ins, 1);
      this.emitConvert(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]), kTid);
      code.localSet(keyLoc);
      this.emitFindKeyIndex(st, code, mLoc, kTid, keyLoc, idxLoc);
      code.localGet(idxLoc); code.i32Const(0); code.u8(OP_I32_GE_S);
      code.localSet(resLoc);
      return;
    }
    if (name == "Map.get") {
      if (resLoc < 0) return;
      const mLoc: number = st.allocLocal(VAL_I32);
      const keyLoc: number = st.allocLocal(kL.wasmType);
      const idxLoc: number = st.allocLocal(VAL_I32);
      const optLoc: number = st.allocLocal(VAL_I32);
      const ol: WasmTypeLayout = this.layouts.of(ins.typeId);
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(mLoc);
      this.emitRuntimeArg(st, code, ins, 1);
      this.emitConvert(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]), kTid);
      code.localSet(keyLoc);
      this.emitFindKeyIndex(st, code, mLoc, kTid, keyLoc, idxLoc);
      code.i32Const(ol.bodySize > 0 ? ol.bodySize : 16); code.call(this.rt.fnAlloc); code.localSet(optLoc);
      code.localGet(idxLoc); code.i32Const(0); code.u8(OP_I32_GE_S);
      code.u8(OP_IF); code.u8(BLOCK_VOID);
        code.localGet(optLoc); code.i32Const(1); code.mem(OP_I32_STORE, 2, 0);
        code.localGet(optLoc);
        code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 12);
        code.localGet(idxLoc); code.i32Const(vSz > 0 ? vSz : 4); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
        this.layouts.emitLoad(code, vTid, 0);
        this.layouts.emitStore(code, vTid, 8);
      code.u8(OP_ELSE);
        code.localGet(optLoc); code.i32Const(0); code.mem(OP_I32_STORE, 2, 0);
      code.u8(OP_END);
      code.localGet(optLoc); code.localSet(resLoc);
      return;
    }
    if (name == "Map.set") {
      const mLoc: number = st.allocLocal(VAL_I32);
      const keyLoc: number = st.allocLocal(kL.wasmType);
      const valLoc: number = st.allocLocal(this.layouts.of(vTid).wasmType);
      const idxLoc: number = st.allocLocal(VAL_I32);
      const cntLoc: number = st.allocLocal(VAL_I32);
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(mLoc);
      this.emitRuntimeArg(st, code, ins, 1);
      this.emitConvert(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]), kTid);
      code.localSet(keyLoc);
      this.emitRuntimeArg(st, code, ins, 2);
      this.emitConvert(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[2]]), vTid);
      code.localSet(valLoc);
      this.emitFindKeyIndex(st, code, mLoc, kTid, keyLoc, idxLoc);
      code.localGet(idxLoc); code.i32Const(0); code.u8(OP_I32_GE_S);
      code.u8(OP_IF); code.u8(BLOCK_VOID);
        // Actualizar valor existente
        code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 12);
        code.localGet(idxLoc); code.i32Const(vSz > 0 ? vSz : 4); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
        code.localGet(valLoc);
        this.layouts.emitStore(code, vTid, 0);
      code.u8(OP_ELSE);
        code.localGet(mLoc); code.i32Const(kSz); code.i32Const(vSz > 0 ? vSz : 4); code.call(this.rt.fnMapEnsureCap);
        code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(cntLoc);
        code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 8);
        code.localGet(cntLoc); code.i32Const(kSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
        code.localGet(keyLoc); this.layouts.emitStore(code, kTid, 0);
        code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 12);
        code.localGet(cntLoc); code.i32Const(vSz > 0 ? vSz : 4); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
        code.localGet(valLoc); this.layouts.emitStore(code, vTid, 0);
        code.localGet(mLoc); code.localGet(cntLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.mem(OP_I32_STORE, 2, 0);
      code.u8(OP_END);
      if (resLoc >= 0) { code.localGet(mLoc); code.localSet(resLoc); }
      return;
    }
    if (name == "Set.add") {
      const mLoc: number = st.allocLocal(VAL_I32);
      const keyLoc: number = st.allocLocal(kL.wasmType);
      const idxLoc: number = st.allocLocal(VAL_I32);
      const cntLoc: number = st.allocLocal(VAL_I32);
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(mLoc);
      this.emitRuntimeArg(st, code, ins, 1);
      this.emitConvert(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]), kTid);
      code.localSet(keyLoc);
      this.emitFindKeyIndex(st, code, mLoc, kTid, keyLoc, idxLoc);
      code.localGet(idxLoc); code.i32Const(0); code.u8(OP_I32_LT_S);
      code.u8(OP_IF); code.u8(BLOCK_VOID);
        code.localGet(mLoc); code.i32Const(kSz); code.i32Const(0); code.call(this.rt.fnMapEnsureCap);
        code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 0); code.localSet(cntLoc);
        code.localGet(mLoc); code.mem(OP_I32_LOAD, 2, 8);
        code.localGet(cntLoc); code.i32Const(kSz); code.u8(OP_I32_MUL); code.u8(OP_I32_ADD);
        code.localGet(keyLoc); this.layouts.emitStore(code, kTid, 0);
        code.localGet(mLoc); code.localGet(cntLoc); code.i32Const(1); code.u8(OP_I32_ADD); code.mem(OP_I32_STORE, 2, 0);
      code.u8(OP_END);
      if (resLoc >= 0) { code.localGet(mLoc); code.localSet(resLoc); }
      return;
    }
    if (name == "Map.delete" || name == "Set.delete") {
      const mLoc: number = st.allocLocal(VAL_I32);
      const keyLoc: number = st.allocLocal(kL.wasmType);
      const idxLoc: number = st.allocLocal(VAL_I32);
      this.emitRuntimeArg(st, code, ins, 0); code.localSet(mLoc);
      this.emitRuntimeArg(st, code, ins, 1);
      this.emitConvert(code, this.layouts.unwrapMemory(st.fn.values[ins.operands[1]]), kTid);
      code.localSet(keyLoc);
      this.emitFindKeyIndex(st, code, mLoc, kTid, keyLoc, idxLoc);
      code.localGet(idxLoc); code.i32Const(0); code.u8(OP_I32_GE_S);
      code.u8(OP_IF); code.u8(BLOCK_VOID);
        code.localGet(mLoc); code.localGet(idxLoc); code.i32Const(kSz); code.i32Const(isMap ? (vSz > 0 ? vSz : 4) : 0);
        code.call(this.rt.fnMapDeleteAt);
      code.u8(OP_END);
      if (resLoc >= 0) {
        code.localGet(idxLoc); code.i32Const(0); code.u8(OP_I32_GE_S);
        code.localSet(resLoc);
      }
      return;
    }
    this.fail("Método de Map/Set no soportado aún en --target wasm: " + name, ins.source);
  }

  // Genera el wrapper ES module (.mjs) autocontenido para Node.js y navegadores.
  buildJsGlue(): string {
    let lines: string[] = [];
    lines.push("// Wrapper ES module generado por etsc --target wasm (funciona en Node.js y navegador).");
    lines.push("const decoder = new TextDecoder('utf-8');");
    lines.push("const encoder = new TextEncoder();");
    lines.push("");
    lines.push("export async function loadWasm(source) {");
    lines.push("  let mem = null;");
    lines.push("  let rawExports = null;");
    lines.push("  const readStr = (ptr) => {");
    lines.push("    if (!ptr) return '';");
    lines.push("    const view = new DataView(mem.buffer);");
    lines.push("    const len = view.getInt32(ptr, true);");
    lines.push("    return decoder.decode(new Uint8Array(mem.buffer, ptr + 4, len));");
    lines.push("  };");
    lines.push("  const writeStr = (text) => {");
    lines.push("    const bytes = encoder.encode(String(text));");
    lines.push("    const ptr = rawExports.ets_alloc(4 + bytes.length + 1);");
    lines.push("    new DataView(mem.buffer).setInt32(ptr, bytes.length, true);");
    lines.push("    new Uint8Array(mem.buffer, ptr + 4, bytes.length).set(bytes);");
    lines.push("    return ptr;");
    lines.push("  };");
    lines.push("  const writeF64Arr = (nums) => {");
    lines.push("    const cap = Math.max(4, nums.length);");
    lines.push("    const dataPtr = rawExports.ets_alloc(cap * 8);");
    lines.push("    const hdrPtr = rawExports.ets_alloc(12);");
    lines.push("    const view = new DataView(mem.buffer);");
    lines.push("    view.setInt32(hdrPtr, nums.length, true);");
    lines.push("    view.setInt32(hdrPtr + 4, cap, true);");
    lines.push("    view.setInt32(hdrPtr + 8, dataPtr, true);");
    lines.push("    for (let i = 0; i < nums.length; i++) view.setFloat64(dataPtr + i * 8, nums[i], true);");
    lines.push("    return hdrPtr;");
    lines.push("  };");
    lines.push("  const writeI32Arr = (ptrs) => {");
    lines.push("    const cap = Math.max(4, ptrs.length);");
    lines.push("    const dataPtr = rawExports.ets_alloc(cap * 4);");
    lines.push("    const hdrPtr = rawExports.ets_alloc(12);");
    lines.push("    const view = new DataView(mem.buffer);");
    lines.push("    view.setInt32(hdrPtr, ptrs.length, true);");
    lines.push("    view.setInt32(hdrPtr + 4, cap, true);");
    lines.push("    view.setInt32(hdrPtr + 8, dataPtr, true);");
    lines.push("    for (let i = 0; i < ptrs.length; i++) view.setInt32(dataPtr + i * 4, ptrs[i], true);");
    lines.push("    return hdrPtr;");
    lines.push("  };");
    lines.push("  const writeStrArr = (items) => writeI32Arr(items.map((s) => writeStr(s)));");
    lines.push("  const writeStr2DArr = (rows) => writeI32Arr(rows.map((r) => writeStrArr(r)));");
    lines.push("  const jsonPool = [undefined];");
    lines.push("  let jsonErr = '';");
    lines.push("  const jsonPush = (v) => { jsonPool.push(v); return jsonPool.length - 1; };");
    lines.push("  const imports = {");
    lines.push("    env: {");
    lines.push("      print_str(ptr, len) {");
    lines.push("        const s = decoder.decode(new Uint8Array(mem.buffer, ptr, len));");
    lines.push("        if (typeof process !== 'undefined' && process.stdout) process.stdout.write(s + '\\n');");
    lines.push("        else console.log(s);");
    lines.push("      },");
    lines.push("      eprint_str(ptr, len) {");
    lines.push("        const s = decoder.decode(new Uint8Array(mem.buffer, ptr, len));");
    lines.push("        if (typeof process !== 'undefined' && process.stderr) process.stderr.write(s + '\\n');");
    lines.push("        else console.error(s);");
    lines.push("      },");
    lines.push("      write_str(ptr, len) {");
    lines.push("        const s = decoder.decode(new Uint8Array(mem.buffer, ptr, len));");
    lines.push("        if (typeof process !== 'undefined' && process.stdout) process.stdout.write(s);");
    lines.push("        else console.log(s);");
    lines.push("      },");
    lines.push("      ewrite_str(ptr, len) {");
    lines.push("        const s = decoder.decode(new Uint8Array(mem.buffer, ptr, len));");
    lines.push("        if (typeof process !== 'undefined' && process.stderr) process.stderr.write(s);");
    lines.push("        else console.error(s);");
    lines.push("      },");
    lines.push("      f64_to_str(val, outPtr) {");
    lines.push("        const bytes = encoder.encode(String(val));");
    lines.push("        new Uint8Array(mem.buffer, outPtr, bytes.length).set(bytes);");
    lines.push("        return bytes.length;");
    lines.push("      },");
    lines.push("      str_to_f64(ptr, len) {");
    lines.push("        return Number(decoder.decode(new Uint8Array(mem.buffer, ptr, len)));");
    lines.push("      },");
    lines.push("      math_pow: Math.pow, math_random: Math.random,");
    lines.push("      math_sin: Math.sin, math_cos: Math.cos, math_tan: Math.tan,");
    lines.push("      math_asin: Math.asin, math_acos: Math.acos, math_atan: Math.atan, math_atan2: Math.atan2,");
    lines.push("      math_log: Math.log, math_log2: Math.log2, math_log10: Math.log10,");
    lines.push("      math_exp: Math.exp, math_cbrt: Math.cbrt, date_now: Date.now,");
    lines.push("      json_parse(ptr) {");
    lines.push("        try { return jsonPush(JSON.parse(readStr(ptr))); }");
    lines.push("        catch (e) { jsonErr = e && e.message ? String(e.message) : 'Invalid JSON'; return 0; }");
    lines.push("      },");
    lines.push("      json_last_err() { return writeStr(jsonErr); },");
    lines.push("      json_kind(h) {");
    lines.push("        if (h <= 0 || h >= jsonPool.length) return 0;");
    lines.push("        const v = jsonPool[h];");
    lines.push("        if (v === null || v === undefined) return 0;");
    lines.push("        if (typeof v === 'boolean') return 1;");
    lines.push("        if (typeof v === 'number') return 2;");
    lines.push("        if (typeof v === 'string') return 3;");
    lines.push("        if (Array.isArray(v)) return 4;");
    lines.push("        return 5;");
    lines.push("      },");
    lines.push("      json_obj_get(h, kPtr) {");
    lines.push("        const v = (h > 0 && h < jsonPool.length) ? jsonPool[h] : null;");
    lines.push("        if (!v || typeof v !== 'object' || Array.isArray(v)) return 0;");
    lines.push("        const k = readStr(kPtr);");
    lines.push("        return Object.prototype.hasOwnProperty.call(v, k) ? jsonPush(v[k]) : 0;");
    lines.push("      },");
    lines.push("      json_obj_keys(h) {");
    lines.push("        const v = (h > 0 && h < jsonPool.length) ? jsonPool[h] : null;");
    lines.push("        return writeStrArr((v && typeof v === 'object' && !Array.isArray(v)) ? Object.keys(v) : []);");
    lines.push("      },");
    lines.push("      json_arr_get(h, idx) {");
    lines.push("        const v = (h > 0 && h < jsonPool.length) ? jsonPool[h] : null;");
    lines.push("        return (Array.isArray(v) && idx >= 0 && idx < v.length) ? jsonPush(v[idx]) : 0;");
    lines.push("      },");
    lines.push("      json_arr_len(h) {");
    lines.push("        const v = (h > 0 && h < jsonPool.length) ? jsonPool[h] : null;");
    lines.push("        return Array.isArray(v) ? v.length : 0;");
    lines.push("      },");
    lines.push("      json_as_str(h) {");
    lines.push("        const v = (h > 0 && h < jsonPool.length) ? jsonPool[h] : null;");
    lines.push("        return writeStr(typeof v === 'string' ? v : '');");
    lines.push("      },");
    lines.push("      json_as_num(h) {");
    lines.push("        const v = (h > 0 && h < jsonPool.length) ? jsonPool[h] : null;");
    lines.push("        return typeof v === 'number' ? v : 0;");
    lines.push("      },");
    lines.push("      json_as_bool(h) {");
    lines.push("        const v = (h > 0 && h < jsonPool.length) ? jsonPool[h] : null;");
    lines.push("        return (typeof v === 'boolean' && v) ? 1 : 0;");
    lines.push("      },");
    lines.push("      json_stringify(h) {");
    lines.push("        const v = (h > 0 && h < jsonPool.length) ? jsonPool[h] : null;");
    lines.push("        return writeStr(JSON.stringify(v === undefined ? null : v));");
    lines.push("      },");
    lines.push("      json_pretty(strPtr, spaces, indentPtr) {");
    lines.push("        const raw = readStr(strPtr), ind = readStr(indentPtr);");
    lines.push("        try { return writeStr(JSON.stringify(JSON.parse(raw), null, ind !== '' ? ind : Math.min(10, Math.floor(spaces)))); }");
    lines.push("        catch { return strPtr; }");
    lines.push("      },");
    lines.push("      regexp_check(srcPtr, flgPtr) { new RegExp(readStr(srcPtr), readStr(flgPtr)); },");
    lines.push("      regexp_exec(srcPtr, flgPtr, txtPtr, fromByte) {");
    lines.push("        const src = readStr(srcPtr), flg = readStr(flgPtr), txt = readStr(txtPtr);");
    lines.push("        const txtBytes = encoder.encode(txt);");
    lines.push("        if (fromByte < 0 || fromByte > txtBytes.length) return writeF64Arr([]);");
    lines.push("        const fromChar = decoder.decode(txtBytes.subarray(0, fromByte)).length;");
    lines.push("        const re = new RegExp(src, flg.includes('d') ? flg : flg + 'd');");
    lines.push("        if (re.global || re.sticky) re.lastIndex = fromChar;");
    lines.push("        const m = re.exec(txt);");
    lines.push("        if (!m || !m.indices) return writeF64Arr([]);");
    lines.push("        const out = [];");
    lines.push("        for (const span of m.indices) {");
    lines.push("          if (!span) { out.push(-1, -1); }");
    lines.push("          else { out.push(encoder.encode(txt.slice(0, span[0])).length, encoder.encode(txt.slice(0, span[1])).length); }");
    lines.push("        }");
    lines.push("        return writeF64Arr(out);");
    lines.push("      },");
    lines.push("      regexp_replace(txtPtr, srcPtr, flgPtr, repPtr, isAll) {");
    lines.push("        const txt = readStr(txtPtr), src = readStr(srcPtr), flg = readStr(flgPtr), rep = readStr(repPtr);");
    lines.push("        if (isAll && !flg.includes('g')) throw new TypeError('replaceAll must be called with a global RegExp');");
    lines.push("        return writeStr(txt.replace(new RegExp(src, flg), rep));");
    lines.push("      },");
    lines.push("      regexp_split(txtPtr, srcPtr, flgPtr) {");
    lines.push("        return writeStrArr(readStr(txtPtr).split(new RegExp(readStr(srcPtr), readStr(flgPtr))));");
    lines.push("      },");
    lines.push("      regexp_match(txtPtr, srcPtr, flgPtr) {");
    lines.push("        const m = readStr(txtPtr).match(new RegExp(readStr(srcPtr), readStr(flgPtr)));");
    lines.push("        return m ? writeStrArr(Array.from(m, (x) => x ?? '')) : 0;");
    lines.push("      },");
    lines.push("      regexp_match_all(txtPtr, srcPtr, flgPtr) {");
    lines.push("        const flg = readStr(flgPtr);");
    lines.push("        if (!flg.includes('g')) throw new TypeError('matchAll must be called with a global RegExp');");
    lines.push("        const rows = [];");
    lines.push("        for (const m of readStr(txtPtr).matchAll(new RegExp(readStr(srcPtr), flg))) rows.push(Array.from(m, (x) => x ?? ''));");
    lines.push("        return writeStr2DArr(rows);");
    lines.push("      },");
    lines.push("      regexp_search(txtPtr, srcPtr, flgPtr) {");
    lines.push("        const txt = readStr(txtPtr);");
    lines.push("        const idx = txt.search(new RegExp(readStr(srcPtr), readStr(flgPtr)));");
    lines.push("        return idx < 0 ? -1 : encoder.encode(txt.slice(0, idx)).length;");
    lines.push("      },");
    lines.push("      promise_new() {");
    lines.push("        let res;");
    lines.push("        const p = new Promise((r) => { res = r; });");
    lines.push("        return promPush(p, res);");
    lines.push("      },");
    lines.push("      promise_resolve(id, boxPtr) {");
    lines.push("        const s = promPool[id];");
    lines.push("        if (s && s.resolve) { const r = s.resolve; s.resolve = null; r({ ok: true, box: boxPtr }); }");
    lines.push("      },");
    lines.push("      promise_reject(id, errPtr) {");
    lines.push("        const s = promPool[id];");
    lines.push("        if (s && s.resolve) { const r = s.resolve; s.resolve = null; r({ ok: false, err: errPtr }); }");
    lines.push("      },");
    lines.push("      promise_resolved(boxPtr) { return promPush(Promise.resolve({ ok: true, box: boxPtr }), null); },");
    lines.push("      promise_rejected(errPtr) { return promPush(Promise.resolve({ ok: false, err: errPtr }), null); },");
    lines.push("      promise_sleep(ms) {");
    lines.push("        return promPush(new Promise((r) => setTimeout(() => r({ ok: true, box: 0 }), Math.max(0, ms))), null);");
    lines.push("      },");
    lines.push("      promise_set_main(id) { mainPromId = id; },");
    lines.push("      promise_await(childId, framePtr, stepSlot) {");
    lines.push("        const s = promPool[childId];");
    lines.push("        const p = s ? s.promise : Promise.resolve({ ok: true, box: 0 });");
    lines.push("        p.then((out) => {");
    lines.push("          const v = new DataView(mem.buffer);");
    lines.push("          v.setInt32(framePtr + 12, out.ok ? 1 : 0, true);");
    lines.push("          v.setInt32(framePtr + 16, out.ok ? (out.box || 0) : 0, true);");
    lines.push("          v.setInt32(framePtr + 20, out.ok ? 0 : (out.err || 0), true);");
    lines.push("          rawExports.__ets_async_step(stepSlot, framePtr);");
    lines.push("        });");
    lines.push("      },");
    lines.push("      promise_all(arrPtr, elemSz) {");
    lines.push("        const ids = readPromIds(arrPtr);");
    lines.push("        const ps = ids.map((id) => promPool[id] ? promPool[id].promise : Promise.resolve({ ok: true, box: 0 }));");
    lines.push("        return promPush(Promise.all(ps).then((outs) => {");
    lines.push("          for (const o of outs) if (!o.ok) return { ok: false, err: o.err || 0 };");
    lines.push("          const cap = Math.max(4, outs.length);");
    lines.push("          const dataPtr = rawExports.ets_alloc(cap * elemSz);");
    lines.push("          const hdrPtr = rawExports.ets_alloc(12);");
    lines.push("          const outBox = rawExports.ets_alloc(8);");
    lines.push("          const view = new DataView(mem.buffer);");
    lines.push("          const u8 = new Uint8Array(mem.buffer);");
    lines.push("          view.setInt32(hdrPtr, outs.length, true);");
    lines.push("          view.setInt32(hdrPtr + 4, cap, true);");
    lines.push("          view.setInt32(hdrPtr + 8, dataPtr, true);");
    lines.push("          for (let i = 0; i < outs.length; i++) {");
    lines.push("            if (outs[i].box) u8.copyWithin(dataPtr + i * elemSz, outs[i].box, outs[i].box + elemSz);");
    lines.push("          }");
    lines.push("          view.setInt32(outBox, hdrPtr, true);");
    lines.push("          return { ok: true, box: outBox };");
    lines.push("        }), null);");
    lines.push("      },");
    lines.push("      promise_race(arrPtr) {");
    lines.push("        const ids = readPromIds(arrPtr);");
    lines.push("        const ps = ids.map((id) => promPool[id] ? promPool[id].promise : Promise.resolve({ ok: true, box: 0 }));");
    lines.push("        return promPush(Promise.race(ps), null);");
    lines.push("      },");
    lines.push("      promise_any(arrPtr) {");
    lines.push("        const ids = readPromIds(arrPtr);");
    lines.push("        const ps = ids.map((id) => (promPool[id] ? promPool[id].promise : Promise.resolve({ ok: true, box: 0 })).then((o) => { if (o.ok) return o; throw o.err || 0; }));");
    lines.push("        return promPush(Promise.any(ps).catch((agg) => ({ ok: false, err: (agg && agg.errors && agg.errors[0]) || 0 })), null);");
    lines.push("      },");
    lines.push("      promise_all_settled(arrPtr, elemSz) {");
    lines.push("        const ids = readPromIds(arrPtr);");
    lines.push("        const ps = ids.map((id) => promPool[id] ? promPool[id].promise : Promise.resolve({ ok: true, box: 0 }));");
    lines.push("        return promPush(Promise.all(ps).then((outs) => {");
    lines.push("          const resPtrs = outs.map(() => rawExports.ets_alloc(16));");
    lines.push("          const cap = Math.max(4, outs.length);");
    lines.push("          const dataPtr = rawExports.ets_alloc(cap * 4);");
    lines.push("          const hdrPtr = rawExports.ets_alloc(12);");
    lines.push("          const outBox = rawExports.ets_alloc(8);");
    lines.push("          const view = new DataView(mem.buffer);");
    lines.push("          const u8 = new Uint8Array(mem.buffer);");
    lines.push("          for (let i = 0; i < outs.length; i++) {");
    lines.push("            const rp = resPtrs[i];");
    lines.push("            if (outs[i].ok) {");
    lines.push("              view.setInt32(rp, 1, true);");
    lines.push("              if (outs[i].box) u8.copyWithin(rp + 8, outs[i].box, outs[i].box + elemSz);");
    lines.push("            } else {");
    lines.push("              view.setInt32(rp, 0, true);");
    lines.push("              view.setInt32(rp + 8, outs[i].err || 0, true);");
    lines.push("            }");
    lines.push("            view.setInt32(dataPtr + i * 4, rp, true);");
    lines.push("          }");
    lines.push("          view.setInt32(hdrPtr, outs.length, true);");
    lines.push("          view.setInt32(hdrPtr + 4, cap, true);");
    lines.push("          view.setInt32(hdrPtr + 8, dataPtr, true);");
    lines.push("          view.setInt32(outBox, hdrPtr, true);");
    lines.push("          return { ok: true, box: outBox };");
    lines.push("        }), null);");
    lines.push("      },");
    lines.push("      promise_then(promId, cbPtr, adaptSlot, isCatch, returnsProm) {");
    lines.push("        const s = promPool[promId];");
    lines.push("        const p = s ? s.promise : Promise.resolve({ ok: true, box: 0 });");
    lines.push("        return promPush(p.then((out) => {");
    lines.push("          if (isCatch ? out.ok : !out.ok) return out;");
    lines.push("          const raw = rawExports.__ets_call_adapt(adaptSlot, cbPtr, isCatch ? (out.err || 0) : (out.box || 0));");
    lines.push("          const exc = rawExports.__ets_exc_take ? rawExports.__ets_exc_take() : 0;");
    lines.push("          if (exc) return { ok: false, err: exc };");
    lines.push("          if (returnsProm) return (promPool[raw] ? promPool[raw].promise : Promise.resolve({ ok: true, box: 0 }));");
    lines.push("          return { ok: true, box: raw };");
    lines.push("        }), null);");
    lines.push("      },");
    lines.push("    },");
    lines.push("  };");
    lines.push("  const promPool = [null];");
    lines.push("  const promFree = [];");
    lines.push("  let mainPromId = 0;");
    lines.push("  const promPush = (p, resolve) => {");
    lines.push("    const entry = { promise: p, resolve };");
    lines.push("    if (promFree.length > 0) { const id = promFree.pop(); promPool[id] = entry; return id; }");
    lines.push("    promPool.push(entry); return promPool.length - 1;");
    lines.push("  };");
    lines.push("  const promRelease = (id) => { if (id > 0 && id < promPool.length && promPool[id] !== null) { promPool[id] = null; promFree.push(id); } };");
    lines.push("  const readPromIds = (arrPtr) => {");
    lines.push("    const v = new DataView(mem.buffer);");
    lines.push("    const len = v.getInt32(arrPtr, true);");
    lines.push("    const data = v.getInt32(arrPtr + 8, true);");
    lines.push("    const ids = [];");
    lines.push("    for (let i = 0; i < len; i++) ids.push(v.getInt32(data + i * 4, true));");
    lines.push("    return ids;");
    lines.push("  };");
    lines.push("  const unwrapProm = async (id, kind) => {");
    lines.push("    const s = promPool[id];");
    lines.push("    if (!s) return undefined;");
    lines.push("    let out;");
    lines.push("    try { out = await s.promise; } finally { promRelease(id); }");
    lines.push("    if (!out.ok) throw new Error('Uncaught Promise Rejection');");
    lines.push("    if (kind === 'void' || !out.box) return undefined;");
    lines.push("    const v = new DataView(mem.buffer);");
    lines.push("    if (kind === 'number') return v.getFloat64(out.box, true);");
    lines.push("    if (kind === 'boolean') return v.getInt32(out.box, true) !== 0;");
    lines.push("    if (kind === 'i64') return v.getBigInt64(out.box, true);");
    lines.push("    if (kind === 'i32') return v.getInt32(out.box, true);");
    lines.push("    if (kind === 'string') return readStr(v.getInt32(out.box, true));");
    lines.push("    return v.getInt32(out.box, true);");
    lines.push("  };");
    lines.push("  let bytes;");
    lines.push("  if (source instanceof Uint8Array || source instanceof ArrayBuffer) {");
    lines.push("    bytes = source;");
    lines.push("  } else if (typeof process !== 'undefined' && process.versions && process.versions.node) {");
    lines.push("    const { readFileSync } = await import('node:fs');");
    lines.push("    const url = source ? new URL(source, import.meta.url) : new URL(import.meta.url.replace(/\\.mjs$/, '.wasm'));");
    lines.push("    bytes = readFileSync(url);");
    lines.push("  } else {");
    lines.push("    const url = source ?? import.meta.url.replace(/\\.mjs$/, '.wasm');");
    lines.push("    bytes = await (await fetch(url)).arrayBuffer();");
    lines.push("  }");
    lines.push("  const { instance } = await WebAssembly.instantiate(bytes, imports);");
    lines.push("  rawExports = instance.exports;");
    lines.push("  mem = rawExports.memory;");
    lines.push("  const checkExc = () => { if (!rawExports.__ets_exc_take) return; const e = rawExports.__ets_exc_take(); if (e) { const v = new DataView(mem.buffer); const msgPtr = v.getInt32(e, true) || e; throw new Error(readStr(msgPtr)); } };");
    lines.push("  const api = { memory: mem, raw: rawExports, main: () => { mainPromId = 0; rawExports.ets_main(); checkExc(); if (mainPromId > 0) return unwrapProm(mainPromId, 'void'); } };");
    for (let k: number = 0; k < this.exportedFuncs.length; k = k + 1) {
      const ex: WasmExportedFunc = this.exportedFuncs[k];
      let argNames: string[] = [];
      let callArgs: string[] = [];
      for (let p: number = 0; p < ex.paramTypes.length; p = p + 1) {
        const an: string = "a" + String(p);
        argNames.push(an);
        if (ex.paramTypes[p] == "string") callArgs.push("writeStr(" + an + ")");
        else if (ex.paramTypes[p] == "boolean") callArgs.push("(" + an + " ? 1 : 0)");
        else if (ex.paramTypes[p] == "i64") callArgs.push("BigInt(" + an + ")");
        else callArgs.push(an);
      }
      const invoke: string = "rawExports[\"" + ex.wasmName + "\"](" + callArgs.join(", ") + ")";
      let retExpr: string = "r";
      if (ex.returnType.startsWith("promise:")) {
        const innerKind: string = ex.returnType.slice(8, ex.returnType.length);
        retExpr = "unwrapProm(r, \"" + innerKind + "\")";
      } else if (ex.returnType == "string") retExpr = "readStr(r)";
      else if (ex.returnType == "boolean") retExpr = "(r !== 0)";
      lines.push("  api[\"" + ex.name + "\"] = (" + argNames.join(", ") + ") => { const r = " + invoke + "; checkExc(); return " + retExpr + "; };");
    }
    lines.push("  return api;");
    lines.push("}");
    lines.push("");
    lines.push("// Si se ejecuta directamente con Node (`node programa.mjs`), lanza ets_main().");
    lines.push("if (typeof process !== 'undefined' && process.argv && process.argv[1]) {");
    lines.push("  const { fileURLToPath } = await import('node:url');");
    lines.push("  const { resolve } = await import('node:path');");
    lines.push("  if (fileURLToPath(import.meta.url) === resolve(process.argv[1])) {");
    lines.push("    const mod = await loadWasm();");
    lines.push("    await mod.main();");
    lines.push("  }");
    lines.push("}");
    lines.push("");
    return lines.join("\n");
  }
}

export function generateWasmFromIr(project: IrProject): IrWasmResult {
  let gen: WasmGenerator = new WasmGenerator(project);
  return gen.generate();
}
