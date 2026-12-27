# Herencia entre clases: `--inheritance`

Con `etsc build --inheritance --ref-objects`, o en `estatic.config.json`:

```json
"compiler": { "inheritance": true, "refObjects": true }
```

una clase puede extender a otra, como en TypeScript:

```ts
abstract class Shape {
  constructor(protected readonly label: string) {}
  abstract area(): number;
  show(): string { return this.label + " " + this.area(); }
}
class Rect extends Shape {
  constructor(private w: number, private h: number) { super("rect"); }
  area(): number { return this.w * this.h; }
}
class Square extends Rect {
  constructor(side: number) { super(side, side); }
  override show(): string { return "<" + super.show() + ">"; }
}
const shapes: Shape[] = [new Rect(2, 5), new Square(3)];
for (const s of shapes) console.log(s.show(), s instanceof Rect);   // rect 10 true · <rect 9> true
```

Necesita [`--ref-objects`](./ref-objects.md) en el módulo de la clase hija y en el de la clase
padre (`E4505`): con objetos que se copian, un `Square` guardado como `Shape` perdería sus campos.
Sin la opción nada cambia: sigue habiendo composición, `class X extends Error` y
[interfaces estructurales](../README.md#clases-e-interfaces). Una clase hija cumple una interfaz
con lo suyo y lo heredado, sin `implements`.

## Qué funciona

- Varios niveles, clases de otros módulos y genéricas (`class Caja<T> extends Base<T>`,
  `class Users extends Store<User>`).
- El orden de JavaScript al construir: campos del padre, constructor del padre, campos del hijo,
  constructor del hijo. Sin constructor propio se usa el del padre, con sus argumentos.
- `super(…)`, `super.metodo(…)`, `override`, `protected`, `private`, `static` heredado,
  `abstract class` con métodos y campos `abstract`.
- Un método redefinido se busca por la clase del objeto, también desde los métodos del padre y desde
  su constructor. Un valor por defecto lo pone el método que se ejecuta.
- Un hijo vale donde se pide el padre: parámetros, campos, `Padre[]`, `Map`, uniones y `() => Hijo`.
  `instanceof` y `as` funcionan con toda la cadena, y `===` compara el objeto.
- `[new Dog(), new Cat()]` sin anotar es un array de la clase padre común.
- Un método que devuelve `this` devuelve el hijo cuando se llama sobre un hijo.
- Jerarquías de errores: `class HttpError extends AppError`, con `AppError extends Error`.
- `console.log` y `JSON.stringify` escriben los campos del padre primero.
- Métodos `async` y generadores.

## Errores

| Código | Cuándo |
| --- | --- |
| `E4505` | Falta `--ref-objects` en el módulo de la hija o en el del padre |
| `E4506` | `super(…)` que falta, `override` sin método que redefinir, tipos incompatibles… |
| `E4507` | `new` de una clase `abstract`, o métodos sin implementar |
| `E4508` | El constructor del padre llama a un método que lee un campo que el hijo aún no tiene |

## Diferencias con TypeScript

- Un campo heredado conserva su tipo: no se puede declarar otra vez con uno más concreto. Declararlo
  sin valor es un error, porque en JavaScript lo borra.
- `super(…)` va como instrucción del constructor, no dentro de un `if` ni de una expresión.
- `E4508` es un error: en JavaScript el campo se leería como `undefined`. Un método que se ejecuta
  más tarde (`setTimeout(() => this.tick())`) no cuenta.
- No se puede redefinir un método con parámetros de tipo propios (`accept<R>(v)`), aunque sí heredarlo.
- Asignar un campo `static` del padre a través de la hija es un error: usa el nombre del padre.
- No se pueden extender las clases de `estatic:*` y del runtime (sus objetos se copian), ni una clase
  declarada dentro de una función. De los errores, solo `Error`: no `TypeError`.
- Si por un `Animal[]` se guarda un `Cat` en un `Dog[]`, leerlo como `Dog` termina el programa con un
  mensaje. `x as Dog` también: se comprueba al usar el objeto.

## Coste

La clase hija es un `struct` de C++ que empieza con los campos del padre. Una llamada solo mira la
clase del objeto si alguna hija redefine ese método; las demás son directas.
