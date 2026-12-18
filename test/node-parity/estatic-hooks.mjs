// Capa mínima para Node: los módulos estatic: que son iguales que un global de JavaScript.
import { registerHooks } from "node:module";
const modules = {
  "estatic:math": "export default Math;" + Object.getOwnPropertyNames(Math).map((name) => `export const ${name}=Math.${name};`).join(""),
  "estatic:date": "const D=globalThis.Date;export default D;export {D as Date};",
  "estatic:worker_threads": "export * from 'node:worker_threads';",
  "estatic:json": "const J=globalThis.JSON;export default J;export {J as JSON};",
};
// En módulos ES, Node no define __filename (new Worker(__filename)).
globalThis.__filename = process.argv[1];
registerHooks({
  resolve(specifier, context, next) { return specifier in modules ? { url: specifier, shortCircuit: true, format: "module" } : next(specifier, context); },
  load(url, context, next) { return url in modules ? { format: "module", source: modules[url], shortCircuit: true } : next(url, context); },
});
