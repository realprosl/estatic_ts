// Metaprogramación en tiempo de compilación (#449):
//
//   import {
//     nameof, typeName, funcInfo, paramNames,
//     currentFunction, currentParams,
//     callerName, callerLine, argText,
//     fieldNames, forEachField,
//     FuncInfo, ParamInfo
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

/** Recorre los campos visibles de `obj` desenrollando el cuerpo de `visit` al compilar con el tipo real de cada campo. */
export function forEachField<T>(obj: T, visit: (name: string, value: T[keyof T]) => void): void {}
