const xs = [3, 9, 2]; const vacia: number[] = [];
console.log(Math.max(...xs), Math.min(...xs), Math.max(0, ...xs, 30), Math.min(0, ...xs, 3), Math.max(...vacia), Math.min(...vacia), Math.max(...vacia, ...xs, ...vacia));
console.log(Math.max(1, 2, 3), Math.min(4, 2, 3, -1), Math.max(5), Math.min(5), Math.max(), Math.min(), Math.max(1, 2));
console.log(Math.max(1, Number("x"), 3), Math.min(...[1, Number("x")]), 1 / Math.max(-0, 0, -0), 1 / Math.min(0, -0, 0), 1 / Math.max(-0, 0), 1 / Math.min(0, -0), Math.max(Number("x"), 1), Math.min(1, Number("x")));
class C { xs = [1, 7]; mayor(): number { return Math.max(...this.xs); } mapa(): number { return Math.max(...this.xs.map((x) => x * 2)); } }
console.log(new C().mayor(), new C().mapa(), Math.max(...new C().xs, 100));
let i = 0; const sig = (): number => ++i; console.log(Math.max(sig(), sig(), sig()), i);
const largas = ["a", "bbb", "cc"]; console.log(Math.max(...largas.map((l) => l.length)));
