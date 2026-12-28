// node:util con --node-imports: inspect, format, promisify, isDeepStrictEqual y parseArgs.
@include("runtime/lib/node/util.hpp")
import { NodeError } from "./error";

@cpp_native("ets_node::utilInspect") function nativeInspect<T>(value: T): string;
@cpp_native("ets_node::utilEqual") function nativeEqual<T>(a: T, b: T): boolean;
@cpp_native("ets_node::formatText") export function format<...A>(text: string, ...values: A): string;

export function inspect<T>(value: T): string { return nativeInspect<T>(value); }
export function isDeepStrictEqual<T>(a: T, b: T): boolean { return nativeEqual<T>(a, b); }

// promisify(f): f recibe al final un callback (error, valor), y pasa a devolver una promesa.
export function promisify<T>(run: (done: (error: Error | null, value: T) => void) => void): () => Promise<T> {
  return (): Promise<T> => new Promise<T>((resolve, reject) => { run((error: Error | null, value: T): void => { if (error !== null) reject(error); else resolve(value); }); });
}
export function promisify<A, T>(run: (a: A, done: (error: Error | null, value: T) => void) => void): (a: A) => Promise<T> {
  return (a: A): Promise<T> => new Promise<T>((resolve, reject) => { run(a, (error: Error | null, value: T): void => { if (error !== null) reject(error); else resolve(value); }); });
}
export function promisify<A, B, T>(run: (a: A, b: B, done: (error: Error | null, value: T) => void) => void): (a: A, b: B) => Promise<T> {
  return (a: A, b: B): Promise<T> => new Promise<T>((resolve, reject) => { run(a, b, (error: Error | null, value: T): void => { if (error !== null) reject(error); else resolve(value); }); });
}

export interface ParseArgsOptionConfig {
  type: "string" | "boolean";
  short?: string;
  default?: string | boolean;
}

export interface ParseArgsConfig {
  args?: string[];
  options: Record<string, ParseArgsOptionConfig>;
  strict?: boolean;
  allowPositionals?: boolean;
}

export interface ParseArgsBasicConfig {
  args?: string[];
  strict?: boolean;
  allowPositionals?: boolean;
}

export interface ParsedArgs {
  values: Record<string, string | boolean>;
  positionals: string[];
}

export function parseArgs(config?: ParseArgsBasicConfig): ParsedArgs {
  return parseArgs({
    args: config !== undefined ? config.args : undefined,
    options: new Map<string, ParseArgsOptionConfig>(),
    strict: config !== undefined ? config.strict : undefined,
    allowPositionals: config !== undefined ? config.allowPositionals : undefined,
  });
}

export function parseArgs(config: ParseArgsConfig): ParsedArgs {
  const input: string[] = config.args !== undefined ? config.args : [];
  const strict: boolean = config.strict !== false;
  const allowPositionals: boolean = config.allowPositionals === true || !strict;
  const values: Record<string, string | boolean> = new Map<string, string | boolean>();
  const positionals: string[] = [];

  const byShort: Map<string, string> = new Map<string, string>();
  const optMap: Record<string, ParseArgsOptionConfig> = config.options;
  for (const [name, spec] of Object.entries(optMap)) {
    if (spec.short !== undefined && spec.short != "") byShort.set(spec.short, name);
    if (spec.default !== undefined) values[name] = spec.default;
  }

  let afterDoubleDash: boolean = false;
  for (let i: number = 0; i < input.length; i = i + 1) {
    const arg: string = input[i];
    if (afterDoubleDash) {
      positionals.push(arg);
      continue;
    }
    if (arg == "--") {
      afterDoubleDash = true;
      continue;
    }
    if (arg.startsWith("--") && arg.length > 2) {
      const body: string = arg.slice(2);
      const eq: number = body.indexOf("=");
      const name: string = eq < 0 ? body : body.slice(0, eq);
      const spec: ParseArgsOptionConfig | undefined = optMap[name];
      if (spec === undefined) {
        if (strict) {
          const err: NodeError = new NodeError("Unknown option '--" + name + "'");
          err.code = "ERR_PARSE_ARGS_UNKNOWN_OPTION";
          throw err;
        }
        values[name] = eq < 0 ? true : body.slice(eq + 1);
        continue;
      }
      if (spec.type == "boolean") {
        values[name] = true;
      } else if (eq >= 0) {
        values[name] = body.slice(eq + 1);
      } else if (i + 1 < input.length) {
        i = i + 1;
        values[name] = input[i];
      } else {
        const err: NodeError = new NodeError("Option '--" + name + "' argument missing");
        err.code = "ERR_PARSE_ARGS_INVALID_OPTION_VALUE";
        throw err;
      }
      continue;
    }
    if (arg.startsWith("-") && arg.length > 1) {
      const shortKey: string = arg.slice(1, 2);
      const longName: string | undefined = byShort.get(shortKey);
      if (longName === undefined) {
        if (strict) {
          const err: NodeError = new NodeError("Unknown option '-" + shortKey + "'");
          err.code = "ERR_PARSE_ARGS_UNKNOWN_OPTION";
          throw err;
        }
        values[shortKey] = true;
        continue;
      }
      const spec: ParseArgsOptionConfig | undefined = optMap[longName];
      if (spec !== undefined && spec.type == "string") {
        if (arg.length > 2) {
          values[longName] = arg.slice(2);
        } else if (i + 1 < input.length) {
          i = i + 1;
          values[longName] = input[i];
        } else {
          const err: NodeError = new NodeError("Option '-" + shortKey + "' argument missing");
          err.code = "ERR_PARSE_ARGS_INVALID_OPTION_VALUE";
          throw err;
        }
      } else {
        values[longName] = true;
      }
      continue;
    }
    if (!allowPositionals) {
      const err: NodeError = new NodeError("Unexpected argument '" + arg + "'");
      err.code = "ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL";
      throw err;
    }
    positionals.push(arg);
  }
  return { values, positionals };
}
