import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { buildLoader, root } from "../../modules/build.ts";
const directory=mkdtempSync(join(root,"build-listeners-test-"));let binary:string;
before(async()=>{binary=await buildLoader(join(directory,"binary"),"compiler/parser/listeners/demo.ts",true);});
after(()=>rmSync(directory,{recursive:true,force:true}));
function outline(source:string){const file=join(directory,`f${Math.random().toString(36).slice(2)}.ets`);writeFileSync(file,source);const p=spawnSync(binary,[file],{encoding:"utf8",timeout:60000});assert.ifError(p.error);assert.equal(p.status,0,p.stderr+p.stdout);return JSON.parse(p.stdout.trim());}

test("AstListener: DocumentSymbols anida clases, métodos y campos con rangos LSP (#157)",()=>{
  const r=outline('class Punto {\n  x: number = 0;\n  mover(d: number): void {\n    this.x = this.x + d;\n  }\n}\nfunction f(): number {\n  const local = 1;\n  return local;\n}\nconst arriba = 2;\n');
  assert.deepEqual(r.symbols.map((s:any)=>[s.name,s.kind]),[["Punto",5],["f",12],["arriba",13]]);
  assert.deepEqual(r.symbols[0].children.map((s:any)=>[s.name,s.kind]),[["x",8],["mover",6]]);
  assert.deepEqual(r.symbols[1].children,[],"las variables locales no salen en el esquema");
  assert.deepEqual(r.symbols[0].range.start,{line:0,character:0});assert.equal(r.symbols[0].range.end.line,5);
  assert.equal(r.diagnostics,0);
});
test("AstListener: FoldingRanges pliega bloques y literales de varias líneas, no los de una (#157)",()=>{
  const r=outline('interface I {\n  a: number;\n}\nconst xs = [\n  1,\n  2,\n];\nfunction g(): void { }\n');
  assert.deepEqual(r.folding,[{startLine:0,endLine:2},{startLine:3,endLine:6}]);
});
test("AstListener: un fichero con errores de sintaxis también se recorre (#157)",()=>{
  const r=outline('function bien(): void {\n}\nfunction mal(: void {\n');
  assert.ok(r.diagnostics>0);assert.ok(r.symbols.some((s:any)=>s.name==="bien"),JSON.stringify(r.symbols));
});
test("AstListener: preorden en orden de fuente, leave tras los hijos y enter=false salta el subárbol (#157)",()=>{
  const r=outline('class C { m(): void {} }\nconst a = 1;\n');
  assert.deepEqual(r.trace,["+Program","+ClassDeclaration","-ClassDeclaration","+VariableDeclaration","+LiteralExpression","-LiteralExpression","-VariableDeclaration","-Program"]);
});
test("AstListener: los rangos cuentan caracteres UTF-16, como LSP (#157)",()=>{
  const r=outline('const s = "😀ñ"; function g(): void {}\n');
  const g=r.symbols.find((x:any)=>x.name==="g");assert.deepEqual(g.range.start,{line:0,character:'const s = "😀ñ"; '.length});
});
