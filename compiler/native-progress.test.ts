import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, chmodSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { buildNativeCompiler } from "./build/native-compiler.ts";
import { root } from "./root.ts";

const dir=mkdtempSync(join(tmpdir(),"etsc-progress-"));let binary:string;
before(async()=>{binary=await buildNativeCompiler();});
after(()=>rmSync(dir,{recursive:true,force:true}));
const run=(args:string[],extra:Record<string,string>={})=>spawnSync(binary,args,{cwd:dir,encoding:"utf8",timeout:120000,env:{...process.env,ESTC_ROOT:root,...extra}});
function source(name:string,text:string){const path=join(dir,name+".ets");writeFileSync(path,text);return path;}
function terminal(args:string[],extra:Record<string,string>={}){
 const script=`import os,pty,subprocess,json,sys
master,slave=pty.openpty()
environment=os.environ.copy()
for key in ['NO_COLOR','CI']: environment.pop(key,None)
environment['TERM']='xterm'
environment.update(json.loads(sys.argv[1]))
p=subprocess.Popen(sys.argv[2:],stdout=subprocess.PIPE,stderr=slave,env=environment)
os.close(slave)
data=b''
while True:
 try:
  block=os.read(master,65536)
  if not block: break
  data+=block
 except OSError: break
os.close(master)
stdout=p.communicate(timeout=30)[0]
print(json.dumps({'status':p.returncode,'stdout':stdout.decode(),'stderr':data.decode()}))`;
 const p=spawnSync("python3",["-c",script,JSON.stringify(extra),binary,...args],{cwd:dir,encoding:"utf8",timeout:120000,env:{...process.env,ESTC_ROOT:root}});
 assert.equal(p.status,0,p.stderr);return JSON.parse(p.stdout) as {status:number;stdout:string;stderr:string};
}
test("native etsc verbose preserves program arguments and exit codes without Node",()=>{
 const input=source("arguments",'import { argument, exitProcess } from "estatic:process";print(argument(1));exitProcess(7);');
 const p=run(["run",input,"--verbose","--no-progress","--","--verbose"],{NODE:"/missing/node"});
 assert.equal(p.status,7,p.stderr);assert.equal(p.stdout,"--verbose\n");
 for(const label of ["Analizando fuentes y verificando IR","Generando C++","Preparando runtime","Compilando C++","Enlazando","Compilación completada"])assert(p.stderr.includes(label),p.stderr);
 assert.match(p.stderr,/\(\d+(\.\d+)? m?s\)/);assert.doesNotMatch(p.stderr,/[\r\x1b]/);
});
test("native etsc is quiet in pipes when checking",()=>{
 const input=source("checked",'print("checked");');
 const p=run([input,"--check"]);assert.equal(p.status,0,p.stderr);assert.equal(p.stdout,"");assert.equal(p.stderr,"");
});
test("native etsc build warns on stderr when it does not optimize (#461)",()=>{
 const input=source("unoptimized",'print("slow");'),output=join(dir,"unoptimized-app"),config=join(dir,"unoptimized.json");
 const warning="etsc: aviso: compilando sin optimizar; usa --release\n";
 const args=["build",input,"-o",output+".cpp","--binary",output];
 const build=(command:string[])=>{const p=run(command);assert.equal(p.status,0,p.stderr);assert.equal(p.stdout,"");return p.stderr;};
 assert.equal(build(args),warning);
 assert.equal(build([...args,"--no-progress"]),"");
 assert.equal(build([...args,"--release"]),"");
 assert.equal(build([...args,"--cxx-flag","-O1"]),"");
 const configured=(flags:string[])=>{writeFileSync(config,JSON.stringify({entry:input,output:{cpp:"unoptimized/app.cpp",binary:"unoptimized/app"},incremental:{cacheDirectory:"unoptimized/cache"},compiler:{flags}}));return ["build","--config",config];};
 // También al reutilizar el binario de una construcción anterior.
 assert.equal(build(configured([])),warning);assert.equal(build(configured([])),warning);
 assert.equal(build(configured(["-O2"])),"");assert.equal(build(configured(["-O2"])),"");
 assert.equal(build(configured(["-O2","-O0"])),warning);
 const executed=run(["run",input]);assert.equal(executed.status,0,executed.stderr);assert.equal(executed.stdout,"slow\n");assert.equal(executed.stderr,"");
});
test("native etsc builds update expressions without Node",()=>{
 const input=source("updates",'for(let i:number=0;i<3;i++){print(i);}let n=0;print(n++);print(++n);');
 const output=join(dir,"updates-app");
 const built=run(["build",input,"-o",output+".cpp","--binary",output],{NODE:"/missing/node"});
 assert.equal(built.status,0,built.stderr);
 const executed=spawnSync(output,[],{encoding:"utf8",timeout:15000});
 assert.ifError(executed.error);assert.equal(executed.status,0,executed.stderr);assert.equal(executed.stdout,"0\n1\n2\n0\n2\n");
});
test("native etsc reports primary source errors without redundant IR_INPUT",()=>{
 for(const text of ['const n=0;n++;','for(let i=0;i<3;1++){}','let n=;']){
  const input=source("invalid-updates",text);
  const p=run(["build",input],{NODE:"/missing/node"});
  assert.equal(p.status,1,p.stderr);assert.match(p.stderr,/(CHECKER_ERROR|PARSER_ERROR|E\d{4}): |error\[(checker|parser|E\d{4})\]/);assert.doesNotMatch(p.stderr,/IR_INPUT|IR_INVALID/);
 }
});
test("native etsc builds multiline objects and void ternaries",()=>{
 const input=source("parser-ir-regressions",'interface Options{method:string;body:string;}const options:Options={\n method:"GET",\n body:""\n};function a():void{print(options.method);}function b():void{print("b");}true?a():b();false?a():b();print(false?7:8);');
 const output=join(dir,"parser-ir-regressions-app"),cpp=output+".cpp";
 const built=run(["build",input,"-o",cpp,"--binary",output],{NODE:"/missing/node"});
 assert.equal(built.status,0,built.stderr);
 const executed=spawnSync(output,[],{encoding:"utf8",timeout:15000});
 assert.ifError(executed.error);assert.equal(executed.status,0,executed.stderr);assert.equal(executed.stdout,"GET\nb\n8\n");
});
test("native etsc verbose identifies an unchanged build",()=>{
 const input=source("cached",'print("cached");'),config=join(dir,"estatic.config.json");
 writeFileSync(config,JSON.stringify({entry:input,output:{cpp:"build/cache.cpp",binary:"build/cache"},incremental:{enabled:true,cacheDirectory:"build/cache-dir"},compiler:{flags:["-O0"]}}));
 const args=["run","--config",config,"--verbose"];
 let p=run(args);assert.equal(p.status,0,p.stderr);assert.match(p.stderr,/> Compilando C\+\+/);
 p=run(args);assert.equal(p.status,0,p.stderr);assert.equal(p.stdout,"cached\n");assert.match(p.stderr,/Sin cambios: se reutiliza el binario/);assert.doesNotMatch(p.stderr,/> Compilando C\+\+/);
});
test("native etsc verbose reports frontend and compiler failures without success",()=>{
 const input=source("invalid",'const n:number="wrong";');
 let p=run([input,"--check","--verbose"]);assert.equal(p.status,1,p.stderr);assert.match(p.stderr,/✗ Analizando/);assert.doesNotMatch(p.stderr,/Compilación completada/);
 p=run(["build",source("bad-compiler",'print("hello");'),"--verbose","--cxx-flag","-this-flag-does-not-exist"]);
 assert.equal(p.status,1,p.stderr);assert.match(p.stderr,/✗ Compilando C\+\+/);assert.doesNotMatch(p.stderr,/Compilación completada/);
 assert.equal(run(["run","--no-existe","--verbose"]).status,2);
});
test("native etsc animates during real compiler work in a PTY",()=>{
 const input=source("animated",'print("animated");'),compiler=join(dir,"slow-cxx");
 writeFileSync(compiler,'#!/bin/sh\nsleep 0.3\nexec g++ "$@"\n');chmodSync(compiler,0o755);
 const p=terminal(["run",input,"--cxx",compiler,"--verbose"]);
 assert.equal(p.status,0,p.stderr);assert.equal(p.stdout,"animated\n");
 const compilation=p.stderr.slice(p.stderr.indexOf("Compilando C++"));assert.match(compilation,/Compilación completada/);
 // La etiqueta se anima con el destello morado y acaba verde, sin ✓ ni símbolos de spinner.
 assert.match(p.stderr,/\x1b\[38;5;183m/);assert.match(p.stderr,/\x1b\[1;32m\[build\]/);assert.doesNotMatch(p.stderr,/[✓⠋⠙⠹]/);
});
test("native etsc disables terminal animation with flags and environment",()=>{
 const input=source("plain",'print("plain");');
 for(const [flags,env] of [ [["--no-progress"],{}],[[],{NO_COLOR:""}],[[],{TERM:"dumb"}],[[],{CI:"1"}] ] as [string[],Record<string,string>][]){
  const p=terminal([input,"--check","--verbose",...flags],env);
  assert.equal(p.status,0,p.stderr);assert.doesNotMatch(p.stderr.replace(/\r\n/g,"\n"),/[\r\x1b]/);
 }
});
test("native etsc clears animated error output and retains diagnostics",()=>{
 const compiler=join(dir,"failing-cxx");writeFileSync(compiler,'#!/bin/sh\nsleep 0.2\necho native-compiler-error >&2\nexit 9\n');chmodSync(compiler,0o755);
 const p=terminal(["build",source("compiler-error",'print("hello");'),"--verbose","--cxx",compiler]);
 assert.equal(p.status,9,p.stderr);assert.match(p.stderr,/native-compiler-error/);assert.match(p.stderr,/\x1b\[1;31m\[build\]/);assert.doesNotMatch(p.stderr,/[✓✗]/);assert.doesNotMatch(p.stderr,/Compilación completada/);
});
test("native etsc: ya no hay mascota (ni en un terminal interactivo)",()=>{
 const shown=terminal(["--version"]);assert.equal(shown.status,0);assert.doesNotMatch(shown.stderr,/✦|╭───────╮/);assert.match(shown.stdout,/^etsc /);
 const piped=run(["--version"]);assert.equal(piped.status,0);assert.equal(piped.stderr,"");assert.match(piped.stdout,/^etsc /);
 const input=source("no-mascot-build",'print("hola");');
 const built=terminal(["build",input,"-o",join(dir,"no-mascot-app.cpp"),"--binary",join(dir,"no-mascot-app"),"--release"]);
 assert.equal(built.status,0,built.stderr);assert.doesNotMatch(built.stderr,/\(•ᴗ•\)|\(-ᴗ-\)|\(°ᴗ°\)|✦/);
});
test("instalador: cada paso lleva la etiqueta [install] y un ✓, y git descarga los submódulos en silencio",()=>{
 const helpers=spawnSync("bash",["-c",`export ETSC_CLI_SCOPE=install; source "${root}/compiler/native/progress.sh"; etsc_begin "Fase de prueba"; etsc_done "Fase terminada"; etsc_warn "un aviso"; etsc_error "un fallo"; etsc_ok "todo bien"`],{encoding:"utf8",timeout:30000});
 assert.equal(helpers.status,0);assert.equal(helpers.stdout,"");
 assert.match(helpers.stderr,/^\[install\] > Fase de prueba\n\[install\] ✓ Fase terminada \(\d+ s\)\n\[install\] ! un aviso\n\[install\] ✗ un fallo\n\[install\] ✓ todo bien\n$/);
 const script=spawnSync("bash",["-n",join(root,"install.sh")]);assert.equal(script.status,0);
 const text=readFileSync(join(root,"install.sh"),"utf8");
 assert.doesNotMatch(text,/mascot/i);assert.doesNotMatch(text,/^\s*echo "(ERROR|    )/m);
 assert.match(text,/submodule update --quiet/);assert.match(text,/git clone -q[^\n]*>"\$_git_log" 2>&1/);
});
test("instalador: en un terminal la etiqueta se anima en morado y acaba verde o roja, sin ✓ ni ✗",()=>{
 const script=`import os,pty,subprocess,sys
master,slave=pty.openpty()
environment=os.environ.copy()
for key in ['NO_COLOR','CI']: environment.pop(key,None)
environment['TERM']='xterm-256color'
p=subprocess.Popen(['bash','-c',sys.argv[1]],stdout=subprocess.PIPE,stderr=slave,env=environment)
os.close(slave)
data=b''
while True:
 try:
  block=os.read(master,65536)
  if not block: break
  data+=block
 except OSError: break
p.communicate(timeout=30)
sys.stdout.write(data.decode())`;
 const shell=`export ETSC_CLI_SCOPE=install; source "${root}/compiler/native/progress.sh"; etsc_spin "Paso largo" sleep 0.6; etsc_spin "Paso roto" bash -c 'sleep 0.3; exit 3' || true; etsc_ok "bien"; etsc_warn "aviso"; etsc_error "mal"`;
 const p=spawnSync("python3",["-c",script,shell],{encoding:"utf8",timeout:60000});
 assert.equal(p.status,0,p.stderr);
 // Destello morado: el frente (183) y la estela (54) en la misma etiqueta, y la paleta se desplaza.
 assert.match(p.stdout,/\x1b\[38;5;183m\[/);assert.match(p.stdout,/\x1b\[38;5;183mn/);assert.match(p.stdout,/\x1b\[38;5;54m/);
 assert.match(p.stdout,/\x1b\[1;32m\[install\]\x1b\[0m Paso largo \(\d+ s\)/);
 assert.match(p.stdout,/\x1b\[1;31m\[install\]\x1b\[0m Paso roto \(\d+ s\)/);
 assert.match(p.stdout,/\x1b\[1;32m\[install\]\x1b\[0m bien/);assert.match(p.stdout,/\x1b\[1;33m\[install\]\x1b\[0m aviso/);assert.match(p.stdout,/\x1b\[1;31m\[install\]\x1b\[0m mal/);
 assert.doesNotMatch(p.stdout,/[✓✗!⠋]/);
});
