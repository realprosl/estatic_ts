# Modelo de memoria

Sin recolector de basura: copia, préstamo, propiedad única (`move`) o propiedad
compartida explícita. No hay lifetimes.

| Tipo | Abreviatura | Significado |
|---|---|---|
| `T` | | valor; pasarlo lo copia |
| `ref<T>` | `T&` | préstamo mutable |
| `constRef<T>` | `const T&` | préstamo de solo lectura |
| `ptr<T>` | `T*` | dueño único, nunca vacío |
| `constPtr<T>` | `const T*` | dueño único de solo lectura |
| `Optional<ptr<T>>` | `T*?` | puntero que puede estar vacío |
| `rc<T>` | `T^` | propiedad compartida con contador |
| `weak<T>` | `T~` | referencia débil a un `rc<T>` |

```ts
class A { n: number = 1; }

function sube(a: A&): void { a.n = a.n + 1; }

function main(): void {
  let p: A* = new A();
  const q: A* = move(p);          // p queda movida
  const compartido: A^ = new A();
  const debil: A~ = compartido;
  const vivo = debil.deref();     // undefined si ya no existe
  if (vivo !== undefined) print(vivo.n);

  let quiza: A*? = new A();
  const sacado = quiza.take();    // quiza queda vacío
}
main();
```

## Objetos compartidos: `rc<T>`

Vale para clases, interfaces, objetos literales, arrays, `Map` y `Set`. Copiar un `rc`
copia la referencia: hay un solo objeto.

```ts
interface Animal { name: string; }
class Dog { name: string = "Toby"; legs: number = 4; }
function rename(a: rc<Animal>, to: string): void { a.name = to; }

const dog: rc<Dog> = new Dog();
rename(dog, "Rex");                  // el mismo Dog, visto como Animal
const list: rc<Animal>[] = [dog];
print(dog.name + " " + (list[0] === dog));   // Rex true

const numbers: rc<number[]> = [3, 1];
const same = numbers;
same.push(2);
print(numbers.length);               // 3
```

- Pasa a ser compartido un valor recién hecho: `new`, un literal o el resultado de una
  llamada. Una variable no (`E3001`): sería una copia que parece el mismo objeto.
- `==` y `===` dicen si es el mismo objeto, aunque se vea con tipos distintos. Un `rc` puede
  ser clave de `Map` y de `Set`. No se compara con una copia (`E3012`).
- Tras `instanceof`, un `rc<Animal>` se usa como `rc<Dog>`: sigue siendo el mismo objeto.
- Un `rc<rc<Dog>[]>` no vale como `rc<rc<Animal>[]>`: quien lo recibe podría añadir otro animal.
- Si por la interfaz se asigna un campo opcional que la clase del objeto no declara, el
  programa termina con un mensaje. Si no lo declara ninguna, es un error al compilar.
- Los ciclos no se liberan: usa `weak<T>` en uno de los dos sentidos.

## Préstamos

Un préstamo solo vale durante la llamada que lo recibe. No se puede guardar en
un campo, devolver ni usar como argumento de tipo (`E4203`). Lo que tenga que
vivir más que la función que lo creó se devuelve o se mueve a su nuevo dueño.

## Diagnósticos habituales

| Código | Causa |
|---|---|
| `E4100` | `move` de algo que no se puede mover |
| `E4101` | falta `move` o se intenta copiar un valor con dueño |
| `E4102` / `E4103` | uso de un valor movido / posiblemente movido |
| `E4203` | un préstamo se guarda o se devuelve |
| `E4206` / `E4207` | préstamos incompatibles / acceso durante un préstamo |
| `E4210` | closure que usa `this` o un préstamo y sale de su función |
| `E3012` | se compara un objeto compartido con una copia |
| `E4300` | escritura en algo de solo lectura |

`etsc --explain <código>` amplía cada uno. `Rc<T>`, `Unq<T>` y `Mut<T>` ya no
existen.

## Métodos generadores

Un método `*walk()` guarda `this` prestado, así que el generador no puede vivir más que su
objeto: se recorre en la misma expresión (`for (const x of o.walk())`, `[...o.walk()]`,
`yield* o.walk()`) o desde una variable local que solo se recorre. Guardarlo en otro sitio o
devolverlo es `E4204`, y modificar el objeto mientras tanto, `E4207`, como al recorrer una lista
suya. Si el objeto está tras un `rc<T>`, el recorrido lo mantiene vivo; si es un elemento de un
array por valor, guárdalo como `rc<T>`. Un generador `static` no presta nada y no tiene este límite.
