import {assertDiagnostic} from "../diag/diagnostic-contract.ts";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { spawnSync } from "node:child_process";
import { buildLoader, root } from "../modules/build.ts";
const directory=mkdtempSync(join(root,"build-binder-test-"));let binary:string;
before(async()=>{binary=await buildLoader(join(directory,"binary"),"compiler/binder/demo.ts",true);});
after(()=>rmSync(directory,{recursive:true,force:true}));
function fixture(files:Record<string,string>){const dir=mkdtempSync(join(directory,"project-"));for(const [name,text]of Object.entries(files)){mkdirSync(dirname(join(dir,name)),{recursive:true});writeFileSync(join(dir,name),text);}return{dir,entry:join(dir,"main.ets"),cache:join(dir,"cache")};}
function run(f:ReturnType<typeof fixture>,status=0,extra:string[]=[]){const p=spawnSync(binary,[f.entry,"--cache",f.cache,...extra],{encoding:"utf8",timeout:60000,maxBuffer:64*1024*1024});assert.ifError(p.error);assert.equal(p.status,status,p.stderr+p.stdout.slice(-5000));assert.equal(p.stderr,"");const result=JSON.parse(p.stdout);result.diagnostics.forEach(assertDiagnostic);return result;}
function bind(source:string,status=0,files:Record<string,string>={}){return run(fixture({"main.ets":source,...files}),status);}
function refs(g:any,name:string){return g.references.filter((r:any)=>r.name===name&&!r.deferred);}
function targets(g:any,name:string){return refs(g,name).filter((r:any)=>r.target>=0).map((r:any)=>g.symbols[r.target]);}
function errors(source:string,pattern:RegExp,files:Record<string,string>={}){const g=bind(source,1,files);assert.ok(g.diagnostics.some((d:any)=>d.phase==="binder"&&pattern.test(d.message)),JSON.stringify(g.diagnostics));return g;}

test("binder: empty module and separate builtin/prelude/module scopes",()=>{const g=bind("");assert.equal(g.files.length,1);assert.equal(g.scopes[0].kind,"builtins");const parent=g.scopes[g.files[0].scope].parent;assert.equal(g.scopes[parent].kind,"prelude");assert.equal(g.scopes[parent].parent,0);});
test("binder: parameter shadows module variable",()=>{const g=bind('const x=1; function f(x:string):string{return x;} print(x);');const xs=targets(g,"x");assert.deepEqual(xs.map((s:any)=>s.kind),["Parameter","VariableDeclaration"]);});
test("binder: block shadow and closure keep declaration identity",()=>{const g=bind('let x=1; {let x=2; const f=():number=>x; print(f());} print(x);');const xs=targets(g,"x");assert.equal(xs.length,2);assert.notEqual(xs[0].scope,xs[1].scope);});
test("binder: forward and recursive functions form one symbol",()=>{const g=bind('print(f(2)); function f(n:number):number{if(n==0)return 0; return f(n-1);}');assert.equal(new Set(refs(g,"f").map((r:any)=>r.target)).size,1);assert.equal(refs(g,"f").length,2);});
test("binder: overload implementations share a group without selecting signatures",()=>{const g=bind('export function f(x:number):number{return x;} export function f(x:string):string{return x;} print(f(1));');const f=g.symbols.find((s:any)=>s.name==="f"&&s.module>=0);assert.equal(f.declarations.length,2);assert.equal(g.exports.filter((e:any)=>e.name==="f").length,1);});
test("binder: inconsistent overload visibility",()=>{errors('export function f(x:number):number{return x;} function f(x:string):string{return x;}',/sobrecargas/);});
for(const [name,source]of Object.entries({variable:'let x=1; const x=2;',parameter:'function f(x:number,x:string):void{}',body:'function f(x:number):void{const x=2;}',imports:'import {x} from "./lib"; const x=2;'}))test(`binder duplicate: ${name}`,()=>{errors(source,/duplicada/,{"lib.ets":"export const x=1;"});});
for(const [name,source]of Object.entries({block:'{const hidden=1;} print(hidden);',parameter:'function f(x:number):void{} print(x);',loop:'for(let i=0;i<2;i+=1)print(i); print(i);',iteration:'const xs=[1]; for(const v of xs)print(v); print(v);',missing:'print(absent);'}))test(`binder missing lexical name: ${name}`,()=>{errors(source,/No existe .* en este ámbito/);});
test("binder: loop and switch scopes register shared lexical declarations",()=>{const g=bind('let total=0; for(let i=0;i<2;i+=1){total+=i;} switch(total){case 0:const v=1;print(v);break;default:print(total);}');assert.ok(g.scopes.some((s:any)=>s.kind==="ForStatement"));assert.ok(g.scopes.some((s:any)=>s.kind==="SwitchStatement"));});
test("binder: cases share switch scope",()=>{errors('switch(1){case 0:const v=1;break;default:const v=2;}',/duplicada/);});
test("binder: destructuring local names bind, property labels do not",()=>{const g=bind('const source={raw:1}; const {raw:local}=source; const [a,b]=[1,2]; print(local,a,b);');assert.equal(targets(g,"local")[0].kind,"ObjectBinding");assert.equal(targets(g,"a")[0].kind,"ArrayBinding");assert.equal(refs(g,"raw").length,0);});
test("binder: object keys, method names and argument labels are not lexical references",()=>{const g=bind('function f(x:number):number{return x;} const o={label:f(x:1)}; print(o.label);');assert.equal(refs(g,"label").length,0);assert.ok(g.references.some((r:any)=>r.name==="label"&&r.deferred));});
test("binder: type parameters shadow outer aliases and resolve constraints/defaults",()=>{const g=bind('interface Base{x:number;} type T=number; function f<T extends Base=Base>(x:T):T{return x;}');const ts=targets(g,"T");assert.ok(ts.length>=2);assert.ok(ts.every((s:any)=>s.kind==="TypeParameter"));});
test("binder: unknown type is diagnosed in return/annotation/cast",()=>{for(const s of ['function f():Missing{return 1;}','const x:Missing=1;','const x=1 as Missing;'])errors(s,/Missing/);});
test("binder: typeof and fixed array sizes refer to values",()=>{const g=bind('const N=3; const value=1; const items:number[N]=[1,2,3]; const other:typeof value=2;');assert.ok(refs(g,"N").some((r:any)=>r.space==="value"));assert.ok(refs(g,"value").some((r:any)=>r.space==="query"));});
test("binder: types and values have independent namespaces",()=>{const g=bind('type Name=number; const Name=2; const x:Name=Name;');assert.deepEqual(refs(g,"Name").map((r:any)=>r.space).sort(),["type","value"]);});
test("binder: type names cannot be used as values",()=>{errors('interface Shape{x:number;} print(Shape);',/como value/);});
test("binder: classes expose this while ordinary members await checker",()=>{const g=bind('class C{x:number=1; constructor(public value:number){} f():number{return this.x+this.value;}} const c=new C(2); print(c.f());');assert.ok(targets(g,"this").every((s:any)=>s.kind==="receiver"));assert.ok(g.references.some((r:any)=>r.name==="x"&&r.deferred));});
test("binder: unqualified class fields are not lexical locals",()=>{errors('class C{x:number=1; f():number{return x;}}',/No existe 'x' en este ámbito/);});
test("binder: this is absent outside methods and inherited by arrows",()=>{errors('print(this);',/this/);const g=bind('class C{f():number{const a=():number=>this.x;return a();}}');assert.equal(refs(g,"this").length,1);});
test("binder: normal nested functions do not inherit the method receiver",()=>{errors('class C{f():number{function nested():number{return this.x;}return nested();}}',/this/);});
test("binder: enum and union constructor names have value identities",()=>{const g=bind('enum E{A,B} union U<T> = Some(T)|None; const x=Some(1); print(E.A);');assert.equal(targets(g,"Some")[0].kind,"UnionVariant");assert.ok(refs(g,"T").every((r:any)=>g.symbols[r.target].kind==="TypeParameter"));});
test("binder: builtins may be shadowed locally",()=>{const g=bind('function print(x:number):number{return x;} const result=print(2);');assert.equal(targets(g,"print")[0].module,0);});
test("binder: builtin declarations stay synchronized with canonical d.ts",()=>{const g=bind('print(Math.floor(1.2));');const dts=readFileSync(join(root,"types/estatic.d.ts"),"utf8");const names=[...new Set([...dts.matchAll(/^  (?:declare )?(?:function|const|class|enum|namespace)\s+([A-Za-z_$][\w$]*)/gm)].map(m=>m[1]))].sort();// `Promise` NO se declara en `types/estatic.d.ts` a proposito: al desarrollar
  // con el servidor de TypeScript, declararlo choca con el `Promise` estandar.
  // El binder si lo registra como builtin, asi que se excluye aqui en lugar de
  // anadirlo al d.ts. Lo mismo con `String` (String(x), String.fromCharCode), `Symbol` (#221),
  // `BigInt` (#237), `Number(x)`, `Boolean(x)`, `null` y ArrayBuffer, DataView y los typed arrays (#241).
  const standard=["Promise","undefined","String","Symbol","Array","Object","BigInt","Number","Boolean","null","ArrayBuffer","DataView","Int8Array","Uint8Array","Int16Array","Uint16Array","Int32Array","Uint32Array","Float32Array","Float64Array","WeakRef","WeakMap","WeakSet"];
  assert.deepEqual(g.symbols.filter((s:any)=>s.kind==="builtin"&&!standard.includes(s.name)).map((s:any)=>s.name).sort(),names);});
test("binder: import aliases connect to original declarations",()=>{const g=bind('import {x as local} from "./lib"; print(local);',0,{"lib.ets":"export const x=1;"});const target=targets(g,"local")[0];assert.equal(target.name,"x");assert.equal(basename(g.files[target.module].file),"lib.ets");});
test("binder: default named/anonymous/expression exports preserve their identities",()=>{for(const lib of ['export default function f():number{return 1;}','export default function():number{return 1;}','export default class {x:number=1;}','export default 2;']){const g=bind('import value from "./lib"; print(value);',0,{"lib.ets":lib});assert.equal(refs(g,"value").length,1);assert.equal(g.exports.filter((e:any)=>e.name==="default").length,1);}});
test("binder: side effects load modules without introducing names",()=>{errors('import "./lib"; print(x);',/No existe 'x' en este ámbito/,{"lib.ets":"export const x=1;"});});
test("binder: private and missing imports have binding diagnostics",()=>{errors('import {x} from "./lib";',/privado/,{"lib.ets":"const x=1;"});errors('import {x} from "./lib";',/no exporta/,{"lib.ets":"export const other=1;"});});
test("binder: homonyms in distinct modules never merge",()=>{const g=bind('import {x as a} from "./a"; import {x as b} from "./b"; print(a,b);',0,{"a.ets":"export const x=1;","b.ets":"export const x=2;"});assert.notEqual(refs(g,"a")[0].target,refs(g,"b")[0].target);});
test("binder: a type-only import cannot be called or constructed",()=>{errors('import type {C} from "./lib"; const x=new C();',/como value/,{"lib.ets":"export class C{}"});});
test("binder: type-only interface imports resolve annotations",()=>{const g=bind('import type {I} from "./lib"; const x:I={v:1};',0,{"lib.ets":"export interface I{v:number;}"});assert.equal(targets(g,"I")[0].kind,"InterfaceDeclaration");});
test("binder: type-only reexports do not regain runtime access",()=>{errors('import {C} from "./barrel"; print(C);',/como value/,{"barrel.ets":'export type {C} from "./lib";',"lib.ets":"export class C{}"});});
test("binder: reexport aliases and diamond stars retain declaration origin",()=>{const g=bind('import {answer} from "./barrel"; print(answer);',0,{"lib.ets":"export const x=1;","left.ets":'export {x as answer} from "./lib";',"right.ets":'export {x as answer} from "./lib";',"barrel.ets":'export * from "./left"; export * from "./right";'});assert.equal(targets(g,"answer")[0].name,"x");});
test("binder: export * en cadena conserva el origen, el orden y excluye default",()=>{
 const files={"a.ets":"export const x=1;export const y=2;export default 3;","b.ets":'export * from "./a";export const z=4;',"c.ets":'export * from "./b";export * from "./a";'};
 const g=bind('import {x,y,z} from "./c"; print(x,y,z);',0,files);const at=g.files.findIndex((f:any)=>f.file.endsWith("/c.ets"));
 if(at>=0)assert.deepEqual(g.exports.filter((e:any)=>e.module===at).map((e:any)=>e.name),["z","x","y"]);
 errors('import value from "./c";',/default/,files);
});
test("binder: ambiguous star reexports require explicit choice",()=>{const files={"a.ets":"export const x=1;","b.ets":"export const x=2;","barrel.ets":'export * from "./a"; export * from "./b";'};errors('import "./barrel";',/ambiguo/,files);const g=bind('import {x} from "./barrel"; print(x);',0,{...files,"barrel.ets":files["barrel.ets"]+' export {x} from "./b";'});assert.equal(basename(g.files[targets(g,"x")[0].module].file),"b.ets");});
test("binder: star excludes default and local reexports do not create local bindings",()=>{errors('import value from "./barrel";',/default/,{"barrel.ets":'export * from "./lib";',"lib.ets":"export default 1;"});errors('export {x} from "./lib"; print(x);',/No existe .* en este ámbito/,{"lib.ets":"export const x=1;"});});
test("binder: local exports resolve imported aliases",()=>{const g=bind('import {publicName} from "./barrel"; print(publicName);',0,{"barrel.ets":'import {x as local} from "./lib"; export {local as publicName};',"lib.ets":"export const x=1;"});assert.equal(targets(g,"publicName")[0].name,"x");});
test("binder: invalid local or duplicate public exports",()=>{errors('export {missing};',/nombre exportado/);errors('const x=1; export {x}; export {x};',/Export duplicado/);});
test("binder: namespaces and nested namespace reexports bind static members",()=>{const g=bind('import * as ns from "./barrel"; print(ns.inner.value); const x:ns.inner.I={v:1};',0,{"barrel.ets":'export * as inner from "./lib";',"lib.ets":"export const value=1; export interface I{v:number;}"});assert.ok(targets(g,"value").some((s:any)=>s.name==="value"));assert.ok(targets(g,"I").some((s:any)=>s.kind==="InterfaceDeclaration"));});
test("binder: missing namespace member is a binding error",()=>{errors('import * as ns from "./lib"; print(ns.missing);',/no exporta 'missing'/,{"lib.ets":"export const x=1;"});});
test("binder: ordinary member resolution is deferred, not guessed",()=>{const g=bind('const value={x:1}; print(value.missing);');assert.ok(g.references.some((r:any)=>r.name==="missing"&&r.deferred&&r.target===-1));});
test("binder: cached syntax produces identical bindings across processes",()=>{const f=fixture({"main.ets":'import {f} from "./lib"; const s=`🙂 ${f()}`;',"lib.ets":"export function f():number{return 1;}"});assert.deepEqual(run(f),run(f));});
test("binder: Unicode and CRLF diagnostics preserve source file and location",()=>{const f=fixture({"main.ets":'const text="🙂";\r\nprint(missing);'});const g=run(f,1);assert.equal(g.diagnostics[0].file,f.entry);assert.equal(g.diagnostics[0].line,2);assert.equal(g.diagnostics[0].column,7);assert.equal(g.diagnostics[0].offset,'const text="🙂";\r\nprint('.length);});
test("binder: loader and parser errors short-circuit binding",()=>{for(const source of ['import "./missing";','const x=;']){const g=bind(source,1);assert.equal(g.symbols.length,0);assert.ok(g.diagnostics.every((d:any)=>d.phase!=="binder"));}});
test("binder: real todo project binds without type inference",()=>{const p=spawnSync(binary,[join(root,"examples/todo-project/main.ts")],{encoding:"utf8",timeout:60000,maxBuffer:64*1024*1024});assert.equal(p.status,0,p.stdout.slice(-5000)+p.stderr);assert.equal(JSON.parse(p.stdout).files.length,6);});
test("binder: overloaded class and interface methods retain one declaration group",()=>{const g=bind('interface I{f(x:number):number; f(x:string):string;} class C{f(x:number):number{return x;} f(x:string):string{return x;}}');const groups=g.symbols.filter((s:any)=>s.name==="f"&&s.module>=0);assert.equal(groups.length,2);assert.ok(groups.every((s:any)=>s.declarations.length===2));});
test("binder: constructor properties are class members and parameters",()=>{const g=bind('class C{constructor(public value:number){print(value);}}');assert.equal(g.symbols.filter((s:any)=>s.name==="value"&&s.module>=0).length,2);assert.equal(targets(g,"value")[0].kind,"Parameter");errors('class C{value:number; constructor(public value:number){}}',/duplicada/);});
for(const expression of ['print(ns);','ns();','new ns();','print(ns["x"]);','print(ns?.x);'])test(`binder namespace requires static access: ${expression}`,()=>{errors('import * as ns from "./lib"; '+expression,/namespace/,{"lib.ets":"export const x=1;"});});
test("binder: binds its own ETS project and builtin catalog",()=>{const p=spawnSync(binary,[join(root,"compiler/binder/demo.ts")],{encoding:"utf8",timeout:600000,maxBuffer:64*1024*1024});assert.ifError(p.error);assert.equal(p.status,0,p.stdout.slice(-10000)+p.stderr);const g=JSON.parse(p.stdout);assert.equal(g.files.length,26);assert.ok(g.files.some((f:any)=>f.file.endsWith("/platform/progress.ts")));assert.ok(g.files.some((f:any)=>f.file.endsWith("/platform/host.ts")));assert.ok(g.files.some((f:any)=>f.file.endsWith("/binder/builtins.ts")));assert.ok(g.references.length>1000);});

test("binder: typeof can query a type-only import without runtime access",()=>{const g=bind('import type {f} from "./lib"; type Signature=typeof f;',0,{"lib.ets":"export function f():number{return 1;}"});assert.equal(refs(g,"f")[0].space,"query");assert.equal(targets(g,"f")[0].kind,"FunctionDeclaration");});
test("binder: typeof requires a value declaration rather than an interface",()=>{errors('interface I{x:number;} type T=typeof I;',/como query/);});

test("binder: namespace diamonds compare canonical module identity",()=>{const g=bind('import {ns} from "./barrel"; print(ns.x);',0,{"lib.ets":"export const x=1;","a.ets":'import * as ns from "./lib"; export {ns};',"b.ets":'import * as ns from "./lib"; export {ns};',"barrel.ets":'export * from "./a"; export * from "./b";'});assert.equal(targets(g,"x")[0].name,"x");});

test("binder: default wrappers preserve exported overload visibility",()=>{const g=bind('import run from "./lib"; print(run("x"));',0,{"lib.ets":'export function f(x:number):number{return x;} export default function f(x:string):string{return x;}'});assert.equal(targets(g,"run")[0].declarations.length,2);assert.equal(g.exports.length,2);});

test('binder: qualified type queries preserve original export identities',()=>{
 const g=bind('import * as ns from "./barrel"; type Q=[typeof ns.left.value,typeof ns.right.value];',0,{
 'left.ets':'export const value:number=1;', 'right.ets':'export const value:string="x";',
 'barrel.ets':'export * as left from "./left"; export * as right from "./right";',
 });
 const values=refs(g,'value').filter((r:any)=>r.space==='query');assert.equal(values.length,2);assert.notEqual(values[0].target,values[1].target);
 assert.ok(values.every((r:any)=>g.symbols[r.target].kind==='VariableDeclaration'));
});
test('binder: type-only namespace can be queried without becoming a runtime value',()=>{
 const g=bind('import type * as ns from "./lib"; type Q=typeof ns.value[];',0,{'lib.ets':'export const value:number=1;'});
 assert.ok(refs(g,'ns').some((r:any)=>r.space==='query'));assert.ok(refs(g,'value').some((r:any)=>r.space==='query'));
 errors('import type * as ns from "./lib"; print(ns.value);',/value/,{'lib.ets':'export const value:number=1;'});
});

