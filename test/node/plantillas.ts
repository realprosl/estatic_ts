type Context = Record<string, string | number | boolean | string[]>;
const filters: Record<string, (s: string) => string> = {
  upper: (s) => s.toUpperCase(),
  capitalize: (s) => s.charAt(0).toUpperCase() + s.slice(1),
  reverse: (s) => s.split("").reverse().join(""),
};
const escapeMap: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => escapeMap[c]);
export function render(tpl: string, ctx: Context): string {
  tpl = tpl.replace(/\{\{#each (\w+)\}\}([\s\S]*?)\{\{\/each\}\}/g, (_m, key: string, body: string) => {
    const list = ctx[key];
    return Array.isArray(list) ? list.map((item, i) => render(body, { ...ctx, this: item, index: i })).join("") : "";
  });
  tpl = tpl.replace(/\{\{#if (\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (_m, key, body) => (ctx[key] ? body : ""));
  return tpl.replace(/\{\{\s*(\w+)(?:\s*\|\s*(\w+))?\s*\}\}/g, (_m, key: string, filter?: string) => {
    const raw = ctx[key] ?? "";
    let out = escapeHtml(Array.isArray(raw) ? raw.join(",") : String(raw));
    if (filter && filters[filter]) out = filters[filter](out);
    return out;
  });
}
const tpl = `<h1>{{ title | upper }}</h1>
{{#if admin}}<b>admin</b>{{/if}}<ul>{{#each items}}<li>{{index}}: {{this | capitalize}}</li>{{/each}}</ul>`;
console.log(render(tpl, { title: "a < b", admin: true, items: ["uno", "dos"] }));
console.log(render("[{{nada}}] {{n}}", { n: 3 }));
const tag = (strings: TemplateStringsArray, ...vals: (string | number)[]) => strings.reduce((acc, s, i) => acc + s + (i < vals.length ? `<${vals[i]}>` : ""), "");
console.log(tag`hola ${"x"} y ${2}!`);
console.log("a-b-c".replaceAll("-", "+"), "abc".at(-1), "z".codePointAt(0), String.fromCharCode(72, 105), "x".concat("y", "z"), "a\tb".includes("\t"));
