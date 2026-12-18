async function f(): Promise<number> { return 1; }
f().then((n: number): void => { console.log(n); });
