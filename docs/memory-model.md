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
| `E4210` | closure con captura por referencia que escapa |
| `E4300` | escritura en algo de solo lectura |

`etsc --explain <código>` amplía cada uno. `Rc<T>`, `Unq<T>` y `Mut<T>` ya no
existen.
