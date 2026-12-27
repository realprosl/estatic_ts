// node:assert con --node-imports y --exceptions. assert(x) es assert.ok(x). Los mensajes son los de
// Node con valores sencillos; con objetos se ven los dos, sin el diff por líneas.
@include("runtime/lib/node/assert.hpp")
import { NodeError, errno } from "./error";
import RegExp from "estatic:regexp";
@cpp_native("ets_node::assertTruthy") function nativeTruthy<T>(value: T): boolean;
@cpp_native("ets_node::assertObject") function nativeObject<T>(value: T): boolean;
@cpp_native("ets_node::assertSame") function nativeSame<A, B>(a: A, b: B): boolean;
@cpp_native("ets_node::assertDeep") function nativeDeep<A, B>(a: A, b: B, strict: boolean): boolean;
@cpp_native("ets_node::assertText") function nativeText<T>(value: T): string;

export class AssertionError extends Error { code: string = "ERR_ASSERTION"; constructor(message: string) { super(message); this.name = "AssertionError"; } }
// Lo que se espera de un error, por su forma: "re", patrón y flags de una RegExp; o "f" y nombre y valor de cada campo.
@cpp_native("ets_node::assertExpected") function nativeExpected<E>(expected: E): string[];

function check(passed: boolean, message: string | undefined, usual: string): void { if (!passed) throw new AssertionError(message ?? usual); }
export function fail(message: string = "Failed"): never { throw new AssertionError(message); }
export function ok<T>(value: T, message?: string): void { check(nativeTruthy<T>(value), message, "The expression evaluated to a falsy value"); }
function both<A, B>(title: string, a: A, b: B, sign: string): string {
  const left: string = nativeText<A>(a); const right: string = nativeText<B>(b); if (nativeObject<A>(a) || nativeObject<B>(b) || (left.length + right.length <= 12 && left != "-0" && right != "-0")) return title + "\n\n" + left + " " + sign + " " + right + "\n";
  return title + "\n+ actual - expected\n\n+ " + left + "\n- " + right + "\n";
}
export function strictEqual<A, B>(actual: A, expected: B, message?: string): void {
  if (nativeSame<A, B>(actual, expected)) return;
  check(false, undefined, both<A, B>(message !== undefined ? message ?? "" : nativeObject<A>(actual) && nativeDeep<A, B>(actual, expected, true) ? "Values have same structure but are not reference-equal (usa deepStrictEqual):" : "Expected values to be strictly equal:", actual, expected, "!=="));
}
export function notStrictEqual<A, B>(actual: A, expected: B, message?: string): void { check(!nativeSame<A, B>(actual, expected), message, "Expected \"actual\" to be strictly unequal to: " + nativeText<B>(expected)); }
export function deepStrictEqual<A, B>(actual: A, expected: B, message?: string): void { if (!nativeDeep<A, B>(actual, expected, true)) check(false, undefined, both<A, B>(message ?? "Expected values to be strictly deep-equal:", actual, expected, "!==")); }
export function notDeepStrictEqual<A, B>(actual: A, expected: B, message?: string): void { check(!nativeDeep<A, B>(actual, expected, true), message, "Expected \"actual\" not to be strictly deep-equal to: " + nativeText<B>(expected)); }
export function equal<A, B>(actual: A, expected: B, message?: string): void { check(nativeObject<A>(actual) ? nativeSame<A, B>(actual, expected) : nativeDeep<A, B>(actual, expected, false), message, nativeText<A>(actual) + " == " + nativeText<B>(expected)); }
export function notEqual<A, B>(actual: A, expected: B, message?: string): void { check(!(nativeObject<A>(actual) ? nativeSame<A, B>(actual, expected) : nativeDeep<A, B>(actual, expected, false)), message, nativeText<A>(actual) + " != " + nativeText<B>(expected)); }
export function deepEqual<A, B>(actual: A, expected: B, message?: string): void { check(nativeDeep<A, B>(actual, expected, false), message, both<A, B>("Expected values to be loosely deep-equal:", actual, expected, "!=")); }
export function notDeepEqual<A, B>(actual: A, expected: B, message?: string): void { check(!nativeDeep<A, B>(actual, expected, false), message, "Expected \"actual\" not to be loosely deep-equal to: " + nativeText<B>(expected)); }
export function match(text: string, pattern: RegExp, message?: string): void { check(pattern.test(text), message, "The input did not match the regular expression " + pattern.toString() + ". Input:\n\n" + nativeText<string>(text) + "\n"); }
export function doesNotMatch(text: string, pattern: RegExp, message?: string): void { check(!pattern.test(text), message, "The input was expected to not match the regular expression " + pattern.toString() + ". Input:\n\n" + nativeText<string>(text) + "\n"); }

function wanted<E>(error: Error, expected: E): void {
  const parts: string[] = nativeExpected<E>(expected); if (parts.length > 0 && parts[0] == "re") { matches(error, new RegExp(parts[1], parts[2])); return; }
  for (let at: number = 1; at + 1 < parts.length; at = at + 2) {
    const name: string = parts[at]; const found: string = name == "message" ? error.message : name == "name" ? error.name : name == "code" ? (error instanceof AssertionError ? error.code : errno(error).code ?? "undefined") : "un campo que no se puede comprobar";
    if (found != parts[at + 1]) throw new AssertionError("Se esperaba " + name + " " + nativeText<string>(parts[at + 1]) + " y fue " + nativeText<string>(found));
  }
}
function thrown<T>(run: () => T): Error | undefined { try { run(); } catch (error) { return error; } return undefined; }
async function rejected<T>(task: Promise<T>): Promise<Error | undefined> { try { await task; } catch (error) { return error; } return undefined; }
function matches(error: Error, pattern: RegExp): void { check(pattern.test(error.toString()), undefined, "The input did not match the regular expression " + pattern.toString() + ". Input:\n\n" + nativeText<string>(error.toString()) + "\n"); }

export function throws<T>(run: () => T): void { if (thrown<T>(run) === undefined) throw new AssertionError("Missing expected exception."); }
export function throws<T, E>(run: () => T, expected: E): void { const error: Error | undefined = thrown<T>(run); if (error === undefined) throw new AssertionError("Missing expected exception."); wanted<E>(error, expected); }
export function doesNotThrow<T>(run: () => T): void { const error: Error | undefined = thrown<T>(run); if (error !== undefined) throw new AssertionError("Got unwanted exception.\nActual message: \"" + error.message + "\""); }
export async function rejects<T>(task: Promise<T>): Promise<void> { const error: Error | undefined = await rejected<T>(move(task)); if (error === undefined) throw new AssertionError("Missing expected rejection."); }
export async function rejects<T, E>(task: Promise<T>, expected: E): Promise<void> { const error: Error | undefined = await rejected<T>(move(task)); if (error === undefined) throw new AssertionError("Missing expected rejection."); wanted<E>(error, expected); }
