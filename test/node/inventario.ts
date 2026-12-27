import * as fs from "fs";
import * as path from "path";
import * as os from "os";
type Kind = "food" | "tool";
interface Product { sku: string; kind: Kind; price: number; stock?: number }
const products: Product[] = [{ sku: "a1", kind: "food", price: 2.5, stock: 3 }, { sku: "b2", kind: "tool", price: 10 }, { sku: "c3", kind: "food", price: 1 }];
const byKind = products.reduce((acc, p) => { (acc[p.kind] ??= []).push(p); return acc; }, {} as Record<string, Product[]>);
for (const [kind, list] of Object.entries(byKind)) console.log(kind, list.map((p) => p.sku).join(","), list.reduce((s, p) => s + p.price * (p.stock ?? 1), 0).toFixed(2));
const file = path.join(os.tmpdir(), `inv-${process.pid}.csv`);
fs.writeFileSync(file, products.map((p) => [p.sku, p.kind, p.price].join(";")).join("\n"));
const rows = fs.readFileSync(file, "utf-8").split("\n").map((l) => l.split(";"));
console.log(rows.length, rows[1][0], Number(rows[1][2]) + 1);
fs.unlinkSync(file); console.log(fs.existsSync(file));
products.sort((a, b) => b.price - a.price || a.sku.localeCompare(b.sku)); console.log(products.map(({ sku }) => sku));
