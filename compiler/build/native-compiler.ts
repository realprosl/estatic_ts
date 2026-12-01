// El compilador ETS de este checkout (compiler/driver/main.ts), construido con la
// semilla (ESTATIC_SEED). Se reutiliza mientras no cambien sus fuentes.
import {existsSync,readFileSync,readdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {join} from "node:path";
import {root} from "../root.ts";
import {buildLoader} from "../modules/build.ts";
export async function buildNativeCompiler(directory=join(root,"build/compiler/etsc")):Promise<string> {
 if(process.env.ESTATIC_NATIVE_COMPILER)return process.env.ESTATIC_NATIVE_COMPILER;
 const hash=createHash("sha256").update(root).update(process.env.CXX??"g++").update(process.env.ESTATIC_SEED??"");
 for(const folder of ["compiler","runtime"])for(const file of readdirSync(join(root,folder),{recursive:true}).map(String).filter(file=>/\.(ts|hpp|cpp)$/.test(file)&&!file.endsWith(".test.ts")).sort())hash.update(folder+"/"+file).update(readFileSync(join(root,folder,file)));
 const identity=hash.digest("hex"),binary=join(directory,"modules-demo"),stamp=join(directory,"compiler.sha256");
 if(existsSync(binary)&&existsSync(stamp)&&readFileSync(stamp,"utf8")===identity)return binary;
 const built=await buildLoader(directory,"compiler/driver/main.ts",true);
 writeFileSync(stamp,identity);return built;
}
