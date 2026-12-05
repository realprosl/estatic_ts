// Servicio de Angular para hablar con Estatic (src/app/estatic.service.ts).
import { Injectable } from "@angular/core";

declare global {
  interface Window { estatic?: (name: string, payload?: string) => Promise<string>; }
}

@Injectable({ providedIn: "root" })
export class EstaticService {
  call(name: string, payload = ""): Promise<string> {
    if (!window.estatic) return Promise.reject(new Error("La app no se está ejecutando dentro de Estatic"));
    return window.estatic(name, payload);
  }
}
