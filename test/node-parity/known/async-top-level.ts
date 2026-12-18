async function main(): Promise<void> { console.log("a"); await Promise.resolve(0); console.log("b"); }
main();
console.log("sync");
