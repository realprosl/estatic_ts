// V30.52: Generadores de codigo @cppgen y @etsgen.

// @cppgen: genera código C++ literal (contrato de identidad).
@cppgen
export function emitCpp(code: string): string {
  return code;
}

// @etsgen: genera código del dialecto que se compila a C++.
// Genera un for que itera de 0 a n-1, imprimiendo cada valor.
@etsgen
export function genForLoop(n: number): string {
  return "for (let i: number = 0; i < " + n + "; i += 1) { print(numberToString(i)); }";
}
