// El JSON global con --node-imports y --exceptions: parse devuelve el valor y lanza un
// SyntaxError si el texto no es JSON o no encaja con el tipo pedido.
import { parse as parseText, stringify as stringifyValue } from "../json";
import { Error } from "../../prelude/error";

export class JSON {
  static stringify<T>(value: T, replacer?: string[], space?: number | string): string { return stringifyValue<T>(value, replacer, space); }
  static parse<T = JsonValue>(text: string): T { const parsed: Result<T, Error> = parseText<T>(text); if (!parsed.isOk()) throw parsed.error(); return parsed.value(); }
}
