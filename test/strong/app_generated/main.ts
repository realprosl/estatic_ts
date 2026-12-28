// V30.52: App que usa generadores de codigo cross-module.

import { emitCpp, genForLoop } from "./generators.ts";

// 1) Genera variables C++ estáticas.
emitCpp("static int counter = 0; (void)counter;");

// 2) Genera un for que imprime 0..2.
genForLoop(3);

// 3) Emite una salida C++ directa con puts.
emitCpp("std::puts(\"hello from cppgen\");");

// 4) Verificación final.
print("done");
