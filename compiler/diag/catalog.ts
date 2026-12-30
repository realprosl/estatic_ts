// Mensajes de catálogo (messages/<idioma>.json). Cada fase sigue escribiendo el
// texto completo en español, que es el respaldo si no hay catálogo, con su
// código delante ("E2001: ...") y los datos para traducirlo en líneas
// "\t nombre=valor" al final. El driver los presenta en el idioma elegido.
export function catalogArg(name: string, value: string): string { return "\n\t" + name + "=" + value; }
// Variante del mensaje: busca "E2001/sugerencia" en el catálogo.
export function catalogVariant(variant: string): string { return catalogArg("_variante", variant); }
// Token encontrado o esperado, para que el catálogo lo describa en cada idioma.
export function tokenArg(name: string, kind: string, lexeme: string): string { return catalogArg(name, "tok:" + kind + ":" + lexeme); }
// Etiqueta en línea junto al subrayado principal (^^^ etiqueta).
export function primaryLabelArg(label: string): string { return catalogArg("_etiqueta", label); }
// Ubicación secundaria relacionada (subrayado --- en terminal y `related` en JSON/LSP).
// Formato con prefijo de longitud para admitir rutas con ':' o cualquier carácter sin escapes:
//   start:end:fileLen:file<message>
export function relatedArg(file: string, start: number, end: number, message: string): string {
  return catalogArg("_relacion", numberToString(start) + ":" + numberToString(end) + ":" + numberToString(file.length) + ":" + file + message);
}
// Sugerencia de corrección concreta (vista `+++` en terminal y `suggestions` en JSON/LSP).
// Formato con prefijos de longitud:
//   start:end:fileLen:file<repLen>:<replacement><message>
export function suggestionArg(file: string, start: number, end: number, replacement: string, message: string, safe: boolean = true): string {
  const encoded: string = replacement.split("\n").join("\\n");
  return catalogArg(
    safe ? "_sugerencia" : "_sugerencia_dudosa",
    numberToString(start) + ":" + numberToString(end) + ":" + numberToString(file.length) + ":" + file + numberToString(encoded.length) + ":" + encoded + message
  );
}
