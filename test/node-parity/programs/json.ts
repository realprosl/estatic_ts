import JSON from "estatic:json";
interface Item { id: number; name: string; tags: string[]; ok: boolean; }
const item: Item = { id: 1, name: "á \"x\"\n", tags: ["a", "b"], ok: true };
console.log(JSON.stringify(item)); console.log(JSON.stringify([1, 2.5, 3])); console.log(JSON.stringify("t\u0001"));
