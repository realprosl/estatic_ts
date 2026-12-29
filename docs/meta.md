# Metaprogramación en compilación (`estatic:meta`)

`estatic:meta` ofrece introspección **100 % en tiempo de compilación** sin reflexión en ejecución ni metadatos adicionales en el binario final: cada llamada se sustituye por constantes literales o código desenrollado antes de generar C++.

```ts
import {
  nameof,
  typeName,
  funcInfo,
  paramNames,
  currentFunction,
  currentParams,
  callerName,
  callerLine,
  argText,
  fieldNames,
  forEachField,
  FuncInfo,
  ParamInfo,
} from "estatic:meta";
```

## Principios

- **Solo por import**: nada de `estatic:meta` es global.
- **Sin coste en ejecución**: el compilador pliega las llamadas a constantes o desenrolla `forEachField` directamente en IR.
- **Errores en compilación**: si una información no se conoce estáticamente, se informa un error `META_*` (nunca una cadena vacía silenciosa).
- **Nombres fuente**: se devuelven los nombres escritos en el código fuente, no nombres mangled de C++.

## 1. `nameof` (y alias `fn.name`)

Devuelve el nombre fuente de una variable, función, campo (solo el último segmento) o tipo. El argumento **no se evalúa ni se mueve**.

```ts
class User {
  email: string;
  constructor(email: string) { this.email = email; }
}
function sumar(a: number, b: number): number { return a + b; }

const total = sumar(1, 2);
const u = new User("a@b.com");

print(nameof(total));   // total
print(nameof(sumar));   // sumar
print(sumar.name);      // sumar (alias estilo TypeScript)
print(nameof(u.email)); // email
print(nameof<User>());  // User
```

Expresiones arbitrarias como `nameof(1 + 2)` o `nameof(sumar(1, 2))` producen `META_NAMEOF_INVALID`.

## 2. `typeName`

Devuelve el nombre legible del tipo de una expresión o de un parámetro de tipo. Dentro de funciones genéricas se resuelve para cada instanciación concreta.

```ts
const xs: number[] = [1, 2];
print(typeName(xs)); // number[]

function describe<T>(value: T): string {
  return typeName<T>();
}
print(describe("hola")); // string
print(describe(42));     // number
```

## 3. `funcInfo` y `paramNames`

Inspeccionan la firma estática de una función, método (`Clase.prototype.metodo`), método estático (`Clase.metodo`) o constructor (`Clase.constructor`):

```ts
function crear(name: string, age: number = 0): User {
  return new User(name);
}

const info: FuncInfo = funcInfo(crear);
print(info.name);                 // crear
print(info.returnType);           // User
print(info.params[1].hasDefault); // true
print(paramNames(crear));         // [ 'name', 'age' ]

print(paramNames(Repo.prototype.save));
print(paramNames(User.constructor));
```

Para funciones sobrecargadas, indica la firma deseada como argumento de tipo:

```ts
const info = funcInfo<(a: string) => void>(sobrecargada);
```

Pasar un parámetro o valor dinámico produce `META_FUNCTION_NOT_STATIC`; omitir la firma en una sobrecarga produce `META_AMBIGUOUS_OVERLOAD`.

## 4. Contexto actual: `currentFunction` y `currentParams`

```ts
function login(user: string, retries: number): void {
  print(currentFunction()); // login
  print(currentParams());   // [ 'user', 'retries' ]
}
```

Dentro de una arrow asignada a una variable (`const f = () => currentFunction()`), devuelve el nombre de la variable (`"f"`). Dentro de una arrow anónima, devuelve el nombre de la función con nombre que la contiene (o `"<module>"` en el ámbito raíz).

## 5. Punto de llamada: `callerName`, `callerLine` y `argText`

Usados como **valor por defecto de un parámetro**, se evalúan en cada punto de llamada:

```ts
function log(msg: string, from: string = callerName(), line: number = callerLine()): void {
  print(`${from}:${line} ${msg}`);
}

function check(cond: boolean, text: string = argText(cond)): void {
  if (!cond) print("fallo: " + text);
}

const x = -1;
check(x > 0); // fallo: x > 0
```

Usarlos fuera de un valor por defecto produce `META_CALLER_DEFAULT_ONLY` o `META_ARGTEXT_INVALID`.

## 6. Campos de clases e interfaces: `fieldNames` y `forEachField`

```ts
class Point {
  x: number;
  y: number;
  private secret: number = 9;
  constructor(x: number, y: number) { this.x = x; this.y = y; }
}

print(fieldNames<Point>()); // [ 'x', 'y' ] (desde fuera solo campos públicos)

const p = new Point(1, 2);
forEachField(p, (name, value) => print(`${name}=${value}`)); // x=1  y=2
```

- `forEachField` se **desenrolla al compilar**: el checker tipa una copia del cuerpo por cada campo con el **tipo real** de `value` (soporta campos heterogéneos de distintos tipos).
- Respeta la visibilidad (`public` / `protected` / `private`) según el punto de llamada.
- `value` se lee sin mover el objeto ni sus campos.

## 7. Metadatos ricos, `enumValues`, `hasField` e `isSameType`

```ts
import { fieldsOf, methodsOf, enumValues, hasField, isSameType } from "estatic:meta";

const campos = fieldsOf<Usuario>();   // FieldInfo[] (name, type, optional, isReadonly, visibility, hasDefault)
const metodos = methodsOf<Usuario>(); // MethodInfo[] (name, returnType, paramCount, isAsync, isStatic, visibility)
const colores = enumValues<Color>();  // string[] (miembros de enum o tags de union)
const tieneId: boolean = hasField<Usuario>("id");
const esNum: boolean = isSameType<T, number>(); // resuelto en cada instancia genérica
```

## 8. Aserciones, diagnósticos y recursos en compilación

```ts
import { staticAssert, compileError, compileWarning, embedText, embedBytes, buildEnv } from "estatic:meta";

staticAssert(hasField<Usuario>("id"), "Usuario debe tener id");
compileWarning("API experimental");
const plantilla: string = embedText("./plantilla.html"); // incrustado en el binario + invalida caché si cambia
const cabecera: number[] = embedBytes("./datos.bin");    // bytes 0..255 incrustados (soporta NUL y binarios)
const version: string = buildEnv("APP_VERSION", "dev");  // leído en compilación (invalida caché si cambia)
```

## 9. Integración con `comptime` y `@etsgen`

Todos los intrínsecos están soportados en el evaluador `comptime` y en generadores `@etsgen`:

```ts
const aridad: number = comptime((): number => paramNames(sumar).length); // 2
```

## Ramas condicionales en compilación: `if comptime (...)`

`if comptime (condición) { ... } else { ... }` evalúa la condición en tiempo de compilación y **solo tipa y compila la rama viva** (similar a `if constexpr` en C++ o `comptime if` en Zig). La rama descartada no genera código ni dispara errores como `compileError(...)`:

```ts
import { hasField, isSameType, compileError } from "estatic:meta";

class Config { host: string; puerto: number; constructor(h: string, p: number) { this.host = h; this.puerto = p; } }

if comptime (hasField<Config>("puerto")) {
  print("tiene puerto");
} else {
  compileError("Config necesita puerto");
}

function etiqueta<T>(): string {
  if comptime (isSameType<T, number>()) { return "num"; }
  else { return "otro"; }
}
```

## Derivación automática de métodos: `@derive(...)`

`@derive(Debug, Eq, Clone, Json, Hash)` (o `@derive("Debug", "Eq")`) genera automáticamente métodos estándar sobre una `class` en tiempo de compilación (incluyendo campos heredados del mismo módulo), respetando cualquier método que el usuario ya haya definido manualmente:

- `Debug` → `toString(): string` (`"Clase { campo1: ..., campo2: ... }"`)
- `Eq` → `equals(other: Clase): boolean` (comparación campo a campo; delega en `.equals(...)` para clases anidadas del mismo módulo y soporta campos opcionales `T | undefined`)
- `Clone` → `clone(): Clase` (construye una copia con los mismos campos)
- `Json` → `toJson(): string` (serialización JSON con escape de comillas y barras, composición directa con `.toJson()` en clases anidadas y `null` para campos opcionales `undefined`)
- `Hash` → `hash(): number` (hash FNV-1a de 32 bits determinista sobre los campos)

Con `etsc --dump-etsgen` también se vuelcan los métodos generados por `@derive`.

## Diagnósticos `META_*`, `COMPTIME_IF_*` y `DERIVE_*`

| Código | Cuándo se produce |
| --- | --- |
| `META_NAMEOF_INVALID` | `nameof` recibe una expresión que no es identificador, acceso a campo ni tipo |
| `META_TYPE_REQUIRED` | Falta el argumento de tipo `<T>` (o expresión) en `nameof`, `typeName`, `fieldNames` o `isSameType` |
| `META_FUNCTION_NOT_STATIC` | `funcInfo`/`paramNames` recibe un parámetro, variable dinámica o expresión no estática |
| `META_AMBIGUOUS_OVERLOAD` | `funcInfo`/`paramNames` sobre una función sobrecargada sin `<Firma>` única |
| `META_CALLER_DEFAULT_ONLY` | `callerName()` o `callerLine()` usado fuera de un valor por defecto de parámetro |
| `META_ARGTEXT_INVALID` | `argText(...)` fuera de un valor por defecto o sin nombrar otro parámetro de la función |
| `META_FIELD_TARGET_INVALID` | `fieldNames<T>()`, `fieldsOf<T>()`, `methodsOf<T>()`, `hasField<T>()` o `forEachField(...)` sobre un tipo no válido |
| `META_ENUM_TARGET_INVALID` | `enumValues<E>()` sobre un tipo que no es `enum` ni `union` |
| `META_STATIC_ASSERT` | `staticAssert(cond, msg)` con condición falsa o no evaluable en compilación |
| `META_COMPILE_ERROR` | Error explícito emitido por `compileError(msg)` |
| `META_COMPILE_WARNING` | Aviso explícito emitido por `compileWarning(msg)` |
| `META_EMBED_INVALID` / `META_EMBED_NOT_FOUND` | Ruta no literal o archivo inexistente en `embedText(path)` o `embedBytes(path)` |
| `META_BUILD_ENV_INVALID` | Nombre o respaldo no literal en `buildEnv(name, fallback?)` |
| `COMPTIME_IF_NONCONST` | `if comptime (...)` recibe una condición que no es constante ni genérica |
| `DERIVE_UNKNOWN` / `DERIVE_INVALID` / `DERIVE_CLONE_CTOR` | Trait desconocido, argumento inválido o constructor incompatible en `@derive(...)` |

