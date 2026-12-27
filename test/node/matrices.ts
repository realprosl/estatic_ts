type Vec = readonly number[];
class Matrix {
  private constructor(readonly rows: number, readonly cols: number, private readonly data: Float64Array) {}
  static of(rows: number[][]): Matrix {
    const m = Matrix.zeros(rows.length, rows[0].length);
    rows.forEach((r, i) => r.forEach((v, j) => m.set(i, j, v)));
    return m;
  }
  static zeros(r: number, c: number) { return new Matrix(r, c, new Float64Array(r * c)); }
  static identity(n: number) { const m = Matrix.zeros(n, n); for (let i = 0; i < n; i++) m.set(i, i, 1); return m; }
  at(i: number, j: number): number { return this.data[i * this.cols + j]; }
  set(i: number, j: number, v: number): void { this.data[i * this.cols + j] = v; }
  mul(o: Matrix): Matrix {
    if (this.cols !== o.rows) throw new RangeError(`${this.rows}x${this.cols} por ${o.rows}x${o.cols}`);
    const out = Matrix.zeros(this.rows, o.cols);
    for (let i = 0; i < this.rows; i++)
      for (let j = 0; j < o.cols; j++) {
        let s = 0;
        for (let k = 0; k < this.cols; k++) s += this.at(i, k) * o.at(k, j);
        out.set(i, j, s);
      }
    return out;
  }
  transpose(): Matrix { return Matrix.of(Array.from({ length: this.cols }, (_, j) => Array.from({ length: this.rows }, (_, i) => this.at(i, j)))); }
  toArray(): number[][] { return Array.from({ length: this.rows }, (_, i) => Array.from(this.data.slice(i * this.cols, (i + 1) * this.cols))); }
  toString() { return this.toArray().map((r) => r.map((n) => n.toFixed(1).padStart(6)).join("")).join("\n"); }
}
const a = Matrix.of([[1, 2], [3, 4], [5, 6]]);
console.log(a.transpose().toArray());
console.log(`${a.mul(Matrix.identity(2))}`);
console.log(String(a.mul(a.transpose())));
try { a.mul(a); } catch (e) { console.log((e as Error).name, (e as Error).message); }
const dot = (x: Vec, y: Vec) => x.reduce((s, v, i) => s + v * y[i], 0);
console.log(dot([1, 2, 3], [4, 5, 6]), [[1, 2], [3]].flat(), [1, 2].flatMap((x) => [x, x * 10]), Math.hypot(3, 4));
const grid = Array.from({ length: 3 }, () => new Array<number>(3).fill(0));
grid[1][1]++; grid[0][2] += 5; [grid[0][0], grid[2][2]] = [7, 8];
console.log(grid, Math.sign(-3), Math.trunc(-4.7), Math.cbrt(27), Math.log2(8), Number.isInteger(5.0), Number.MAX_SAFE_INTEGER, (255).toString(16), (5).toString(2).padStart(8, "0"));
