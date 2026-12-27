export class Acc { items: string[] = []; total: number = 0; add(s: string): void { this.items.push(s); this.total += s.length; } first(): string { return this.items[0]; } all(): string[] { return this.items; } }
export function doubleAll(xs: number[]): number[] { const out: number[] = []; for (const x of xs) out.push(x * 2); return out; }
export interface Shape { side: number; area(): number; }
export function sumArea(ss: Shape[]): number { let t = 0; for (let i = 0; i < ss.length; i++) t += ss[i].area(); return t; }
export function one(s: Shape): number { return s.area() + s.side; }
export function each<T>(xs: T[], f: (x: T) => void): void { for (let i = 0; i < xs.length; i++) f(xs[i]); }
export function build(f: (xs: number[]) => number): number { return f([1, 2, 3]); }
export interface Point { x: number; y: number; }
export function origin(): Point { return { x: 0, y: 0 }; }
export function norm(p: Point): number { return p.x * p.x + p.y * p.y; }
export class Box<T> { value: T; constructor(value: T) { this.value = value; } get(): T { return this.value; } set(v: T): void { this.value = v; } }
export function table(): Map<string, number[]> { const m = new Map<string, number[]>(); m.set("a", [1]); return m; }
