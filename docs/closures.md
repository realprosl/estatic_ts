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

La comprobación de escape es parcial: cubre retornos de funciones y de arrays de
funciones, no todos los campos, contenedores o callbacks retenidos.
