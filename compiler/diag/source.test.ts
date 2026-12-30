import {assertDiagnostic} from "./diagnostic-contract.ts";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { buildLoader } from "../modules/build.ts";
import { prepareParserTokens, lex, useLexer } from "../parser/template-tokens.ts";
import { transportTokens } from "../parser/token-transport.ts";
import { templateCases, invalidTemplateCases } from "../../test/fixtures/templates.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const directory = mkdtempSync(join(root, "build-frontend-test-"));
let binary = "", parserBinary = "";
type NativeResult = { file: string; parsed: boolean; success: boolean; tokens: any[]; ast: { root: number; nodes: any[]; diagnostics: any[] }; diagnostics: any[] };

before(async () => {
  // La cadena nativa completa frente a sus fases por separado (lexer nativo +
  // preparación de plantillas + parser aislado), todo construido con la semilla.
  binary = await buildLoader(join(directory, "frontend"), "compiler/diag/demo.ts", true);
  parserBinary = await buildLoader(join(directory, "parser"), "compiler/parser/demo.ts", true);
  useLexer(await buildLoader(join(directory, "lexer"), "compiler/lexer/demo.ts", true, "-O2"));
});
// Con la pila de 8 MiB el C++ que emite la semilla actual revienta antes del
// límite de anidamiento del parser (#430): se sube al máximo del sistema.
function run(executable: string, args: string[]): string {
  return execFileSync("sh", ["-c", 'ulimit -s "$(ulimit -H -s)" 2>/dev/null; exec "$0" "$@"', executable, ...args], { encoding: "utf8", timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
}
after(() => rmSync(directory,{recursive:true,force:true}));

function nativeMany(inputs: [string,string][]): NativeResult[] {
  // Un argumento de argv tiene como mucho 128 KiB: los fuentes largos van en trozos.
  const args=inputs.flatMap(([source,file]) => { if (source.length <= 30000) return [source,file]; const chunks: string[]=[]; for (let at=0; at<source.length; at+=30000) chunks.push(source.slice(at,at+30000)); return [`@chunks:${chunks.length}`,...chunks,file]; });
  const output=run(binary,args);
  return output.trim().split("\n").map(line => {const result=JSON.parse(line);result.diagnostics.forEach(assertDiagnostic);return result;});
}
function native(source:string,file="test.ets"): NativeResult { return nativeMany([[source,file]])[0]; }
function parity(source:string,file="test.ets"): NativeResult {
  const result=native(source,file), expected=prepareParserTokens(lex(source));
  assert.equal(result.file,file); assert.equal(result.parsed,true);
  assert.deepEqual(result.tokens,expected,"expanded tokens, decoded lexemes and all UTF-16 coordinates");
  let tokenArgs=transportTokens(expected);
  if (tokenArgs.reduce((n,s)=>n+s.length,0) > 500000) {
    const tokenFile=join(directory,"tokens");
    writeFileSync(tokenFile,tokenArgs.slice(1).map(record=>`${Buffer.byteLength(record,"utf8")}:${record}`).join(""));
    tokenArgs=["--tokens-file",tokenFile];
  }
  const isolated=JSON.parse(run(parserBinary,tokenArgs));
  assert.deepEqual(result.ast,isolated,"the native chain and isolated parser produce the exact same arena");
  // El frontend separa el código del catálogo ("E1004: ...") del mensaje; el parser aislado lo deja delante.
  assert.deepEqual(result.diagnostics.map(({file,phase,message,span}:any)=>({file,phase,message,span})),isolated.diagnostics.map(d=>({...d,file,message:d.message.replace(/^[A-Z][A-Z0-9_]*: /,"")})));
  assert.equal(result.success,result.diagnostics.length===0);
  return result;
}

const fixtures: [string,string][] = [
  ["empty",""], ["whitespace","\uFEFF \t\n\r\n"],
  ["statements","let x:number=1; x+=2; print(x);"],
  ["Unicode and CRLF",'const s="España 🙂 漢字";\r\nprint(s);'],
  ["headers and decorators",'@include("<vector>") @link("m") @first export @second function @third f():void;'],
  ["modules",'import run,{value as local} from "./missing"; import type {Shape as View} from "./types"; export {local as answer}; export * from "./other";'],
  ["classes and interfaces",'@tag interface I{@field value?:number; @native read():number;} class C{@field value:number=1; constructor(public name:string="guest",readonly id:number=1){} @method read():number{return this.value;}}'],
  ["generics and packs",'function log<Head,...Tail>(head:Head,...tail:Tail):void{print(head,tail);} log("a",1);'],
  ["destructuring",'const [first:number=1,second]=items; const {name:alias="guest",count:number=2}=source;'],
  ["enum union switch",'enum E{A=9007199254740992,B} union U<T> = Some(T) | None; switch(x){case E.A:print(1);break;default:break;}'],
  ["control flow",'for(let i:number=0;i<3;i+=1){if(i==1)continue;} for(const value of values){print(value);} while(ok){break;}'],
  ["types and arrows",'let f:(x:number)=>string=convert; const g=async (x:number)=>await load(x); let a:Map<string,Array<number>> = source;'],
  ["operators",'x=(1+2)*3; a?.items[0]; build(name:"x",...items); value as number; 1<<2;'],
  ["raw template escapes",'const s=`raw \\n \\${name}`;'],
  ["template empty parts",'`${a}${b}`; ``;'],
  ["template multiline comments",'const s=`🙂\r\n${1 /* } ` ${ */ + 2}\n${"España"}`;'],
];
for(const [name,source] of fixtures) test(`bootstrap frontend native parity: ${name}`,()=>{assert.deepEqual(parity(source).diagnostics,[]);});
for(const [name,source] of templateCases) test(`bootstrap frontend native template: ${name}`,()=>{assert.deepEqual(parity('const s='+source+'; const after=7;').diagnostics,[]);});
for(const [name,source,message] of invalidTemplateCases) test(`bootstrap frontend invalid template: ${name}`,()=>{
  const result=native(source,"broken.ets"); assert.equal(result.parsed,false);assert.equal(result.success,false);
  assert.deepEqual(result.ast,{root:-1,nodes:[],diagnostics:[]});
  assert.ok(result.diagnostics.some(d=>d.phase==="lexer"&&d.file==="broken.ets"&&d.message===message));
});
for(const source of ['let x=; const after=2;','class C{@tag} const after=2;','`${}`;','`${1+}`;','`${a b}`;','`${foo(}`;','`${({a:})}`;'])
  test(`bootstrap frontend parser diagnostics: ${source}`,()=>{const result=parity(source,"syntax.ets");assert.equal(result.parsed,true);assert.equal(result.success,false);assert.ok(result.diagnostics.every(d=>d.phase==="parser"));});
for(const source of ['const s="🙂"; #;','"unterminated','/* unterminated','`🙂\n${#}`;','`outer ${`España ${#}`}`;'])
  test(`bootstrap frontend lexical diagnostics retain file and stop before parsing: ${source}`,()=>{
    const result=native(source,"dir/lexical.ets");assert.equal(result.parsed,false);assert.equal(result.success,false);assert.equal(result.ast.root,-1);assert.deepEqual(result.ast.nodes,[]);
    assert.ok(result.diagnostics.length>0);assert.ok(result.diagnostics.every(d=>d.phase==="lexer"&&d.file==="dir/lexical.ets"));
    const dollar=source.lastIndexOf('#');
    if(dollar>=0) assert.ok(result.diagnostics.some(d=>d.span.start.offset===dollar&&d.span.end.offset===dollar+1));
  });
test("bootstrap frontend interpolation diagnostics have absolute UTF-16 lines and columns",()=>{
  const source='const s="🙂";\nconst t=`España\n${#}`;'; const result=native(source,"é/🙂.ets"); const offset=source.lastIndexOf('#');
  assert.deepEqual(result.diagnostics[0].span,{start:{offset,line:3,column:3},end:{offset:offset+1,line:3,column:4}});
});
test("bootstrap frontend calls are independent inside one native process",()=>{
  const sources:[string,string][]=[['#','bad.ets'],['const a=1;','a.ets'],['const b=;','b.ets'],['const c=`🙂 ${3}`;','c.ets']];
  const results=nativeMany(sources);assert.deepEqual(results.map(r=>[r.file,r.parsed,r.success]),[['bad.ets',false,false],['a.ets',true,true],['b.ets',true,false],['c.ets',true,true]]);
  for(let i=0;i<sources.length;i++)assert.deepEqual(results[i],native(...sources[i]));
});
test("bootstrap frontend preserves module syntax without resolving files or merging scopes",()=>{
  const results=nativeMany([['import {x as local} from "./not-on-disk"; export {local as x};','a.ets'],['export const x=2;','b.ets']]);
  assert.ok(results.every(r=>r.success));
  const imported=results[0].ast.nodes.find(n=>n.kind==="ImportDeclaration");assert.ok(imported.attributes.some(a=>a.name==="source"&&a.value==="./not-on-disk"));
  assert.ok(!results[0].ast.nodes.some(n=>n.kind==="VariableDeclaration"));
  assert.equal(results[1].ast.nodes.filter(n=>n.kind==="VariableDeclaration").length,1);
});
for(const file of ['compiler/lexer/lexer.ts','compiler/ast/ast-schema.ts','compiler/parser/parser.ts','compiler/diag/source.ts','compiler/diag/demo.ts'])
  test(`bootstrap frontend parses real source with exact token/AST parity: ${file}`,()=>{assert.deepEqual(parity(readFileSync(join(root,file),"utf8"),file).diagnostics,[]);});
test("bootstrap frontend graph integrates only the lexer, the parser and the source frontend, and leaves isolated phases independent",()=>{
  const imports=(file:string)=>[...readFileSync(join(root,file),"utf8").matchAll(/^import .* from "([^"]+)";/gm)].map(m=>m[1]).filter(m=>!m.startsWith("estatic:"));
  assert.deepEqual(imports("compiler/lexer/lexer.ts"),[]);assert.deepEqual(imports("compiler/ast/ast-schema.ts"),[]);
  assert.deepEqual(imports("compiler/diag/source.ts").sort(),["../lexer/index","../parser/index"]);
  const host=readFileSync(join(root,'compiler/diag/run.ts'),'utf8');assert.doesNotMatch(host,/src\/(?:lexer|parser)|template-tokens|token-transport/);
});
test("bootstrap frontend accepts the repository examples",t=>{
  const files=readdirSync(join(root,"examples"),{recursive:true}).map(String).filter(f=>f.endsWith('.ts')).sort();const failures:string[]=[];
  for(const file of files){const result=native(readFileSync(join(root,"examples",file),'utf8'),file);if(!result.success)failures.push(file+': '+JSON.stringify(result.diagnostics.slice(0,3)));}
  assert.ok(files.length>=120);assert.deepEqual(failures,[]);t.diagnostic(`${files.length} examples pass the native chain`);
});
test("bootstrap frontend lexical and parser nesting remain bounded",()=>{
  const lexical=native('`${'.repeat(140)+'1'+'}`'.repeat(140),'deep-template.ets');assert.equal(lexical.parsed,false);assert.ok(lexical.diagnostics.some(d=>d.message.includes('Límite de anidamiento')));
  const syntax=native('('.repeat(150)+'1'+')'.repeat(150),'deep-parser.ets');assert.equal(syntax.parsed,true);assert.ok(syntax.diagnostics.some(d=>d.message.includes('Límite de anidamiento')));assert.ok(syntax.diagnostics.length<=100);
});

test('frontend diagnostics share a versioned contract and preserve UTF-16 ranges',()=>{
 const source='const text="🙂";\r\n#;';const g=native(source,'unicode.ets');
 const d=g.diagnostics.find((d:any)=>d.phase==='lexer');assert.ok(d);
 assert.equal(d.code,'LEXER_ERROR');assert.equal(d.generated,null);
 assert.deepEqual(d.span,{start:{offset:source.indexOf('#'),line:2,column:1},end:{offset:source.indexOf('#')+1,line:2,column:2}});
});
test('frontend parser diagnostics use the same schema as lexical diagnostics',()=>{
 const g=native('const n=;','parse.ets');assert.ok(g.diagnostics.length);
 for(const d of g.diagnostics){assertDiagnostic(d);assert.match(d.code,/^(PARSER_ERROR|E1\d{3})$/);assert.equal(d.generated,null);}
});
