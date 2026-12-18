// arrow-context — retorno de una arrow según su contexto (#506) y literales en constRef<u8> (#507).
interface Item { title: string; align?: string; }
interface Props { items: Item[]; }

function run(f: (n: number) => Props): string { return f(2).items.map((i: Item): string => i.title).join("+"); }
function text(f: () => string | undefined): string { return f() ?? "nada"; }
function small(x: constRef<u8>, y: constRef<i16>, z: constRef<f32>): string { return `${x} ${y} ${z}`; }

print(run((n: number) => ({ items: [{ title: `n${n}` }, { title: "b", align: "r" }] })));
print(run((n: number) => { if (n > 5) { return { items: [] }; } return { items: [{ title: "bloque" }] }; }));
print(text(() => "a") + text(() => undefined));
const names: string[] = ["x", "y"];
const items: Item[] = names.map((s: string) => ({ title: s }));
print(items[1].title);
print(small(200, -300, -1.5));
