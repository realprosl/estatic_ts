// API pública de compiler/modules/ (#177): lo único que pueden importar las demás capas.
// Generado a partir de los imports reales; añade aquí lo que otra capa necesite.

export { GeneratedSource, LoadedFile, LoaderOptions, ModuleGraph, ModuleLoader, claimGraph, ownModule, ownNode, PathAlias, placedFile, setSourceOverride, workerLibrary, workerPrefix } from "./loader";
export { nodeLibrary } from "./node-imports";
export { CachedSource, FileRecord } from "./syntax-cache";
