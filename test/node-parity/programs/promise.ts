async function doble(n: number): Promise<number> { await Promise.resolve(0); return n * 2; }
async function main(): Promise<void> {
  console.log("a"); const t: Promise<number> = doble(2); console.log("b"); console.log(await t);
  const all: number[] = await Promise.all([doble(1), doble(2), doble(3)]); console.log(all.join(","));
  console.log(await Promise.race([doble(5)]));
  console.log("fin");
}
setTimeout((): void => { console.log("timer 2"); }, 20); setTimeout((): void => { console.log("timer 1"); }, 1);
main();
