type Kind = "a" | "b"; interface P { sku: string; kind: Kind; price: number; on: boolean }
const p: P = { sku: "x1", kind: "b", price: 2.5, on: true };
console.log([p.sku, p.kind, p.price].join(";"), [p.kind, p.sku].join("-"), [1, "dos", p.on].join(","));
console.log([1, "2", 3].map((x) => typeof x).join(" "), ["a", 1].length, [p.price, p.sku].includes("x1"));
