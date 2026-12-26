// node:path, node:os y node:url.
import path, { join, posix } from "node:path"; import * as os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)); console.log(path.isAbsolute(here), path.basename(fileURLToPath(import.meta.url)).length > 0);
console.log(join("a", "..", "b", "./c"), path.resolve("/a", "b", "../c"), path.relative("/a/b/c", "/a/d"), path.extname("x.tar.gz"), path.basename("/x/y.ts", ".ts"), path.dirname("/x/y.ts"), path.sep, path.delimiter, posix.join("p", "q"));
console.log(path.format({ dir: "/a", name: "b", ext: ".c" }), path.format({ root: "/", base: "z" }), path.format({ dir: "/a", name: "b", ext: "c" }), path.parse("/x/y.tar.gz").name, path.normalize("/a//b/../c/"));
console.log(pathToFileURL("/a b/ñ#?%.txt").href, fileURLToPath("file:///a%20b/%C3%B1.txt"));
try { fileURLToPath("http://x/y"); } catch (e: any) { console.log(e.code, e.message, e.name); }
console.log(os.EOL === "\n", os.type(), os.platform(), os.arch(), os.release(), os.hostname(), os.homedir(), os.tmpdir(), os.userInfo().username, os.userInfo().homedir, os.availableParallelism(), os.totalmem(), os.endianness(), os.uptime() > 0, os.loadavg().length, os.freemem() > 0);
