// Resultados de referencia ("golden") para las pruebas que antes comparaban
// con stage 0 (src/, #140). Cada fichero JSON guarda, por nombre de caso, la
// salida que dio por buena el compilador. Con ESTATIC_UPDATE_GOLDEN=1 se
// reescribe con la salida actual: revisa el diff antes de subirlo.
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const updating = process.env.ESTATIC_UPDATE_GOLDEN === "1";
const files = new Map<string, Record<string, unknown>>();

function load(file: string): Record<string, unknown> {
  let data = files.get(file);
  if (data) return data;
  data = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown> : {};
  files.set(file, data);
  return data;
}

// Compara value con la referencia `name` de `file` (o la guarda al actualizar).
export function golden(file: string, name: string, value: unknown): void {
  const data = load(file);
  if (updating) {
    data[name] = value;
    // Un caso por línea: el diff dice qué caso cambió sin inflar el fichero.
    const lines = Object.keys(data).sort().map(key => " " + JSON.stringify(key) + ": " + JSON.stringify(data[key]));
    writeFileSync(file, "{\n" + lines.join(",\n") + "\n}\n");
    return;
  }
  assert.ok(Object.hasOwn(data, name), `Falta la referencia "${name}" en ${file}: ejecuta la prueba con ESTATIC_UPDATE_GOLDEN=1 y revisa el diff`);
  assert.deepEqual(value, data[name]);
}
