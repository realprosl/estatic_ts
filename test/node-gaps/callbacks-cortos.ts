const xs = [3, 1, 2]; let n = 0;
console.log(xs.map(() => 7), xs.filter(() => true).length, xs.some(() => false), xs.every(() => true), xs.find(() => true), xs.findIndex(() => true));
xs.forEach(() => { n++; }); console.log(n, xs.reduce((a) => a + 1, 0), xs.flatMap(() => [1, 2]).length); const ys = xs.map(() => ({ v: 1 })); ys[0].v = 2; console.log(ys[1].v);
const m = new Map<string, number>([["a", 1], ["b", 2]]); let k = 0; m.forEach(() => { k++; }); new Set([1, 2, 3]).forEach(() => { k++; }); console.log(k, Array.from({ length: 3 }, () => "x").join(""));
xs.sort(() => 0); console.log(xs.length);
