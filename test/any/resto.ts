const d: any = { a: 1 }; const same = d; same.b = 2; console.log(d, d === same); const { a, ...rest } = d; console.log(a, rest);
