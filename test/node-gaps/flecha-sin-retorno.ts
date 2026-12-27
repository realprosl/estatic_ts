const f = (c: boolean) => { if (c) return 5; }; console.log(f(true), f(false));
const g = (x: number) => { if (x > 1) return { a: x }; else if (x < 0) return; }; console.log(g(2), g(1), [1, 5].map((v) => { if (v > 3) return "grande"; }));
