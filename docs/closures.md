# Closures

Una función flecha captura las variables externas. Las que **modifica** se
capturan por referencia, así que la closure no puede sobrevivir a la variable:

```ts
let c: number = 0;
const inc = (): void => { c = c + 1; };
inc();
print(c);
```

Devolver esa closure desde la función que declara `c` es un error (`E4210`).
Para conservar estado, usa una clase:

```ts
class Contador {
  private n: number = 0;
  siguiente(): number { this.n = this.n + 1; return this.n; }
}
```

Tampoco se puede guardar en un campo del propio objeto una closure que use `this`, ni
con `this.f = ...` ni con `this.lista.push(...)`: apuntaría al objeto con el que se creó,
no a sus copias. Recibe el objeto como argumento:

```ts
class Boton {
  texto: string;
  alPulsar: (self: ref<Boton>) => void;
  constructor(texto: string) {
    this.texto = texto;
    this.alPulsar = (self: ref<Boton>): void => { print(self.texto); };
  }
}
let b = new Boton("ok");
b.alPulsar(ref(b));
```

La comprobación de escape es parcial: cubre retornos de funciones y de arrays de
funciones y los campos de `this` y de parámetros `ref<T>`/`rc<T>`, no todos los
contenedores o callbacks retenidos.
