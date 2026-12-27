const contador = (): (() => number) => { let n: number = 0; return (): number => { n++; return n; }; };
const k = contador(); k(); console.log(k());
