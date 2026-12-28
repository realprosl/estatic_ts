// node:buffer con --exceptions: el mismo Buffer, y sus errores de rango se lanzan, como en Node.
@include("runtime/lib/node/buffer.hpp")
import { NodeError } from "./error";
export { Buffer, BufferEncoding, __decode, __encode } from "./buffer";
@cpp_native("ets_node::onBufferFailure") function nativeOnFailure(handler: (code: string, message: string) => void): void;

nativeOnFailure((code: string, message: string): void => { const error: NodeError = new NodeError(message); error.name = "RangeError"; if (code != "") error.code = code; throw error; });
