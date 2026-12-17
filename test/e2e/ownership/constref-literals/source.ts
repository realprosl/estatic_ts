// constref-literals — literales, ternarios y valores por defecto prestados a un constRef<T> (#503).
interface Item { title: string; align?: string; }
interface Props { items: Item[]; }

function first(xs: constRef<Item[]>): string { return xs.length == 0 ? "-" : xs[0].title; }
// Reenviar un préstamo no cambia cómo se tipan los literales del resto del programa.
function forward(xs: constRef<Item[]>): string { return first(xs); }
function props(p: constRef<Props>): string { return first(p.items); }
function fallback(xs: constRef<Item[]> = [{ title: "por defecto" }]): string { return first(xs); }
function append(xs: constRef<Item[]>, title: constRef<string>): Props { return { items: [...xs, { title: title }] }; }
function size<T>(xs: constRef<T[]>): number { return xs.length; }
function show(n: constRef<number>): string { return `<${n}>`; }
// `a` solo existe si la condición se cumple: no se puede prestar antes de mirarla.
function pick(a: Item[] | undefined, z: constRef<Item[]>): string { return first(a != undefined ? a : z); }

print(forward([{ title: "a" }, { title: "b", align: "r" }]));
print(first([]));
print(props({ items: [{ title: "c" }] }));
print(fallback());
print(append([{ title: "d" }], "e").items[1].title);
print(numberToString(size([1, 2, 3])));
print(show(7));
const x: Item[] = [{ title: "x" }];
const y: Item[] = [{ title: "y" }];
for (let i: number = 0; i < 3; i++) {
  print(first(i == 0 ? x : y) + first(i == 0 ? [{ title: "0" }] : i == 1 ? x : []));
}
print(pick(undefined, x) + pick(y, x));
const make = (): Props => { return { items: [{ title: "arrow" }] }; };
print(props(make()));
