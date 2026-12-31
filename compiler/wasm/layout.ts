// Representación de tipos y layouts de memoria lineal para el backend WebAssembly.
import { IrProject, IrType } from "../ir/model";
import {
  ByteBuf,
  VAL_I32, VAL_I64, VAL_F32, VAL_F64,
  OP_I32_LOAD, OP_I64_LOAD, OP_F32_LOAD, OP_F64_LOAD,
  OP_I32_LOAD8_S, OP_I32_LOAD8_U, OP_I32_LOAD16_S, OP_I32_LOAD16_U,
  OP_I32_STORE, OP_I64_STORE, OP_F32_STORE, OP_F64_STORE,
  OP_I32_STORE8, OP_I32_STORE16,
} from "./binary";

export class WasmTypeLayout {
  typeId: number;
  // Tipo en registro Wasm: VAL_I32, VAL_I64, VAL_F32, VAL_F64, o 0 si void/never.
  wasmType: number;
  // Tamaño y alineación del valor en un slot (campo, elemento de array o shadow stack).
  slotSize: number;
  slotAlign: number;
  // Para tipos referenciados en heap (record, tuple, Optional, Result, sum), tamaño del cuerpo.
  bodySize: number;
  // Offsets de campos (para record y tuple).
  fieldOffsets: number[];
  // Categoría semántica rápida.
  isVoid: boolean;
  isSigned: boolean;
  isInt: boolean;
  isFloat: boolean;
  isBool: boolean;
  isString: boolean;
  isHeapBlock: boolean; // true para record, tuple, Optional, Result, sum
  isArray: boolean;
  isPointerLike: boolean; // ptr, constPtr, ref, constRef, rc, constRc, weak
  bits: number;

  constructor(typeId: number) {
    this.typeId = typeId;
    this.wasmType = VAL_I32;
    this.slotSize = 4;
    this.slotAlign = 4;
    this.bodySize = 0;
    this.fieldOffsets = [];
    this.isVoid = false;
    this.isSigned = false;
    this.isInt = false;
    this.isFloat = false;
    this.isBool = false;
    this.isString = false;
    this.isHeapBlock = false;
    this.isArray = false;
    this.isPointerLike = false;
    this.bits = 0;
  }
}

export function alignUp(value: number, align: number): number {
  if (align <= 1) return value;
  const rem: number = value % align;
  return rem == 0 ? value : value + (align - rem);
}

export class LayoutTable {
  project: IrProject;
  layouts: WasmTypeLayout[];

  constructor(project: IrProject) {
    this.project = project;
    this.layouts = [];
    for (let id: number = 0; id < project.types.length; id = id + 1) {
      this.layouts.push(this.classifySlot(id));
    }
    for (let id: number = 0; id < project.types.length; id = id + 1) {
      this.computeBody(id);
    }
  }

  shape(id: number): rc<IrType> {
    return this.project.typeDefinitions[id];
  }

  of(id: number): WasmTypeLayout {
    return this.layouts[id];
  }

  // Quita envoltorios readonly / ref / constRef / ptr / constPtr / rc / constRc para ver el tipo interior.
  unwrapMemory(id: number): number {
    let cur: number = id;
    let guard: number = 0;
    while (cur >= 0 && cur < this.project.typeDefinitions.length && guard < 16) {
      const k: string = this.project.typeDefinitions[cur].kind;
      if ((k == "ref" || k == "constRef" || k == "ptr" || k == "constPtr" || k == "rc" || k == "constRc" || k == "readonly") && this.project.typeDefinitions[cur].arguments.length > 0) {
        cur = this.project.typeDefinitions[cur].arguments[0];
        guard = guard + 1;
        continue;
      }
      break;
    }
    return cur;
  }

  unwrapReadonly(id: number): number {
    let cur: number = id;
    let guard: number = 0;
    while (cur >= 0 && cur < this.project.typeDefinitions.length && guard < 16) {
      const k: string = this.project.typeDefinitions[cur].kind;
      if (k == "readonly" && this.project.typeDefinitions[cur].arguments.length > 0) {
        cur = this.project.typeDefinitions[cur].arguments[0];
        guard = guard + 1;
        continue;
      }
      break;
    }
    return cur;
  }

  classifySlot(id: number, depth: number = 0): WasmTypeLayout {
    let layout: WasmTypeLayout = new WasmTypeLayout(id);
    if (depth > 32) {
      layout.wasmType = VAL_I32; layout.slotSize = 4; layout.slotAlign = 4;
      return layout;
    }
    const name: string = this.project.types[id];
    const def: rc<IrType> = this.project.typeDefinitions[id];
    const kind: string = def.kind;

    if (kind == "readonly" && def.arguments.length > 0) {
      return this.classifySlot(def.arguments[0], depth + 1);
    }
    if (kind == "literal" && def.discriminatorType >= 0 && def.discriminatorType < this.project.typeDefinitions.length) {
      return this.classifySlot(def.discriminatorType, depth + 1);
    }
    if (name == "void" || name == "never" || kind == "void" || kind == "never") {
      layout.wasmType = 0;
      layout.slotSize = 0;
      layout.slotAlign = 1;
      layout.isVoid = true;
      return layout;
    }
    if (name == "boolean" || kind == "boolean") {
      layout.wasmType = VAL_I32;
      layout.slotSize = 4;
      layout.slotAlign = 4;
      layout.isBool = true;
      layout.bits = 1;
      return layout;
    }
    if (name == "number" || name == "f64" || (def.numericKind == "float" && def.bits == 64)) {
      layout.wasmType = VAL_F64;
      layout.slotSize = 8;
      layout.slotAlign = 8;
      layout.isFloat = true;
      layout.isSigned = true;
      layout.bits = 64;
      return layout;
    }
    if (name == "f32" || (def.numericKind == "float" && def.bits == 32)) {
      layout.wasmType = VAL_F32;
      layout.slotSize = 4;
      layout.slotAlign = 4;
      layout.isFloat = true;
      layout.isSigned = true;
      layout.bits = 32;
      return layout;
    }
    if (name == "i64" || name == "u64" || (def.numericKind == "integer" && def.bits == 64)) {
      layout.wasmType = VAL_I64;
      layout.slotSize = 8;
      layout.slotAlign = 8;
      layout.isInt = true;
      layout.isSigned = name == "i64" || def.isSigned;
      layout.bits = 64;
      return layout;
    }
    if (name == "i8" || name == "u8" || name == "i16" || name == "u16" || name == "i32" || name == "u32" || def.numericKind == "integer") {
      layout.wasmType = VAL_I32;
      layout.isInt = true;
      layout.isSigned = name == "i8" || name == "i16" || name == "i32" || def.isSigned;
      layout.bits = def.bits > 0 ? def.bits : (name == "i8" || name == "u8" ? 8 : (name == "i16" || name == "u16" ? 16 : 32));
      layout.slotSize = layout.bits <= 8 ? 1 : layout.bits <= 16 ? 2 : 4;
      layout.slotAlign = layout.slotSize;
      return layout;
    }
    if (kind == "enum") {
      if (def.arguments.length > 0 && this.project.types[def.arguments[0]] == "string") {
        layout.wasmType = VAL_I32;
        layout.slotSize = 4;
        layout.slotAlign = 4;
        layout.isString = true;
        return layout;
      }
      layout.wasmType = VAL_F64;
      layout.slotSize = 8;
      layout.slotAlign = 8;
      layout.isFloat = true;
      layout.isSigned = true;
      layout.bits = 64;
      return layout;
    }
    if (name == "string" || kind == "string") {
      layout.wasmType = VAL_I32;
      layout.slotSize = 4;
      layout.slotAlign = 4;
      layout.isString = true;
      return layout;
    }
    if (kind == "ref" || kind == "constRef" || kind == "ptr" || kind == "constPtr" || kind == "rc" || kind == "constRc" || kind == "weak") {
      layout.wasmType = VAL_I32;
      layout.slotSize = 4;
      layout.slotAlign = 4;
      layout.isPointerLike = true;
      return layout;
    }
    if (kind == "array" || kind == "fixedArray") {
      layout.wasmType = VAL_I32;
      layout.slotSize = 4;
      layout.slotAlign = 4;
      layout.isArray = true;
      return layout;
    }
    if (kind == "record" || kind == "tuple" || kind == "pack" || kind == "Optional" || kind == "Result" || kind == "sum" || kind == "interface" || kind == "Map" || kind == "Set") {
      layout.wasmType = VAL_I32;
      layout.slotSize = 4;
      layout.slotAlign = 4;
      layout.isHeapBlock = true;
      return layout;
    }
    // Funciones, closures, iteradores, Console, etc.: se representan con un i32.
    layout.wasmType = VAL_I32;
    layout.slotSize = 4;
    layout.slotAlign = 4;
    return layout;
  }

  computeBody(id: number, depth: number = 0): void {
    if (depth > 32 || this.layouts[id].bodySize > 0) return;
    const def: rc<IrType> = this.project.typeDefinitions[id];
    const kind: string = def.kind;
    if (kind == "readonly" && def.arguments.length > 0) {
      const innerId: number = def.arguments[0];
      this.computeBody(innerId, depth + 1);
      const inner: WasmTypeLayout = this.layouts[innerId];
      this.layouts[id].bodySize = inner.bodySize;
      this.layouts[id].fieldOffsets = inner.fieldOffsets;
      return;
    }
    if (kind == "Map" || kind == "Set") {
      // [count: i32][cap: i32][keysDataPtr: i32][valsDataPtr: i32]
      this.layouts[id].bodySize = 16;
      return;
    }
    if (kind == "record" || kind == "variant" || kind == "intersection") {
      let off: number = 0;
      let offsets: number[] = [];
      for (let k: number = 0; k < def.fields.length; k = k + 1) {
        const fl: WasmTypeLayout = this.layouts[def.fields[k]];
        const al: number = fl.slotAlign > 0 ? fl.slotAlign : 1;
        off = alignUp(off, al);
        offsets.push(off);
        off = off + fl.slotSize;
      }
      this.layouts[id].fieldOffsets = offsets;
      this.layouts[id].bodySize = off > 0 ? alignUp(off, 8) : 8;
      return;
    }
    if (kind == "tuple" || kind == "pack") {
      let off: number = 0;
      let offsets: number[] = [];
      for (let k: number = 0; k < def.arguments.length; k = k + 1) {
        const fl: WasmTypeLayout = this.layouts[def.arguments[k]];
        const al: number = fl.slotAlign > 0 ? fl.slotAlign : 1;
        off = alignUp(off, al);
        offsets.push(off);
        off = off + fl.slotSize;
      }
      this.layouts[id].fieldOffsets = offsets;
      this.layouts[id].bodySize = off > 0 ? alignUp(off, 8) : 8;
      return;
    }
    if (kind == "Optional") {
      // [tag: i32 (0=none, 1=some, 2=null)][pad: 4][value en offset 8]
      const innerSize: number = def.arguments.length > 0 ? this.layouts[def.arguments[0]].slotSize : 8;
      this.layouts[id].bodySize = alignUp(8 + innerSize, 8);
      return;
    }
    if (kind == "Result") {
      // [ok: i32 (1=ok, 0=err)][pad: 4][payload en offset 8]
      let payload: number = 8;
      for (let k: number = 0; k < def.arguments.length; k = k + 1) {
        const sz: number = this.layouts[def.arguments[k]].slotSize;
        if (sz > payload) payload = sz;
      }
      this.layouts[id].bodySize = alignUp(8 + payload, 8);
      return;
    }
    if (kind == "sum" || kind == "union" || kind == "interface") {
      // [tag: i32][pad: 4][payload en offset 8]
      let payload: number = 8;
      for (let k: number = 0; k < def.variants.length; k = k + 1) {
        const sz: number = this.layouts[def.variants[k]].slotSize;
        if (sz > payload) payload = sz;
      }
      for (let k: number = 0; k < def.arguments.length; k = k + 1) {
        const sz: number = this.layouts[def.arguments[k]].slotSize;
        if (sz > payload) payload = sz;
      }
      this.layouts[id].bodySize = alignUp(8 + payload, 8);
    }
  }

  // Emite la instrucción Wasm load adecuada (asume dirección i32 en tope de pila).
  emitLoad(code: ref<ByteBuf>, typeId: number, offset: number): void {
    const l: WasmTypeLayout = this.layouts[typeId];
    if (l.isVoid) return;
    if (l.wasmType == VAL_F64) { code.mem(OP_F64_LOAD, 3, offset); return; }
    if (l.wasmType == VAL_F32) { code.mem(OP_F32_LOAD, 2, offset); return; }
    if (l.wasmType == VAL_I64) { code.mem(OP_I64_LOAD, 3, offset); return; }
    if (l.slotSize == 1) { code.mem(l.isSigned ? OP_I32_LOAD8_S : OP_I32_LOAD8_U, 0, offset); return; }
    if (l.slotSize == 2) { code.mem(l.isSigned ? OP_I32_LOAD16_S : OP_I32_LOAD16_U, 1, offset); return; }
    code.mem(OP_I32_LOAD, 2, offset);
  }

  // Emite la instrucción Wasm store adecuada (asume [addr: i32, val] en pila).
  emitStore(code: ref<ByteBuf>, typeId: number, offset: number): void {
    const l: WasmTypeLayout = this.layouts[typeId];
    if (l.isVoid) return;
    if (l.wasmType == VAL_F64) { code.mem(OP_F64_STORE, 3, offset); return; }
    if (l.wasmType == VAL_F32) { code.mem(OP_F32_STORE, 2, offset); return; }
    if (l.wasmType == VAL_I64) { code.mem(OP_I64_STORE, 3, offset); return; }
    if (l.slotSize == 1) { code.mem(OP_I32_STORE8, 0, offset); return; }
    if (l.slotSize == 2) { code.mem(OP_I32_STORE16, 1, offset); return; }
    code.mem(OP_I32_STORE, 2, offset);
  }

  // Emite un valor por defecto (0) del tipo Wasm indicado.
  emitZero(code: ref<ByteBuf>, wasmType: number): void {
    if (wasmType == VAL_I32) code.i32Const(0);
    else if (wasmType == VAL_I64) code.i64Const(0 as i64);
    else if (wasmType == VAL_F32) code.f32Const(0);
    else if (wasmType == VAL_F64) code.f64Const(0);
  }
}
