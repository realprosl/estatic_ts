// Lo que devuelve Result en el runtime, con el contrato de Node: el valor, o lanza. Solo lo
// importan las fachadas que existen únicamente con --exceptions.
import { __nodeFailure } from "./error";

export function __take<T>(result: Result<T, string>): T { if (!result.isOk()) throw __nodeFailure(result.error()); return result.value(); }
