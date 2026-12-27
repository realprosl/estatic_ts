// Lo que necesita el código de Node sobre process.env, process.argv y process.exitCode, sin libuv.
@include("runtime/lib/node/env.hpp")
@cpp_native("ets_node::hasEnv") function nativeHasEnv(name: string): boolean;
@cpp_native("ets_node::getEnv") function nativeGetEnv(name: string): string;
@cpp_native("ets_node::setEnv") function nativeSetEnv(name: string, value: string): void;
@cpp_native("ets_node::unsetEnv") function nativeUnsetEnv(name: string): void;
@cpp_native("ets_node::nodeArgv") function nativeArgv(): string[];
@cpp_native("ets_node::setExitCode") function nativeSetExitCode(code: number): void;

// process.env.X y process.env["X"]
export function env(name: string): string | undefined { return nativeHasEnv(name) ? nativeGetEnv(name) : undefined; }
export function setEnv(name: string, value: string): void { nativeSetEnv(name, value); }
export function unsetEnv(name: string): void { nativeUnsetEnv(name); }
// process.argv[n], cuando el código pregunta si está
export function argument(index: number): string | undefined { const all: string[] = nativeArgv(); return index >= 0 && index < all.length ? all[index] : undefined; }
// const [, , x] = process.argv, si el código da por hecho que está
export function neededArgument(index: number): string { const all: string[] = nativeArgv(); if (index >= all.length) printError("Falta el argumento " + numberToString(index - 1) + " del programa"); return all[index]; }
export function setExitCode(code: number): void { nativeSetExitCode(code); }
