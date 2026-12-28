// node:url con --node-imports y --exceptions: envuelve estatic:url lanzando
// TypeError/URIError con los códigos de Node.

import {
  URL as RawURL,
  URLSearchParams,
  __UrlState,
  encodeURI as rawEncodeURI,
  decodeURI as rawDecodeURI,
  encodeURIComponent as rawEncodeURIComponent,
  decodeURIComponent as rawDecodeURIComponent,
  fileURLToPath as rawFileURLToPath,
  pathToFileURL as rawPathToFileURL,
} from "../url";
import { URIError } from "../../prelude/error";
import { NodeError } from "./error";

export { URLSearchParams };

function invalid(code: string, message: string): NodeError {
  const error: NodeError = new NodeError(message);
  error.name = "TypeError";
  error.code = code;
  return error;
}

export function encodeURI(uri: string): string {
  return rawEncodeURI(uri);
}

export function decodeURI(encodedURI: string): string {
  const r: Result<string, Error> = rawDecodeURI(encodedURI);
  if (!r.isOk()) throw new URIError(r.error().message);
  return r.value();
}

export function encodeURIComponent(component: string): string {
  return rawEncodeURIComponent(component);
}

export function decodeURIComponent(encodedComponent: string): string {
  const r: Result<string, Error> = rawDecodeURIComponent(encodedComponent);
  if (!r.isOk()) throw new URIError(r.error().message);
  return r.value();
}

export class URL {
  readonly __inner: RawURL;

  constructor(input: string, base: string = "") {
    const parsed: Result<RawURL, Error> = RawURL.parse(input, base);
    if (!parsed.isOk()) throw invalid("ERR_INVALID_URL", "Invalid URL");
    this.__inner = parsed.value();
  }

  static canParse(input: string, base: string = ""): boolean {
    return RawURL.canParse(input, base);
  }

  static parse(input: string, base: string = ""): URL | null {
    if (!RawURL.canParse(input, base)) return null;
    return new URL(input, base);
  }

  get protocol(): string { return this.__inner.protocol; }
  set protocol(value: string) { this.__inner.protocol = value; }
  get username(): string { return this.__inner.username; }
  set username(value: string) { this.__inner.username = value; }
  get password(): string { return this.__inner.password; }
  set password(value: string) { this.__inner.password = value; }
  get hostname(): string { return this.__inner.hostname; }
  set hostname(value: string) { this.__inner.hostname = value; }
  get port(): string { return this.__inner.port; }
  set port(value: string) { this.__inner.port = value; }
  get pathname(): string { return this.__inner.pathname; }
  set pathname(value: string) { this.__inner.pathname = value; }
  get hash(): string { return this.__inner.hash; }
  set hash(value: string) { this.__inner.hash = value; }
  get search(): string { return this.__inner.search; }
  set search(value: string) { this.__inner.search = value; }
  get searchParams(): URLSearchParams { return this.__inner.searchParams; }
  get host(): string { return this.__inner.host; }
  get origin(): string { return this.__inner.origin; }
  get href(): string { return this.__inner.href; }
  toString(): string { return this.__inner.toString(); }
  toJSON(): string { return this.__inner.toJSON(); }
}

export function fileURLToPath(url: string): string {
  const r: Result<string, Error> = rawFileURLToPath(url);
  if (!r.isOk()) {
    const msg: string = r.error().message;
    const code: string = msg.includes("scheme")
      ? "ERR_INVALID_URL_SCHEME"
      : msg.includes("host")
        ? "ERR_INVALID_FILE_URL_HOST"
        : msg.includes("encoded /")
          ? "ERR_INVALID_FILE_URL_PATH"
          : "ERR_INVALID_URL";
    throw invalid(code, msg);
  }
  return r.value();
}

export function fileURLToPath(url: URL): string {
  return fileURLToPath(url.href);
}

export function pathToFileURL(path: string): URL {
  return new URL(rawPathToFileURL(path).href);
}
