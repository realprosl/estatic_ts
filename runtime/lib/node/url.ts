// node:url con --node-imports y --exceptions: entre rutas y file://…
@include("runtime/lib/node/url.hpp")
import { NodeError } from "./error";
import { resolve } from "estatic:path";
@cpp_native("ets_node::percentDecode") function nativeDecode(text: string): string;
@cpp_native("ets_node::percentEncodePath") function nativeEncode(path: string): string;

export class FileUrl {
  readonly href: string; readonly pathname: string; readonly protocol: string;
  constructor(pathname: string) { this.pathname = pathname; this.protocol = "file:"; this.href = "file://" + pathname; }
  toString(): string { return this.href; }
}
function invalid(code: string, message: string): NodeError { const error: NodeError = new NodeError(message); error.name = "TypeError"; error.code = code; return error; }

export function fileURLToPath(url: string): string {
  if (!url.startsWith("file:")) throw invalid(url.includes(":") ? "ERR_INVALID_URL_SCHEME" : "ERR_INVALID_URL", url.includes(":") ? "The URL must be of scheme file" : "Invalid URL");
  let path: string = url.slice(5); if (path.startsWith("//")) { path = path.slice(2); const slash: number = path.indexOf("/"); const host: string = slash < 0 ? path : path.slice(0, slash); if (host != "" && host != "localhost") throw invalid("ERR_INVALID_FILE_URL_HOST", "File URL host must be \"localhost\" or empty on linux"); path = slash < 0 ? "/" : path.slice(slash); }
  const query: number = path.indexOf("?"); if (query >= 0) path = path.slice(0, query); const hash: number = path.indexOf("#"); if (hash >= 0) path = path.slice(0, hash);
  if (path.includes("%2f") || path.includes("%2F")) throw invalid("ERR_INVALID_FILE_URL_PATH", "File URL path must not include encoded / characters");
  return nativeDecode(path);
}
export function fileURLToPath(url: FileUrl): string { return fileURLToPath(url.href); }
export function pathToFileURL(path: string): FileUrl { const whole: string = resolve(path); return new FileUrl(nativeEncode(path.endsWith("/") && whole != "/" ? whole + "/" : whole)); }
