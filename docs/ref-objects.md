# Objetos por referencia: `--ref-objects`

Por defecto Estatic copia los objetos al asignarlos. Con `etsc build --ref-objects`, o en
`estatic.config.json`:

```json
"compiler": { "refObjects": true }
```

se comparten, como en TypeScript: clases, objetos literales, interfaces, arrays, tuplas, `Map`,
`Set` y funciones. `string`, `number`, `boolean` y `bigint` siguen siendo valores.

```ts
interface Animal { name: string; }
class Dog { name: string = "Toby"; age: number = 1; }
const a = new Dog(); const b = a;
b.age = 5;                          // a.age es 5
const dogs: Dog[] = [a]; const animals: Animal[] = dogs;
animals[0].name = "Rex";            // el mismo array y el mismo Dog
console.log(a, dogs === animals, dogs.indexOf(b));   // Dog { name: 'Rex', age: 5 } true 0
```

## Qué cambia

- `===` compara la identidad, también en `indexOf`, `includes` y las claves de `Map` y `Set`.
- `{ ...a }` y `[...l]` copian un nivel. `sort`, `reverse` y `fill` devuelven el mismo array;
  `map`, `filter`, `slice` y `concat`, uno nuevo.
- `this` se puede guardar, devolver y capturar, y `this` vale como tipo de retorno.
- Una closure ve siempre el valor actual de lo que captura.
- No hay préstamos: se puede modificar lo que se recorre, y hacer `await` dentro de un `for…of`.
- Lo comprobado (`if (x !== undefined)`) sigue valiendo tras una llamada, y `x = valor` estrecha `x`.
  Si otra referencia lo dejó en `undefined`, leerlo termina el programa con un mensaje.
- `console.log` muestra los objetos como Node, también los que se contienen a sí mismos.
- `rc<T>` es lo mismo que `T`. `ref<T>`, `constRef<T>` y `ptr<T>` no se usan (`E4211`).
  `weak<T>` sí: es la forma de no cerrar un ciclo.

## Diferencias con TypeScript

- Los ciclos no se liberan hasta que acaba el programa. Usa `weak<T>` en uno de los sentidos si
  el programa crea muchos.
- Un `number[]` no vale como `(number | string)[]`, ni un `Dog[]` como `(Dog | undefined)[]`: no
  guardan lo mismo en memoria. Es un error al compilar; copia el array (`[...xs]`).
- Si por un `Animal[]` se guarda un gato en un `Dog[]`, leerlo como `Dog` termina el programa con
  un mensaje. En JavaScript seguiría con campos `undefined`.
- Asignar por una interfaz un campo opcional que la clase del objeto no declara termina el
  programa con un mensaje.

- `mapa.keys().next()` y `mapa.values().next()` valen; `mapa.entries().next()` no compila: usa
  `[...mapa][0]` o un `for…of`.
- `registro[clave].push(x)` y `const n: number = registro[clave]` compilan, como en TypeScript; si la clave no
  está, termina el programa con un mensaje.
- A un worker solo se le pasan textos, números y booleanos (`E2113`): envía `JSON.stringify(valor)`.
- Una función como valor es siempre la misma (`off(f)` encuentra la de `on(f)`), salvo una función
  declarada dentro de otra que captura variables: cada vez que se nombra es otra.
- `console.log` de una función escribe `[Function (anonymous)]`, sin su nombre.

## Con módulos que copian

El modo es de cada módulo: una dependencia usa el de su `estatic.config.json`, y las librerías
`estatic:*` copian. Al cruzar la frontera:

- Lo que se pasa se convierte en el valor que espera la librería. Si lo guarda, guarda una copia;
  si lo modifica, el original no cambia. Los callbacks funcionan en los dos sentidos.
- Lo que devuelve pasa a ser un objeto compartido.
- Un objeto de una clase de la librería se comparte en tu módulo, y sus métodos lo modifican.
- Una clase declarada en un módulo con el modo se comparte en todos, también en los que copian.

## Coste

Cada objeto vive en su propia memoria con un contador. El contador solo es atómico si el programa
usa workers o un servidor HTTP. Medido con `--release` (mejor de tres): mover 1000 objetos de un
array 20 000 veces, 136 ms (97 por valor, 467 en Node); un árbol de 200 000 nodos cinco veces,
758 ms (1304 con `rc<T>` escrito, 751 en Node). Sin la opción, el C++ generado es el de siempre.
