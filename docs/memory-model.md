# Memory Model (V30.6.0) — Estado actual verificado contra el type-checker

> **Histórico:** describe la implementación de stage 0 (`src/`), retirada en #140. El
> comportamiento vigente es el del compilador de `compiler/`.

> ℹ️ **Versión verificada:** V30.6.0. Cada regla de este doc está respaldada
> por una búsqueda en `src/semantic/type-checker.ts` (commit a la fecha
> de este PR). Si encuentras una discrepancia, el código gana — abre
> un PR para actualizar este doc.

Este documento describe el modelo de memoria del dialecto Estatic:
qué significa cada tipo relacionado con ownership/préstamo, qué
operaciones están permitidas, y qué errores reporta el type-checker.

## Resumen

| Quiero… | Tipo | C++ | Storage | Notas |
|---|---|---|---|---|
| Una copia independiente | `T` | `T` (valor) | sí (field, retorno, arg) | Default |
| Préstamo mutable | `ref<T>` | `T&` | **NO** (E4203) | Solo parámetros |
| Préstamo inmutable | `constRef<T>` | `const T&` | **NO** (E4203) | Solo parámetros |
| Ownership exclusivo | `ptr<T>` | `std::unique_ptr<T>` | sí | V22, preferido |
| Ownership readonly | `constPtr<T>` | `std::unique_ptr<const T>` | sí | V22 |
| Propiedad compartida | `rc<T>` (`T^`) | `std::shared_ptr<T>` | sí | #243: copiar comparte; el objeto es mutable |
| Compartida de solo lectura | `constRc<T>` (`const T^`) | `std::shared_ptr<const T>` | sí | #243 |
| Préstamo mutable (legacy) | `Mut<T>`, `MutRef<T>` | `T&` | sí (deprecated pre-V22) | Sin E deprecation, evitar |
| Smart ptr shared (deprecated) | `Rc<T>` | (warning E4404) | sí | Migrar a `ptr<T>` |
| Smart ptr shared (legacy) | `Unq<T>` | `std::unique_ptr<T>` | sí | Equivalente a `ptr<T>`, evitar |
| Referencia débil | `weak<T>` (`T~`) | `std::weak_ptr<T>` | sí | #244: no mantiene vivo el objeto; `w.deref()` da `rc<T> \| undefined` |

### Sintaxis estilo C++

El parser de `compiler/` acepta también la forma de C++ y la convierte en el
tipo de la tabla, así que el resultado (IR y C++) es idéntico:

| Escribes | Equivale a |
|---|---|
| `T&` | `ref<T>` |
| `const T&` | `constRef<T>` |
| `T*` | `ptr<T>` |
| `const T*` | `constPtr<T>` |
| `T^` | `rc<T>` |
| `const T^` | `constRc<T>` |
| `T~` | `weak<T>` |
| `T*?` / `const T*?` | `Optional<ptr<T>>` / `Optional<constPtr<T>>` |
| `T^?` | `Optional<rc<T>>` |

```ts
function mover(p: Punto&, dx: number): void { p.x = p.x + dx; }
function leer(p: const Punto&): number { return p.x + p.y; }
function crear(x: number): Punto* { return new Punto(x, 0); }
```

- Se puede usar en cualquier tipo: parámetros, retornos, variables y
  argumentos de tipo (`Map<string, Foo&>` → `Map<string, ref<Foo>>`).
- Se combinan de dentro afuera: `Foo[]&` → `ref<Foo[]>`, `Foo*&` →
  `ref<ptr<Foo>>`.
- Un `&` seguido de otro tipo sigue siendo una intersección (`A & B`), y un `*`
  seguido de un operando sigue siendo una multiplicación (`x as number * 2`).
- `const` sin `&` ni `*` (`const string`) es un error del parser.
- Las reglas de la tabla no cambian: `Foo&` sigue siendo solo para
  parámetros, igual que `ref<Foo>`.
- `T*` es `ptr<T>`, es decir, ownership (`std::unique_ptr<T>`), no un puntero
  crudo de C++.

## Reglas (verificadas contra `src/semantic/type-checker.ts`)

### 1. `T` significa copia

El dialecto **no aplica lowering implícito** a `const T&`. Pasar `T` copia.
Esto es V22; antes de V22 el compilador optimizaba a `const T&` y esa
optimización se eliminó para que la semántica sea explícita.

```ets
function foo(value: User): void {
    value.name = "changed";  // copia local
}
let user: User = new User("original");
foo(user);
print(user.name);  // "original" — la copia no afecta al caller
```

### 2. `ref<T>` y `constRef<T>` son SOLO préstamos (no owners)

`ref<T>` modela una referencia C++ mutable (`T&`). `constRef<T>` modela
`const T&`. **No se pueden almacenar**:

```ets
class Holder {
    data: ref<Data> = ...;  // E4203: borrowed references cannot be stored
}
```

**No se pueden usar como type arguments**:

```ets
let arr: Array<ref<Data>> = [];  // E4205
```

**No se pueden devolver**:

```ets
function get(): ref<Data> { ... }  // E42xx: borrowed references cannot be returned
```

La razón es de diseño, no una carencia: el dialecto no tiene lifetimes.
Los préstamos son válidos solo dentro del scope de la llamada donde se
reciben. Si un objeto tiene que vivir más que la función que lo creó, se
devuelve por valor o se transfiere su propiedad con `move` a su nuevo dueño
(p. ej. el padre), que lo libera por RAII cuando deja de existir.

### 3. `ptr<T>` y `constPtr<T>` son ownership explícito (V22)

`ptr<T>` se compila a `std::unique_ptr<T>`. Es la forma preferida para
ownership dinámico. El type-checker hace `make_unique<T>(...)` implícito
cuando el destino es `ptr<T>`.

```ets
class Holder {
    data: ptr<Data> = new Data();  // ownership exclusivo
}
let h: Holder = new Holder();
let d: ptr<Data> = h.data;       // move out
```

`constPtr<T>` es `std::unique_ptr<const T>` — posees el objeto pero no
puedes mutarlo a través de este puntero.

### 4. `Rc<T>` está deprecado (E4404)

```ets
let r: Rc<User> = new User();  // WARNING: E4404: 'Rc<T>' is deprecated.
                                //          Use 'ptr<T>' for unique ownership or
                                //          'weak<T>' for shared ownership.
```

El mensaje sugiere `weak<T>` para shared ownership, pero **`weak<T>` aún
no está implementado** (no aparece en el type-checker). La migración
real es a `ptr<T>`.

### 4b. `rc<T>`: propiedad compartida (#243)

```ts
class Nodo { valor: number = 0; }
const a: Nodo^ = new Nodo();      // rc<Nodo>: std::make_shared
const b: Nodo^ = a;               // comparte: el contador sube, no hay copia
b.valor = 5;                      // a.valor también es 5 (como shared_ptr)
const lector: const Nodo^ = a;    // constRc<Nodo>: no se puede escribir
function crecer(n: Nodo&): void { n.valor = n.valor + 1; }
crecer(a);                        // presta el objeto apuntado
```

- Un `rc<T>` solo se crea con `new` (o copiando otro `rc<T>`); un `T` por
  valor no se convierte solo en un `rc<T>`.
- `rc<T>` → `constRc<T>` sí; al revés no.
- Se guarda en campos, arrays y Maps, y se copia sin `move`.
- El objeto se libera con el último `rc` (como tarde, al salir de la función
  donde quedó el último temporal). Para romper ciclos: `weak<T>`.

### 4c. `weak<T>`: referencia débil (#244)

```ts
class Padre { hijos: Hijo[] = []; }
class Hijo { padre: Padre~; constructor(p: Padre~) { this.padre = p; } }
const p: Padre^ = new Padre();
p.hijos.push(new Hijo(p));          // el hijo no mantiene vivo al padre
const arriba = p.hijos[0].padre.deref();   // rc<Padre> | undefined
if (arriba !== undefined) print(arriba.hijos.length);
```

- Un `weak<T>` solo se crea desde un `rc<T>` y no da acceso directo al objeto:
  `deref()` lo sube a `rc<T>` si sigue vivo.

### 4e. Punteros que pueden estar vacíos: `T*?` y `take()` (#246)

Un `ptr<T>` o un `rc<T>` nunca está vacío. El vacío se escribe con `Optional`
y su uso se comprueba como el de cualquier `T | undefined`:

```ts
class Nodo { valor: number = 0; izq: Nodo*? = undefined; }
let raiz: Nodo* = new Nodo();
raiz.izq = new Nodo();
print(raiz.izq?.valor ?? 0);
const hijo = raiz.izq.take();     // hijo: Nodo*?; raiz.izq queda vacío
if (hijo !== undefined) print(hijo.valor);
```

- `o.take()` devuelve el contenido de cualquier `Optional` y lo deja vacío
  (cuenta como modificación de `o`).
- `move(obj.campo)` de un `ptr<T>` sigue permitido: el checker impide leer el
  campo movido hasta que se le vuelve a asignar.

### 4d. `WeakRef`, `WeakMap` y `WeakSet` (#239)

Los de TypeScript, sobre `rc`/`weak` (no hay GC):

```ts
class Clave { id: number = 0; }
const cache = new WeakMap<Clave, string>();   // claves rc<Clave>
const vistos = new WeakSet<Clave>();
const k: Clave^ = new Clave();
cache.set(k, "datos"); vistos.add(k);
const d: WeakRef<Clave> = new WeakRef(k);     // WeakRef<T> es weak<T>
```

- La clave tiene que ser una clase y se pasa como `rc<K>`; la colección guarda
  un `weak<K>`, así que no mantiene vivo el objeto.
- Las entradas de objetos liberados se limpian de forma perezosa, en cada
  operación. Como en JavaScript, no se recorren ni tienen `size`.
- `set` devuelve `void` (en TypeScript devuelve la colección).

### 5. `Unq<T>`, `Mut<T>`, `MutRef<T>` son legacy pre-V22

Aceptados por el type-checker (línea ~1360) sin error de deprecation,
pero semánticamente equivalentes a `ptr<T>`, `ref<T>`, `constRef<T>`.
**Evitar en código nuevo**.

## Errores específicos del modelo de memoria

| Código | Significado | Cuándo |
|---|---|---|
| E42xx | `ref<T>`/`constRef<T>` en posición de retorno | Type-checker |
| E4203 | `ref<T>`/`constRef<T>` en class field | Type-checker |
| E4205 | `ref<T>`/`constRef<T>` como type argument | Type-checker |
| E4404 | `Rc<T>` deprecado | Type-checker (warning) |

## Límites y trabajo futuro

- **Sin lifetimes, por diseño**: no habrá parámetros de lifetime (`<'a>`)
  ni análisis de lifetimes entre funciones, y `ref<T>`/`constRef<T>` no se
  podrán devolver ni guardar en campos. El checker detecta conflictos de
  aliasing y aplica non-lexical lifetimes conservadores dentro de la función;
  lo que deba vivir más se mueve a su nuevo dueño. Ver la tabla de rechazos
  de [`LIMITATIONS.md`](../LIMITATIONS.md).
- **Runtime nativo**: el modelo del lenguaje no elimina los riesgos de vida
  útil de handles y corutinas descritos en [`MEMORY-AUDIT.md`](./MEMORY-AUDIT.md).

## Verificación

```bash
# Para verificar cualquier regla de este doc:
grep -n "ref\\|constRef\\|ptr\\|constPtr\\|Rc\\|Unq\\|Mut\\|weak" \
  src/semantic/type-checker.ts
```

Si la regla cambió, este doc debe actualizarse.
