// node:querystring: parse, stringify, escape y unescape sobre estatic:url.

import { encodeURIComponent, decodeURIComponent } from "../url";

export function escape(text: string): string {
  return encodeURIComponent(text);
}

export function unescape(text: string): string {
  const normalized: string = text.split("+").join(" ");
  const decoded: Result<string, Error> = decodeURIComponent(normalized);
  return decoded.isOk() ? decoded.value() : normalized;
}

export function parse(str: string, sep: string = "&", eq: string = "="): Record<string, string> {
  const out: Record<string, string> = new Map<string, string>();
  if (str == "") return out;
  const separator: string = sep == "" ? "&" : sep;
  const equals: string = eq == "" ? "=" : eq;
  for (const part of str.split(separator)) {
    if (part == "") continue;
    const idx: number = part.indexOf(equals);
    const key: string = unescape(idx < 0 ? part : part.slice(0, idx));
    const val: string = idx < 0 ? "" : unescape(part.slice(idx + equals.length));
    out[key] = val;
  }
  return out;
}

export function stringify(obj: Record<string, string>, sep: string = "&", eq: string = "="): string {
  const separator: string = sep == "" ? "&" : sep;
  const equals: string = eq == "" ? "=" : eq;
  const parts: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    parts.push(escape(key) + equals + escape(value));
  }
  return parts.join(separator);
}

export { parse as decode, stringify as encode };
