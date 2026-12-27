// path con lo que añade Node a estatic:path: posix, y format() con los campos que falten.
import posixPath, { sep } from "estatic:path";
export { sep, delimiter, isAbsolute, normalize, join, resolve, relative, dirname, basename, extname, parse, ParsedPath } from "estatic:path";
export { posixPath as posix };

export interface FormatInputPathObject { root?: string; dir?: string; base?: string; ext?: string; name?: string }
export function format(parts: FormatInputPathObject): string {
  const root: string = parts.root ?? ""; const given: string = parts.dir ?? ""; const dir: string = given == "" ? root : given; let base: string = parts.base ?? "";
  if (base == "") { const ext: string = parts.ext ?? ""; base = (parts.name ?? "") + (ext == "" || ext.startsWith(".") ? ext : "." + ext); }
  if (dir == "") return base;
  return dir == root ? dir + base : dir + sep + base;
}
