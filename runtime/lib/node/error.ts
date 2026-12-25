// El error de las librerías de Node (--node-imports): un Error con code, errno, syscall y path.
@include("runtime/lib/node/error.hpp")
@cpp_native("ets_node::toNumber") function nativeToNumber(text: string): number;
export function __toNumber(text: string): number { return nativeToNumber(text); }

export class NodeError extends Error {
  code?: string; errno?: number; syscall?: string; path?: string; status?: number;
  constructor(message: string) { super(message); }
}
export { NodeError as ErrnoException };

// El error que describe runtime/lib/node/error.hpp, en el orden de pack().
export function __nodeFailure(packed: string): NodeError {
  const parts: string[] = packed.split("\u001f"); const error: NodeError = new NodeError(parts.slice(4).join("\u001f"));
  error.code = parts[0]; if (parts[1] != "0") error.errno = __toNumber(parts[1]);
  if (parts[2] != "") error.syscall = parts[2]; if (parts[3] != "") error.path = parts[3];
  return error;
}
// e as NodeJS.ErrnoException, y e.code en un catch: los campos están o son undefined, como en Node.
export function errno(e: Error): NodeError { if (e instanceof NodeError) return e; const plain: NodeError = new NodeError(e.message); plain.name = e.name; return plain; }
// "code" in e
export function hasField(e: Error, name: string): boolean {
  const error: NodeError = errno(e);
  if (name == "code") return error.code !== undefined; if (name == "errno") return error.errno !== undefined;
  if (name == "syscall") return error.syscall !== undefined; if (name == "path") return error.path !== undefined;
  return error.status !== undefined;
}
