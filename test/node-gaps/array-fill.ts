const a = new Array<number>(3).fill(0); a[1] = 5; console.log(a, new Array(2).fill("x").join("-"), Array(4).fill(true).length);
const tabla: number[][] = Array(2).fill(0).map(() => new Array(2).fill(1)); tabla[0][0] = 9; console.log(tabla, "=".repeat(3) + new Array(3).fill("ab").map((s, i) => s + i).join(""));
const largo = 4; console.log(Array.from({ length: largo }, (_, i) => i * 2), Array.from({ length: 2 }, () => "z").join(""), Array.from({ length: 3 }, (_, i) => ({ i })).map((o) => o.i).length);
