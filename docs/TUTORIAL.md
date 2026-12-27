# Tutorial del dialecto Estatic

> Los ejemplos completos se comprueban con `etsc 1.251.0`. Los enlaces a
> `test/e2e/` llevan a la prueba correspondiente (`npm run test:e2e`).

**Estatic** es un dialecto de TypeScript que compila a C++20 idiomático.
Te permite escribir código con la sintaxis familiar de TypeScript y
obtener binarios nativos con control total sobre memoria y rendimiento.

## Tabla de contenidos

1. [Hola mundo](#1-hola-mundo)
2. [Tipos básicos](#2-tipos-básicos)
3. [Funciones](#3-funciones)
4. [Clases y objetos](#4-clases-y-objetos)
5. [Interfaces](#5-interfaces)
6. [Control de flujo](#6-control-de-flujo)
7. [Colecciones](#7-colecciones)
8. [Sistema de tipos](#8-sistema-de-tipos)
9. [Pattern matching](#9-pattern-matching)
10. [Ownership y punteros](#10-ownership-y-punteros)
11. [Async y corutinas](#11-async-y-corutinas)
12. [Red: TCP, DNS, HTTP, TLS](#12-red-tcp-dns-http-tls)
13. [Timers y filesystem watchers](#13-timers-y-filesystem-watchers)
14. [Módulos y compilación](#14-módulos-y-compilación)

---

## 1. Hola mundo

Programa mínimo: una función `greet` que imprime un saludo.

**Ejemplo verificado** ([`test/e2e/basics/hello-world/`](../test/e2e/basics/hello-world/)):

```ts
// hello-world — primer test E2E del proyecto.
//
// Verifica que un programa trivial se transpila, compila y ejecuta
// produciendo el stdout esperado. Sirve como smoke test del harness
// E2E completo (Issue #7).

function greet(name: string): void {
  print("hello, " + name + "!");
}

greet("world");
greet("e2e");
```

Output esperado:

```
hello, world!
hello, e2e!
```

`print` es el builtin de salida a stdout. Existe también `printError`
para stderr y `console.log/info/debug/trace/warn/error` estilo TS.

Con varios argumentos, `print`, `printError`, `write` y `writeError`
los escriben seguidos, sin separador: `print("total: ", 3)` imprime
`total: 3` y `print("hola", 1 + 2)` imprime `hola3`. `console.log` y
sus variantes los separan con un espacio, como en JavaScript:
`console.log("hola", 1 + 2)` imprime `hola 3`.

---

## 2. Tipos básicos

Los primitivos son `number` (double por defecto), `string`, `boolean`
y `void`. Hay enteros explícitos (`i32`, `u32`, `i64`, etc.) y floats
(`f32`, `f64`).

**Ejemplo verificado** ([`test/e2e/basics/booleans/`](../test/e2e/basics/booleans/)):

```ts
// booleans — operadores logicos y negacion.
let a: boolean = true;
let b: boolean = false;

print("a && b = " + (a && b));
print("a || b = " + (a || b));
print("!a = " + (!a));
print("a == b = " + (a == b));
print("a != b = " + (a != b));
```

Output esperado:

```
a && b = false
a || b = true
!a = false
a == b = false
a != b = true
```

Los strings se concatenan con `+` y tienen los métodos de TypeScript
(`s.length`, `s.charAt(i)`, `s.trim()`…); ver [`INSTALL.md`](../INSTALL.md)
para el detalle del flujo de build.

---

## 3. Funciones

Funciones tipadas, con retorno explícito o inferido. Los parámetros
pueden ser por valor, por préstamo (`ref<T>`, `constRef<T>`) o por
ownership (`ptr<T>`, `constPtr<T>`).

El tipo de retorno se escribe cuando la función devuelve un valor. Si no hay
ningún `return valor`, se puede omitir: es `void`, o `Promise<void>` si es
`async`. Las firmas sin cuerpo, los métodos de interface, los generadores y las
funciones decoradas lo llevan siempre. Con `--infer-returns` se deduce también cuando la
función devuelve un valor (ver el [README](../README.md#tipos-de-retorno-deducidos---infer-returns)).

```ts
class Counter {
  n: number = 0;
  inc() { this.n++; }
}
function show(c: constRef<Counter>) { print(c.n); }
const c = new Counter();
c.inc();
show(c);
```

**Ejemplo verificado** ([`test/e2e/basics/functions/`](../test/e2e/basics/functions/)):

```ts
// functions — declaracion, retorno, recursion, funciones anidadas.
function add(a: number, b: number): number {
  return a + b;
}

function fib(n: number): number {
  if (n < 2) return n;
  return fib(n - 1) + fib(n - 2);
}

function greet(name: string): string {
  return "hello, " + name;
}

print("add(2, 3) = " + add(2, 3));
print("fib(10) = " + fib(10));
print(greet("Estatic"));
```

Output esperado:

```
add(2, 3) = 5
fib(10) = 55
hello, Estatic
```

**Parámetros sin tipo.** Una flecha que se pasa a otra función toma los tipos de
donde se usa:

```ts
const doble = [1, 2, 3].map((x) => x * 2);
print(doble.join(","));
```

Fuera de ese contexto (`const f = (x) => x`) hay que escribirlos.

---

## 4. Clases y objetos

Las clases son tipos por valor (sin herencia entre clases ni vtable). Los argumentos
del constructor corresponden, en orden, a los campos.

**Ejemplo verificado** ([`test/e2e/basics/class-basic/`](../test/e2e/basics/class-basic/)):

```ts
// class-basic — clase con campos, constructor y metodos.
class Counter {
  value: number;

  constructor(initial: number) {
    this.value = initial;
  }

  increment(): void {
    this.value = this.value + 1;
  }

  get(): number {
    return this.value;
  }
}

let c: Counter = new Counter(10);
c.increment();
c.increment();
c.increment();
print("counter = " + c.get());
```

Output esperado:

```
counter = 13
```

`new` se desazucara a un constructor C++20; una clase solo
puede extender `Error`, e `implements` es opcional (el polimorfismo es por interface
estructural, ver §5).

**Operadores**: una clase puede definir operadores como métodos con el
nombre entre comillas. `a + b` es la llamada `a."+"(b)` y se busca en la
clase del operando izquierdo (`v * 2` sí; `2 * v` no).

```ts
class V {
  x: number; y: number;
  constructor(x: number, y: number) { this.x = x; this.y = y; }
  "+"(o: constRef<V>): V { return new V(this.x + o.x, this.y + o.y); }
  "*"(k: number): V { return new V(this.x * k, this.y * k); }
  "-"(): V { return new V(-this.x, -this.y); }          // unario
  "=="(o: constRef<V>): boolean { return this.x == o.x && this.y == o.y; }
  "!="(o: constRef<V>): boolean { return !(this == o); }
}
const c = new V(1, 2) + new V(3, 4) * 2;               // V(7, 10)
```

Se admiten `+ - * / % == != < <= > >=`, los unarios `-` y `!`, y la
lectura y escritura por índice: `"[]"(i)` para `o[i]` y `"[]="(i, v)`
para `o[i] = v`. No se deriva nada a escondidas: `!=` no sale de `==`,
`a += b` no sale de `+` (escribe `a = a + b`) y `o[i] = v` necesita
`"[]="`. Las comparaciones y `!` devuelven `boolean`.

---

## 5. Interfaces

Las interfaces son **conceptos C++20** (duck typing estructural). Una
clase satisface una interface automáticamente si tiene los métodos
con la firma correcta.

**Ejemplo verificado** ([`test/e2e/basics/interface-basic/`](../test/e2e/basics/interface-basic/)):

```ts
// interface-basic — interface estructural satisfecha por composicion.
interface Adder {
  add(x: number, y: number): number;
}

class Calculator {
  base: number;

  constructor(base: number) {
    this.base = base;
  }

  add(x: number, y: number): number {
    return x + y + this.base;
  }
}

function useAdder(a: Adder): number {
  return a.add(2, 3);
}

let c: Calculator = new Calculator(100);
print("Calculator as Adder: 2 + 3 + 100 = " + useAdder(c));
```

Output esperado:

```
Calculator as Adder: 2 + 3 + 100 = 105
```

`Calculator` satisface `Adder` por estructura. `useAdder` acepta
cualquier valor cuyo tipo implemente el concepto `Adder`.

---

## 6. Control de flujo

`if/else`, `while`, `for`, `for..of`, `break`, `continue` y el
operador ternario están soportados.

**Ejemplo verificado** ([`test/e2e/basics/if-else/`](../test/e2e/basics/if-else/)):

```ts
// if-else — control de flujo basico con dos ramas.
function classify(n: number): string {
  if (n < 0) {
    return "negative";
  } else if (n == 0) {
    return "zero";
  } else if (n < 10) {
    return "small positive";
  } else {
    return "large positive";
  }
}

print("classify(-5) = " + classify(-5));
print("classify(0)  = " + classify(0));
print("classify(7)  = " + classify(7));
print("classify(42) = " + classify(42));
```

Output esperado:

```
classify(-5) = negative
classify(0)  = zero
classify(7)  = small positive
classify(42) = large positive
```

**Bucles** ([`test/e2e/basics/while-loop/`](../test/e2e/basics/while-loop/)):

```ts
// while-loop — bucle while con acumulador.
let sum: number = 0;
let i: number = 1;
while (i <= 10) {
  sum = sum + i;
  i = i + 1;
}
print("sum(1..10) = " + sum);
```

Output:

```
sum(1..10) = 55
```

**`for..of`** ([`test/e2e/basics/for-of/`](../test/e2e/basics/for-of/)):

```ts
// for-of — iteracion sobre arrays.
let nums: number[] = [10, 20, 30, 40, 50];
let total: number = 0;
for (const n of nums) {
  total = total + n;
}
print("total = " + total);
```

Output:

```
total = 150
```

**Condiciones.** `if`, `while`, `!`, `&&`, `||` y `? :` admiten cualquier valor, con
las reglas de JavaScript: son falsos `0`, `NaN`, `""`, `false` y `undefined`.
`a || b` y `a && b` valen el operando que decide:

```ts
function saludo(nombre?: string): string {
  if (!nombre) return "hola";
  return "hola, " + nombre.toUpperCase();
}
const vacio = "";
print(saludo(), saludo("ana"));
print(vacio || "sin nombre");
```

`valor!` saca el valor de un `T | undefined`. Si no está, el programa termina con
el fichero y la línea.

---

## 7. Colecciones

Arrays `T[]` se emiten como `std::vector<T>`. Hay pipelines
`filter().map().reduce()` con etapas eager: primero se completa `filter`,
después `map` y después `reduce`. Se conservan los vectores intermedios y el
array inicial. La fusión antigua se retiró por errores de efectos y capturas.

**Ejemplo verificado** ([`test/e2e/collections/array-push/`](../test/e2e/collections/array-push/)):

```ts
// array-push — push_back y size.
let xs: number[] = [];
xs.push(1);
xs.push(2);
xs.push(3);
print("size = " + xs.length);
print("xs[0] = " + xs[0]);
print("xs[2] = " + xs[2]);
```

Output esperado:

```
size = 3
xs[0] = 1
xs[2] = 3
```

**Pipeline** ([`test/e2e/collections/array-pipeline-filter-map-reduce/`](../test/e2e/collections/array-pipeline-filter-map-reduce/)):

```ts
// array-pipeline — filter + map + reduce con etapas independientes.
let nums: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
let result: number = nums
  .filter((x: number): boolean => x % 2 == 0)
  .map((x: number): number => x * x)
  .reduce((acc: number, x: number): number => acc + x, 0);
print("even squares sum = " + result);
```

Output esperado:

```
even squares sum = 220
```

**Map y Set** ([`test/e2e/collections/map-basic/`](../test/e2e/collections/map-basic/) y
[`test/e2e/collections/set-basic/`](../test/e2e/collections/set-basic/)):

```ts
// map-basic — Map<string, number> con forEach.
let ages: Map<string, number> = new Map();
ages.set("Alice", 30);
ages.set("Bob", 25);
ages.forEach((value: number, key: string) => {
  print(key + " is " + value);
});
```

Output:

```
Alice is 30
Bob is 25
```

---

## 8. Sistema de tipos

Genéricos con constraints, uniones, intersecciones, `satisfies`, narrowing.

**Genéricos** ([`test/e2e/types/generic-function/`](../test/e2e/types/generic-function/)):

```ts
// generic-function — funcion generica con type parameter.
function identity<T>(value: T): T {
  return value;
}

print("identity(42) = " + identity<number>(42));
print("identity(\"hola\") = " + identity<string>("hola"));
```

Output:

```
identity(42) = 42
identity(hola) = hola
```

**`satisfies`** ([`test/e2e/types/satisfies-literal/`](../test/e2e/types/satisfies-literal/)):

```ts
// satisfies-literal — operador satisfies con literal type.
type Color = "red" | "green" | "blue";
let c: Color = "red" satisfies Color;
print("color = " + c);
```

Output:

```
color = red
```

**Unions con narrowing** ([`test/e2e/types/union-narrowing/`](../test/e2e/types/union-narrowing/)):

```ts
// union-narrowing — narrowing con instanceof y campo discriminador.
type Shape = Circle | Square;
class Circle { radius: number; constructor(r: number) { this.radius = r; } }
class Square { side: number; constructor(s: number) { this.side = s; } }

function area(s: Shape): number {
  if (s instanceof Circle) {
    return 3.14159 * s.radius * s.radius;
  }
  return s.side * s.side;
}

print("circle(5) area = " + area(new Circle(5)));
print("square(4) area = " + area(new Square(4)));
```

Output:

```
circle(5) area = 78.53975
square(4) area = 16
```

---

## 9. Pattern matching

V30.5.1 unifica **una sola forma válida**: `match(value, [when(pat, cb), ...])`
o `match(value, "key", [when(pat, cb)])` con discriminator. Es
TypeScript-compatible (CallExpression regular, no keyword).

**Por valor** ([`test/e2e/basics/match-value-pattern/`](../test/e2e/basics/match-value-pattern/)):

```ts
// match-value-pattern — match por igualdad de valor.
function describe(n: number): string {
  return match(n, [
    when(0, (v: number): string => "cero"),
    when(1, (v: number): string => "uno"),
    when(2, (v: number): string => "dos"),
    otherwise((v: number): string => "muchos"),
  ]);
}

print(describe(0));
print(describe(1));
print(describe(7));
```

Output:

```
cero
uno
muchos
```

**Con narrowing** ([`test/e2e/basics/match-type-pattern/`](../test/e2e/basics/match-type-pattern/)):

```ts
// match-type-pattern — whenType<T> narrowa y pasa el valor.
type Value = string | number | boolean;
function describe2(v: Value): string {
  return match(v, [
    whenType<string>((s: string): string => "string:" + s),
    whenType<number>((n: number): string => "number:" + numberToString(n)),
    whenType<boolean>((b: boolean): string => "boolean:" + b),
  ]);
}

print(describe2("hola"));
print(describe2(42));
print(describe2(true));
```

Output:

```
string:hola
number:42
boolean:true
```

#### Uniones discriminadas

Una unión de objetos con un campo común cuyo valor los distingue. Tras mirar la
etiqueta, el compilador sabe qué objeto es:

```ts
type Evento =
  | { type: "sumar"; n: number }
  | { type: "poner"; n: number }
  | { type: "borrar" };

function aplicar(total: number, e: Evento): number {
  switch (e.type) {
    case "sumar": return total + e.n;
    case "poner": return e.n;
    case "borrar": return 0;
  }
}

print(aplicar(5, { type: "sumar", n: 2 }));
const e: Evento = { type: "poner", n: 9 };
if (e.type !== "borrar") print(e.n);
```

- Valen `if`, `else`, `switch`, `match`, `&&`, `||`, `? :`, `while`, el `return`
  anticipado y rutas como `msg.estado.kind`.
- La etiqueta puede ser un string, un número o un boolean literal.
- Un `switch` que cubre todos los casos no necesita `default`.
- Mirar la etiqueta no compara textos: se comprueba qué alternativa hay.
- Lo que se sabe de una variable se conserva tras una llamada, salvo que esa
  llamada pueda cambiarla (globales, variables pasadas por `ref` o asignadas
  desde una flecha).

---

## 10. Ownership y punteros

V22 introduce el modelo de memoria explícito. `T` es copia, `ref<T>` y
`constRef<T>` son préstamos (solo parámetros), `ptr<T>` es ownership
exclusivo (`std::unique_ptr<T>`). Ver [`docs/memory-model.md`](./memory-model.md)
para el detalle.

**Copia** ([`test/e2e/ownership/value-copy/`](../test/e2e/ownership/value-copy/)):

```ts
// value-copy — T es copia, no referencia implicita.
class Box { value: number; constructor(v: number) { this.value = v; } }
function mutate(b: Box): void {
  b.value = 999;  // muta la copia local
}
let b: Box = new Box(1);
mutate(b);
print("b.value = " + b.value);  // 1, no 999
```

Output:

```
b.value = 1
```

Si vienes de Node o Bun, esto es lo que más sorprende: allí los objetos se comparten y
`b.value` valdría 999. El compilador te avisa (`W4001`) cuando cambias una copia y nadie
vuelve a leer el cambio, y te dice cómo modificar el original:

```
aviso[W4001]: 'b' es una copia: quien llama no verá este cambio
  = ayuda: para modificar el original, declara el parámetro como ref<T>; quien llama debe pasar una variable declarada con 'let'
```

También avisa en `const x = lista[0]`, `for (const x of lista)`, `find`, `map.get` y
`forEach`. Es solo un aviso: el programa compila igual. Más en `etsc --explain W4001`.

**Préstamo mutable** ([`test/e2e/ownership/ref-mutate/`](../test/e2e/ownership/ref-mutate/)):

```ts
// ref-mutate — ref<T> permite mutar el valor del caller.
class Counter { value: number; constructor(v: number) { this.value = v; } }
function increment(c: ref<Counter>): void {
  c.value = c.value + 1;
}
let c: Counter = new Counter(10);
increment(c);
print("c.value = " + c.value);
```

Output:

```
c.value = 11
```

**Préstamo inmutable** ([`test/e2e/ownership/constref-read/`](../test/e2e/ownership/constref-read/)):

```ts
// constref-read — constRef<T> permite leer sin copiar.
class Point { x: number; y: number; constructor(x: number, y: number) { this.x = x; this.y = y; } }
function sum(p: constRef<Point>): number {
  return p.x + p.y;
}
let p: Point = new Point(3, 4);
print("sum = " + sum(p));
```

Output:

```
sum = 7
```

**Ownership exclusivo** ([`test/e2e/ownership/ptr-from-new/`](../test/e2e/ownership/ptr-from-new/)):

```ts
// ptr-from-new — ptr<T> desde new T() con move semantica.
class Data { payload: string; constructor(s: string) { this.payload = s; } }
let p: ptr<Data> = new Data("hello");
print("payload = " + p.payload);
```

Output:

```
payload = hello
```

---

## 11. Async y corutinas

`async function` se compila a corutinas C++20 sobre el event loop
libuv. `await` solo funciona con `Promise<T>` (= `Task<T>`).

**Básico** ([`test/e2e/async/async-basic/`](../test/e2e/async/async-basic/)):

```ts
// async-basic — corutina simple con sleep.
async function greet(name: string): Promise<string> {
  await sleep(10);
  return "hello, " + name;
}

async function main(): Promise<void> {
  const msg: string = await greet("world");
  print(msg);
}

main();
```

Output:

```
hello, world
```

**En paralelo**: cada llamada `async` arranca su tarea; `Promise.all` las espera.

```ts
async function work(id: number, ms: number): Promise<string> {
  await sleep(ms);
  return "task " + numberToString(id) + " done";
}

async function main(): Promise<void> {
  const results: string[] = await Promise.all([work(1, 30), work(2, 10), work(3, 20)]);
  for (const r of results) print(r);
}

await main();
```

`Promise.race`, `any` y `allSettled` funcionan igual.

**Desde un callback**: `new Promise<T>((resolve) => { … })` crea una promesa que
termina cuando se llama a `resolve(valor)`.

**Métodos `async`**: un método de clase puede ser `async` o `static async`.

```ts
class Contador {
  n: number = 0;
  async sumar(k: number): Promise<number> { await sleep(1); this.n = this.n + k; return this.n; }
  static async doble(x: number): Promise<number> { await sleep(1); return x * 2; }
}
const c: ptr<Contador> = new Contador();
console.log(await c.sumar(5), await Contador.doble(4)); // 5 8
```

Un método `async` de instancia guarda `this` prestado, así que hay que
esperarlo en la misma expresión (`await c.sumar(5)`). Guardar la promesa
para más tarde, devolverla o pasar el método como valor es el error E4204.
Si la tarea tiene que vivir por su cuenta, usa un `static async` (o una
función `async`) que reciba por valor lo que necesita.

---

## 12. Red: TCP, DNS, HTTP, TLS

La red son librerías `estatic:`: `estatic:net` (TCP), `estatic:dns`, `estatic:http`,
`estatic:fetch` y `estatic:tls`. Todas devuelven `Result` o `Promise<Result>` sobre
el event loop de libuv.

**TCP básico** ([`test/e2e/networking/tcp-port-error/`](../test/e2e/networking/tcp-port-error/)):

```ts
import { listen } from "estatic:net";

const first = listen(19110, "127.0.0.1");
const second = listen(19110, "127.0.0.1");   // el puerto ya está en uso
print(first.isOk() && !second.isOk() ? "error:port-in-use" : "ok:port-not-in-use");
if (first.isOk()) first.value().close();
```

El servidor y el cliente en el mismo programa están en
[`test/e2e/networking/tcp-echo/`](../test/e2e/networking/tcp-echo/).

**DNS**:

```ts
import { lookup } from "estatic:dns";

const ip = await lookup("localhost");
if (ip.isOk()) print(ip.value());
else print(ip.error().message);
```

**HTTP cliente**:

```ts
import fetch from "estatic:fetch";

const r = await fetch("http://127.0.0.1:1/never");
print(r.isOk() ? "respuesta" : "sin conexión");
```

## 13. Timers y filesystem watchers

**`setTimeout`** ([`test/e2e/timers/set-timeout/`](../test/e2e/timers/set-timeout/)):

```ts
let t: Timer = setTimeout((): void => { print("timer-fired"); }, 80);
print("scheduled");
```

Descartar el `Timer` no lo cancela (`cancelTimer(t)` sí), y el programa termina
cuando no quedan temporizadores.

**`watchFs`** ([`test/e2e/timers/watch-fs/`](../test/e2e/timers/watch-fs/)):

```ts
import { watchFs, unwatchFs, FsEvent } from "estatic:fs";

const watcher = watchFs("src", (event: FsEvent): void => {
  print("cambio: " + event.path());
}, true);              // true: también los subdirectorios
// ... unwatchFs(watcher) para terminar
```

El programa sigue vivo mientras haya vigilancias. Los cambios hechos en un
directorio recién creado antes de que llegue su aviso pueden no notificarse.

---

## 14. Módulos y compilación

### Import / export

```ts
// math.ts
export function add(a: number, b: number): number {
  return a + b;
}
```

```ts
// main.ts
import { add } from "./math.ts";
print(add(2, 3));
```

También se importan datos (`import v from "./datos.json"`), que llegan con el tipo
de su contenido, y un módulo puede cargarse como valor con
`() => import("./modulo")`; el módulo se incluye al compilar.

### estatic.config.ts

Configuración mínima recomendada:

```ts
export default {
  entry: "src/main.ts",
  moduleRoots: ["src"],
  aliases: {} as Record<string, string>,
  output: { cpp: "build/app.cpp", binary: "build/app" },
  compiler: {
    enabled: true,
    command: "g++",
    flags: ["-std=c++20", "-O2", "-pthread", "-fno-exceptions"],
    linkFlags: [] as string[],
  },
  incremental: {
    enabled: true,
    cacheDirectory: "build/.estatic/cache",
    generatedDirectory: "build/.estatic/generated",
  },
};
```

No hace falta añadir `-luv`, `-lssl`, etc.: `etsc` los añade según lo que use el programa.

### Compilar

```bash
etsc build
etsc run
```

Para la instalación y la configuración, ver [`INSTALL.md`](../INSTALL.md).
