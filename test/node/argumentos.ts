interface Options { verbose: boolean; out: string; files: string[] }
function parseArgs(argv: string[]): Options {
  const opts: Options = { verbose: false, out: "out.txt", files: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) { case "-v": case "--verbose": opts.verbose = true; break; case "-o": opts.out = argv[++i]; break; default: if (arg.startsWith("-")) throw new Error(`opción desconocida: ${arg}`); opts.files.push(arg); }
  }
  return opts;
}
console.log(parseArgs(["-v", "a.ts", "-o", "x.js", "b.ts"]));
try { parseArgs(["--nada"]); } catch (err) { console.error("no se ve"); console.log(err instanceof Error ? err.message : String(err)); }
const { files, ...rest } = parseArgs(["c"]); console.log(files, rest, Object.keys(rest));
