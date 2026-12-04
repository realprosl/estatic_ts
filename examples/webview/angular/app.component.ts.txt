// Componente de ejemplo (sustituye al componente raíz que crea ng new).
import { Component, inject, signal } from "@angular/core";
import { EstaticService } from "./estatic.service";

@Component({
  selector: "app-root",
  standalone: true,
  template: `
    <h1>Angular + Estatic</h1>
    <input #name placeholder="Tu nombre">
    <button (click)="greet(name.value)">Saludar</button>
    <button (click)="quit()">Salir</button>
    <p>{{ message() }}</p>
  `,
})
export class AppComponent {
  private estatic = inject(EstaticService);
  message = signal("");

  async greet(name: string) {
    try { this.message.set(await this.estatic.call("greet", name)); }
    catch (error) { this.message.set(String(error)); }
  }
  quit() { this.estatic.call("quit").catch(error => this.message.set(String(error))); }
}
