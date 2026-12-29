// Metaprogramación en tiempo de compilación (#449):
//
//   import {
//     nameof, typeName, funcInfo, paramNames,
//     currentFunction, currentParams,
//     callerName, callerLine, argText,
//     fieldNames, fieldsOf, methodsOf, enumValues,
//     hasField, isSameType, forEachField,
//     staticAssert, compileError, compileWarning,
//     embedText, buildEnv,
//     FuncInfo, ParamInfo, FieldInfo, MethodInfo
//   } from "estatic:meta";
//
// Cada llamada se resuelve al compilar en constantes o código desenrollado.
// No hay reflexión en ejecución ni metadatos en el binario si no se usan.

/** Descripción estática de un parámetro de función o método. */
export class ParamInfo {
  name: string;
  type: string;
  index: number;
  hasDefault: boolean;
  isRest: boolean;
  constructor(name: string, type: string, index: number, hasDefault: boolean, isRest: boolean) {
    this.name = name;
    this.type = type;
    this.index = index;
    this.hasDefault = hasDefault;
    this.isRest = isRest;
  }
}

/** Descripción estática de la firma de una función, método o constructor. */
export class FuncInfo {
  name: string;
  params: ParamInfo[];
  returnType: string;
  isAsync: boolean;
  module: string;
  line: number;
  constructor(name: string, params: ParamInfo[], returnType: string, isAsync: boolean, module: string, line: number) {
    this.name = name;
    this.params = params;
    this.returnType = returnType;
    this.isAsync = isAsync;
    this.module = module;
    this.line = line;
  }
}

/** Descripción estática de un campo visible de una clase o interfaz. */
export class FieldInfo {
  name: string;
  type: string;
  optional: boolean;
  isReadonly: boolean;
  visibility: string;
  hasDefault: boolean;
  constructor(name: string, type: string, optional: boolean, isReadonly: boolean, visibility: string, hasDefault: boolean) {
    this.name = name;
    this.type = type;
    this.optional = optional;
    this.isReadonly = isReadonly;
    this.visibility = visibility;
    this.hasDefault = hasDefault;
  }
}

/** Descripción estática de un método visible de una clase o interfaz. */
export class MethodInfo {
  name: string;
  returnType: string;
  paramCount: number;
  isAsync: boolean;
  isStatic: boolean;
  visibility: string;
  constructor(name: string, returnType: string, paramCount: number, isAsync: boolean, isStatic: boolean, visibility: string) {
    this.name = name;
    this.returnType = returnType;
    this.paramCount = paramCount;
    this.isAsync = isAsync;
    this.isStatic = isStatic;
    this.visibility = visibility;
  }
}

/** Nombre fuente de una variable, función, campo (último segmento) o tipo. No evalúa ni mueve el argumento. */
export function nameof<T>(): string;
export function nameof<T>(target: T): string;
export function nameof<T>(target?: T): string { return ""; }

/** Nombre legible del tipo de una expresión o de un parámetro de tipo (resuelto en cada instancia genérica). */
export function typeName<T>(): string;
export function typeName<T>(value: T): string;
export function typeName<T>(value?: T): string { return ""; }

/** Firma completa de una función, método (`Clase.prototype.metodo`) o constructor (`Clase.constructor`). */
export function funcInfo<T>(fn: T): FuncInfo {
  return new FuncInfo("", [], "", false, "", 0);
}

/** Nombres de los parámetros de una función, método o constructor. */
export function paramNames<T>(fn: T): string[] {
  return [];
}

/** Nombre de la función o método actual (o de la variable a la que se asigna una arrow). */
export function currentFunction(): string { return ""; }

/** Nombres de los parámetros de la función o método actual. */
export function currentParams(): string[] { return []; }

/** Nombre de la función que llama (solo válido como valor por defecto de un parámetro). */
export function callerName(): string { return ""; }

/** Número de línea en el punto de llamada (solo válido como valor por defecto de un parámetro). */
export function callerLine(): number { return 0; }

/** Texto fuente del argumento pasado a `param` en el punto de llamada (solo como valor por defecto). */
export function argText<T>(param: T): string { return ""; }

/** Nombres de los campos visibles de una clase o interfaz `T` en orden de declaración. */
export function fieldNames<T>(): string[] { return []; }

/** Metadatos de los campos visibles de una clase o interfaz `T` en orden de declaración. */
export function fieldsOf<T>(): FieldInfo[] { return []; }

/** Metadatos de los métodos visibles de una clase o interfaz `T` en orden de declaración. */
export function methodsOf<T>(): MethodInfo[] { return []; }

/** Nombres de los miembros de un `enum` o tags de una `union` discriminada en orden de declaración. */
export function enumValues<E>(): string[] { return []; }

/** Comprueba en tiempo de compilación si `T` tiene un campo visible con nombre `name`. */
export function hasField<T>(name: string): boolean { return false; }

/** Comprueba en tiempo de compilación si `A` y `B` representan el mismo tipo (resuelto en genéricos). */
export function isSameType<A, B>(): boolean { return false; }

/** Recorre los campos visibles de `obj` desenrollando el cuerpo de `visit` al compilar con el tipo real de cada campo. */
export function forEachField<T>(obj: T, visit: (name: string, value: T[keyof T]) => void): void {}

/** Comprueba una condición en tiempo de compilación; si es falsa, falla la compilación con `message`. */
export function staticAssert(condition: boolean, message: string = ""): void {}

/** Emite un error de compilación en el punto de llamada. */
export function compileError(message: string): void {}

/** Emite un aviso de compilación en el punto de llamada. */
export function compileWarning(message: string): void {}

/** Lee un archivo de texto relativo al módulo actual en tiempo de compilación y lo incrusta como literal string. */
export function embedText(path: string): string { return ""; }

/** Lee un archivo binario relativo al módulo actual en tiempo de compilación y lo incrusta como array de bytes (0..255). */
export function embedBytes(path: string): number[] { return []; }

/** Lee una variable de entorno en tiempo de compilación como literal string (o `fallback` si no está definida). */
export function buildEnv(name: string, fallback: string = ""): string { return ""; }
