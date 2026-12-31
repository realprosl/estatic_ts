# Closures

Una función flecha captura las variables externas. Las que **modifica** las comparte con
la función que las declara, como en TypeScript, aunque la closure viva más que ella:

```ts
function contador(): () => number {
  let n: number = 0;
  return () => ++n;
}
const uno = contador();
uno();
print(uno());   // 2
```

Cada llamada a `contador` y cada vuelta de un bucle tienen su propia variable. Una closure
puede llamarse a sí misma, o a otra que se declara después:

```ts
function cuenta(): void {
  let k: number = 0;
  const paso = (): void => { k++; print(k); if (k < 3) setTimeout(paso, 10); };
  paso();
}
cuenta();
```

Solo cuesta memoria aparte cuando hace falta: si la closure sale de la función, si se usa a
sí misma o si varias modifican a la vez la misma variable. Una closure `const` que solo se
llama a sí misma usa captura propia (`Fn::self` / `self_fn`) y se libera al dejar de usarse;
si hay un ciclo entre varias closures o variables compartidas que salen de la función, no se
libera hasta terminar el programa.

Lo que una closure solo **lee** se copia al crearla: si la variable cambia después, no lo ve.

Una closure que usa `this` no puede salir del método, y un préstamo (`ref<T>`, `T&`) no se
puede capturar para después (`E4210`, `E4209`). Tampoco se puede guardar en un
campo del propio objeto una closure que use `this`, ni con `this.f = ...` ni con `this.lista.push(...)`: apuntaría al objeto con el que se creó,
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

La comprobación de escape de `this` es parcial: cubre retornos de funciones y de arrays de
funciones y los campos de `this` y de parámetros `ref<T>`/`rc<T>`, no todos los
contenedores o callbacks retenidos.
