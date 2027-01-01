import {configureAnalysisJobs,configureAnalysisProfile,profileBegin,profileEnd} from "../analysis/index";
import { jsonObjectGet, jsonAsString, jsonAsNumber, jsonAsBool, jsonIsObject, jsonIsNumber, jsonIsBool } from "estatic:json";
import { argument, argumentCount, exitProcess } from "estatic:process/args";
import { normalizePath, pathDirectory } from "estatic:path";
import {ModuleLoader,LoaderOptions,PathAlias,ModuleGraph,setSourceOverride} from "../modules/index";
import {analyzeProject,formatModuleInterface} from "../checker/index";
import { lowerProject, lostWrites, autoRef, shakeIr, explainCopies, CopyNote, IrProject, IrIssue, IrSource, formatIr } from "../ir/index";
import { generateCppFromIr, generateCppWithLibraries, IrCppResult, parseIrProject, formatCppResult } from "../backend/cpp/index";
import { generateWasmFromIr, IrWasmResult } from "../wasm/index";
import {parseConfig,configStrings,parseJsonLoose} from "./config";
import {updateCommand} from "./update";
import {formatCommand} from "./format";
import {initializeLibrary} from "./library";
import {installCommand,dependencyAliases,dependencyLinkFlags,dependencyRoots,syncTsconfig} from "./packages";
import {nativeDependencies,nativeBindings,prepareBindings} from "./native";
import {convertCommand} from "./convert";
import {watchCommand,formatWatchList} from "./watch";
import { syntaxIdentity, forkWorker, finishWorker, waitWorker, readSnapshot, publishRecord, canonicalFile, processors, environment, environmentDefined, setEnvironment, exists, readText, stdinText, writeBytes, writeText, hostError, launch, poll, pause, files, compilerHome, objectKeys, directories, remove, rename, now, executable, contentHash, fileMetadata, configureProgress, progressInteractive, progressStart, progressDetail, progressTick, progressFinish, progressSummary, progressNote } from "../platform/index";
import { quoteSource, SourceDiagnostic } from "../diag/index";
import {renderDiagnostic,renderSummary,setDiagnosticCatalog,explainCode,diagnosticJson,setDiagnosticSource, byteIndex, displayPath, extractFixSuggestions, FixSuggestion } from "./diagnostics";
function driverError(message:string,status:number=1):void{progressFinish(false);printError(message);exitProcess(status);}
function checkedWrite(path:string,text:string):void{if(!writeText(path,text))driverError(hostError());}
function checkedWriteBytes(path:string,bytes:number[]):void{if(!writeBytes(path,bytes))driverError(hostError());}
function checkedRead(path:string):string{const text=readText(path);if(hostError()!="")driverError(hostError());return text;}
function pathAt(base:string,path:string):string{return normalizePath(path.startsWith("/")?path:base+"/"+path);}
function parent(path:string):string{let end:number=-1;for(let k:number=0;k<path.length;k=k+1)if(path.charAt(k)=="/")end=k;return end<0?".":path.slice(0,end);}
function stem(path:string):string{let start:number=0;let end:number=path.length;for(let k:number=0;k<path.length;k=k+1){if(path.charAt(k)=="/"){start=k+1;end=path.length;}else if(path.charAt(k)==".")end=k;}return path.slice(start,end);}
function execute(command:string[],output:string="",errors:string=""):number{progressDetail(command.join(" "));const pid=launch(command,output,errors);if(pid<0)driverError(hostError());let status=poll(pid);while(status<0){progressTick();pause(80);status=poll(pid);}return status;}
function help():string{return "Uso: etsc build|run [entrada.ts] [opciones]\n  --check                  Verificar sin generar\n  --target cpp|wasm        Destino de compilación (cpp por defecto; wasm emite .wasm + .mjs sin dependencias)\n  --fix [--dry-run]        Aplicar arreglos automáticos sugeridos por el compilador\n  --max-errors N           Máximo de errores mostrados (0 = todos; por defecto 15)\n  --format json            Con --check: diagnósticos en JSON para el LSP (uno por fichero, salida 0)\n  --stdin-file <ruta>      Leer esa ruta desde stdin (texto sin guardar del editor)\n  --emit-interface         Imprimir la interfaz pública del módulo y su interfaceHash (JSON)\n  --explain-perf           Comprobar y listar las copias evitables, de la más cara a la más barata, con su arreglo\n  --exceptions             Permitir throw, try, catch y finally (o \"compiler\": { \"exceptions\": true }); sin ella los errores se devuelven con Result<T, E>\n  --node                   Compilar código de Node tal cual: activa --exceptions, --ref-objects, --infer-returns, --node-imports, --inheritance, --any y --unknown (o \"compiler\": { \"node\": true })\n  --ref-objects            Compartir clases, objetos, arrays, Map y Set al asignarlos, como en TypeScript (o \"compiler\": { \"refObjects\": true })\n  --any                    Permitir any: valores que se comprueban al ejecutar (o \"compiler\": { \"any\": true })\n  --unknown                Permitir unknown: valores que hay que comprobar antes de usar (o \"compiler\": { \"unknown\": true })\n  --inheritance            Permitir class B extends A, super, abstract y override; necesita --ref-objects (o \"compiler\": { \"inheritance\": true })\n  --node-imports           Entender los imports de Node (node:fs, path…) y sus globales (o \"compiler\": { \"nodeImports\": true }); con --exceptions sus funciones lanzan, sin ella devuelven Result<T, E>\n  --infer-returns          Deducir el tipo de retorno que falta en funciones y métodos (o \"compiler\": { \"inferReturns\": true })\n  --auto-ref               Pasar por referencia los argumentos que se copian sin necesidad, sin cambiar el resultado del programa\n  --tree                   Quitar del binario todo lo que el programa no usa (funciones, métodos, globales y runtime); con --release da el más pequeño\n  --unity                  Compilar el programa como un único .cpp (sin unidades por módulo)\n  --shared                 Generar una librería dinámica (.so/.dylib) con las funciones @dlexport; necesita --binary o output.binary\n  --unchecked              Sin comprobación de rango en índices de arrays (fuera de rango = comportamiento indefinido); con --release añade -O3\n  --release                Optimizar (compiler.releaseFlags; por defecto -O2). Sin él, -O0: compila antes, pero el ejecutable es mucho más lento (build avisa; --no-progress lo calla)\n  -o archivo.cpp|.wasm     Ruta de salida\n  --binary archivo         Ruta ejecutable (con build)\n  --from-ir archivo        Generar desde ets-ir-2 verificado\n  --emit-ir archivo        Guardar IR\n  --config archivo         JSON u objeto declarativo\n  --root ruta | --alias nombre ruta | --cache ruta\n  --cxx compilador | --cxx-flag flag | --link-flag flag\n  --jobs N                 Procesos de análisis (1..32; por defecto 1)\n  --profile-analysis       Tiempos, CPU y RSS por fase en stderr\n  --verbose | --no-progress\n  init [directorio] [--no-src] [--node] | update-types [directorio]\n  fmt [--check] ruta...    Formatear ficheros o directorios (- : de stdin a stdout); --check solo lista los que cambiarían\n  init lib [directorio]    Crear una librería (módulos importables, sin punto de entrada)\n  update [versión] [--list | --dry-run | --clean]  Actualizar etsc (sin versión: la última)\n  install <nombre|url-git> [versión] [-g]  Instalar una librería (sin URL busca en github.com/estatic-lib/<nombre>); sin argumentos, descarga las que falten\n  migrate entrada.ts [-o salida.ts]  Convertir TypeScript a ETS: tipos de retorno inferidos e imports de Node a estatic:*\n  watch [build|run] [entrada] [opciones]  Reconstruir (y relanzar, con run) al cambiar una fuente\n  --no-src                 (init) no crear src/: para una carpeta que ya tiene código\n  --node                   (init) proyecto con \"node\": true, para código de Node\n  --explain CÓDIGO     Explicar un código de error (ej. E3003). ESTC_LANG=en: mensajes en inglés\n  --help | --version\n";}
// Ficheros fuente del último análisis: alimentan la huella de entradas (fase 3).
let analyzedFiles:string[]=[];
// Un programa que falla por varias cosas propias de Node (o por un import de Node) no está mal escrito: le falta
// --node. Se dice una vez, al final. Con alguno de sus modos ya puesto se supone que se han elegido a mano.
let nodeAdvice:boolean=true;let nodeSigns:string[]=[];
function nodeSign(code:string,message:string,file:string):void{
 let sign="";if(code=="E1002"||code=="E4501"||code=="E4504")sign=code;else if(code=="E2101"&&message.includes("--node-imports"))sign="import";
 // E1002 sale al analizar la sintaxis, antes que los imports: se miran en el texto.
 if(sign=="E1002"&&exists(file)){const text=readText(file);for(const name of ["node:","fs\"","path\"","os\"","http\"","child_process\""])if(text.includes("from \""+name))sign="import";}
 if(sign!=""&&!nodeSigns.includes(sign))nodeSigns.push(sign);
}
function nodeHint():string{return nodeAdvice&&(nodeSigns.length>1||nodeSigns.includes("import"))?(environment("ESTC_LANG")=="en"?"\nhelp: this looks like Node code: try --node (or \"compiler\": { \"node\": true } in estatic.config.json)":"\nayuda: parece código de Node: prueba con --node (o \"compiler\": { \"node\": true } en estatic.config.json)"):"";}
// --node activa cada modo que necesita el código de Node, incluida la varianza estilo Node sobre objetos Ref.
function enableNode(options:ref<LoaderOptions>):void{options.nodeMode=true;options.exceptions=true;options.refObjects=true;options.inferReturns=true;options.nodeImports=true;options.inheritance=true;options.anyValues=true;options.unknownValues=true;}
// "compiler": { "node": true } activa los modos que no se nombren; { "node": true, "refObjects": false } quita uno.
function modeOn(compiler:constRef<JsonValue>,name:string):boolean{const own=jsonObjectGet(compiler,name);return jsonAsBool(jsonIsBool(own)?own:jsonObjectGet(compiler,"node"));}
// --watch-list (interno, etsc watch): fichero donde dejar lo que usa la construcción.
let watchList:string="";let watchConfig:string="";
function publishWatchList(binary:string):void{if(watchList=="")return;let inputs:string[]=[];for(const file of analyzedFiles)inputs.push(file);if(watchConfig!="")inputs.push(watchConfig);checkedWrite(watchList,formatWatchList(binary,inputs));}
// #155: --format json: los diagnósticos de cada fichero analizado como JSON para el LSP.
let jsonDiagnostics:boolean=false;
function printJsonDiagnostics(ir:constRef<IrProject>):void{
 let files:string[]=[];for(const file of analyzedFiles)if(!files.includes(file))files.push(file);
 for(const d of ir.diagnostics)if(d.source.file!=""&&!files.includes(d.source.file))files.push(d.source.file);
 const notices:IrIssue[]=warnings;let entries:string[]=[];
 for(const file of files){let items:string[]=[];for(const d of ir.diagnostics)if(d.source.file==file)items.push(diagnosticJson(d.code,d.message,d.source.file,d.source.start,d.source.end));for(const d of notices)if(d.source.file==file)items.push(diagnosticJson(d.code,d.message,d.source.file,d.source.start,d.source.end));entries.push("{\"file\":"+quoteSource(file)+",\"diagnostics\":["+items.join(",")+"]}");}
 let general:string[]=[];for(const d of ir.diagnostics)if(d.source.file=="")general.push(diagnosticJson(d.code,d.message,"",-1,-1));
 if(general.length>0)entries.push("{\"file\":\"\",\"diagnostics\":["+general.join(",")+"]}");
 print("["+entries.join(",")+"]");
}
// Texto del IR ya formateado (caché de IR, #344): evita volver a formatearlo al emitirlo.
let formattedIr:string="";
// Avisos del código del proyecto (W4001): no impiden compilar. Las dependencias
// instaladas y el runtime no avisan: no los puede arreglar quien compila.
let warnings:IrIssue[]=[];
function installedFile(file:string):boolean{let directory=pathDirectory(file);while(directory!=""&&directory!="/"&&directory!="."){if(exists(directory+"/.estatic-commit"))return true;directory=pathDirectory(directory);}return false;}
function collectWarnings(ir:constRef<IrProject>,library:string):void{
 const runtime=pathDirectory(library);let own:string[]=[];const analyzed:string[]=analyzedFiles;for(const file of analyzed)if(!file.startsWith(runtime+"/")&&!installedFile(file)&&!own.includes(file))own.push(file);
 warnings=lostWrites(ir,own);
}
function printWarnings():void{const notices:IrIssue[]=warnings;for(const d of notices){printError(renderDiagnostic(d.code,d.message,d.source.file,d.source.start,d.source.end));printError("");}}
// --emit-interface (#177): analiza el módulo como entrada e imprime su interfaz
// pública (firmas, efectos inferidos y si hace falta el cuerpo) con interfaceHash.
function emitModuleInterface(entry:string,options:LoaderOptions):void{
 let loader=new ModuleLoader(options);const graph=loader.load(entry);const project=analyzeProject(graph,false);
 let diagnostics=project.graph.diagnostics;for(const d of project.binding.diagnostics)diagnostics.push(d);for(const d of project.checked.diagnostics)diagnostics.push(d);
 if(diagnostics.length>0){progressFinish(false);for(const d of diagnostics){printError(renderDiagnostic(d.code,d.message,d.file,d.token.offset,d.endToken.endOffset));printError("");}driverError(renderSummary(diagnostics.length));}
 const file=canonicalFile(entry);for(const record of project.checked.moduleRecords)if(record.file==file||canonicalFile(record.file)==file){print(formatModuleInterface(record));return;}
 driverError("No se encontró la interfaz de "+entry);
}
// IR completo por punto de entrada (#344): si ningún módulo cargado ha cambiado
// (mismo contenido, mismas opciones y mismo compilador), el análisis entero es
// determinista y se reutiliza el IR verificado de la vez anterior.
function irCacheKey(graph:ModuleGraph,options:LoaderOptions):string{
 // ESTATIC_NO_ANALYSIS_CACHE=1 (en el loader) desactiva esta caché y la de flujos.
 if(graph.analysisCache==""||syntaxIdentity()==""||!graph.success||graph.diagnostics.length>0)return "";
 let text="ets-ir-1|"+syntaxIdentity()+"|"+graph.analysisKey+"\n";
 // Por índice: `for (const module of ...)` copiaría cada módulo con su AST (#344).
 for(let m:number=0;m<graph.modules.length;m=m+1){if(graph.modules[m].cached.record.hash=="")return "";text=text+graph.modules[m].file+"|"+graph.modules[m].cached.record.hash+"\n";}
 return contentHash(text);
}
function irCachePath(options:LoaderOptions,entry:string):string{return options.cacheDirectory+"/ir/"+contentHash(entry)+".ir";}
// ESTATIC_VERIFY_CACHE=1 (#344): repite el análisis sin ninguna caché y exige los
// mismos diagnósticos y el mismo IR. Lo usa la CI y sirve para investigar un fallo.
function verifyCachedResult(entry:string,options:LoaderOptions,ir:constRef<IrProject>):void{
 progressDetail("Verificando el resultado de la caché");let clean:LoaderOptions=options;clean.cacheDirectory="";
 let loader=new ModuleLoader(clean);const graph=loader.load(entry);const project=analyzeProject(graph,false);
 let diagnostics=project.graph.diagnostics;for(const d of project.binding.diagnostics)diagnostics.push(d);for(const d of project.checked.diagnostics)diagnostics.push(d);
 let expected=new IrProject();if(diagnostics.length==0)expected=lowerProject(project.graph,project.binding,project.checked,false);
 publishDiagnostics(diagnostics,expected);
 const actualText=formattedIr!=""?formattedIr:formatIr(ir);
 if(actualText!=formatIr(expected))driverError("ESTATIC_VERIFY_CACHE: la caché da un resultado distinto del análisis completo");
}
// Diagnósticos del análisis como incidencias del IR, sin repetir.
function publishDiagnostics(diagnostics:constRef<SourceDiagnostic[]>,ir:ref<IrProject>):void{
 let seen:string[]=[];for(const d of diagnostics){const key=d.file+":"+numberToString(d.token.offset)+":"+d.code+":"+d.message;if(!seen.includes(key)){seen.push(key);ir.diagnostics.push(new IrIssue(d.code,d.message,new IrSource("","",d.file,-1,d.token.offset,d.endToken.endOffset)));}}
}
let irWriter:number=-1;
function publishIr(path:string,key:string,text:string):void{if(publishRecord(path,key+"\n"+text))publishRecord(path+".key",key);}
function finishIrCache():void{if(irWriter>0)waitWorker(irWriter);irWriter=-1;}
function envDepsMatch(path:string):boolean{
 const snap=readSnapshot(path);if(snap.length<2||snap[1]!=""||snap[0]=="")return true;
 for(const line of snap[0].split("\n")){
  if(line=="")continue;const eq=line.indexOf("=");if(eq<=0)continue;
  const name=line.slice(0,eq);const expected=line.slice(eq+1,line.length);
  const current=environmentDefined(name)?"1:"+environment(name):"0:";
  if(current!=expected)return false;
 }
 return true;
}
function embedDepsMatch(path:string):boolean{
 const snap=readSnapshot(path);if(snap.length<2||snap[1]!=""||snap[0]=="")return true;
 for(const line of snap[0].split("\n")){
  if(line=="")continue;const tab=line.indexOf("\t");if(tab<=0)return false;
  const file=line.slice(0,tab);const expected=line.slice(tab+1,line.length);
  if(!exists(file)||fileMetadata(file)!=expected)return false;
 }
 return true;
}
let maxErrorsLimit:number=15;
let fixMode:boolean=false;
let fixDryRun:boolean=false;
let fixUnsafe:boolean=false;
function parseNonNegInt(text:string):number{
 if(text=="")return -1;
 let v:number=0;
 for(let k:number=0;k<text.length;k=k+1){
  const d:number=text.charCodeAt(k)-48;
  if(d<0||d>9)return -1;
  v=v*10+d;
 }
 return v;
}
function applyAutoFixes(ir:constRef<IrProject>,dryRun:boolean,includeUnsafe:boolean):number{
 let filesList:string[]=[];
 let fixFiles:string[]=[];
 let fixStarts:number[]=[];
 let fixEnds:number[]=[];
 let fixReps:string[]=[];
 let fixMsgs:string[]=[];
 for(const d of ir.diagnostics){
  const sugs:FixSuggestion[]=extractFixSuggestions(d.code,d.message);
  let chosen:number=-1;
  for(let idx:number=0;idx<sugs.length;idx=idx+1){if(sugs[idx].safe||includeUnsafe){chosen=idx;break;}}
  if(chosen>=0){
   const fPath:string=sugs[chosen].file;
   if(fPath!=""&&exists(fPath)){
    fixFiles.push(fPath);
    fixStarts.push(sugs[chosen].start);
    fixEnds.push(sugs[chosen].end);
    fixReps.push(sugs[chosen].replacement);
    fixMsgs.push(sugs[chosen].message);
    if(!filesList.includes(fPath))filesList.push(fPath);
   }
  }
 }
 let totalApplied:number=0;
 for(const path of filesList){
  let eStarts:number[]=[];
  let eEnds:number[]=[];
  let eReps:string[]=[];
  let eMsgs:string[]=[];
  for(let k:number=0;k<fixFiles.length;k=k+1){
   if(fixFiles[k]==path){
    eStarts.push(fixStarts[k]);
    eEnds.push(fixEnds[k]);
    eReps.push(fixReps[k]);
    eMsgs.push(fixMsgs[k]);
   }
  }
  // Ordenar descendente por offset de inicio para aplicar sin desplazar índices.
  for(let i:number=1;i<eStarts.length;i=i+1){
   const cs:number=eStarts[i];const ce:number=eEnds[i];const cr:string=eReps[i];const cm:string=eMsgs[i];
   let j:number=i-1;
   while(j>=0&&(eStarts[j]<cs||(eStarts[j]==cs&&eEnds[j]<ce))){
    eStarts[j+1]=eStarts[j];eEnds[j+1]=eEnds[j];eReps[j+1]=eReps[j];eMsgs[j+1]=eMsgs[j];
    j=j-1;
   }
   eStarts[j+1]=cs;eEnds[j+1]=ce;eReps[j+1]=cr;eMsgs[j+1]=cm;
  }
  let text:string=checkedRead(path);
  let applied:number=0;
  let lastStart:number=2147483647;
  let appliedMsgs:string[]=[];
  for(let i:number=0;i<eStarts.length;i=i+1){
   const s:number=eStarts[i];
   const eEnd:number=eEnds[i]>s?eEnds[i]:s;
   if(eEnd>lastStart)continue;
   const bStart:number=byteIndex(text,s);
   const bEnd:number=byteIndex(text,eEnd);
   if(bStart<0||bEnd<bStart||bEnd>text.length)continue;
   text=text.slice(0,bStart)+eReps[i]+text.slice(bEnd,text.length);
   lastStart=s;
   applied=applied+1;
   appliedMsgs.push(eMsgs[i]);
  }
  if(applied>0){
   if(!dryRun)checkedWrite(path,text);
   const prefix:string=dryRun?"[dry-run] ":"";
   print(prefix+"✓ "+numberToString(applied)+(applied==1?" arreglo aplicado":" arreglos aplicados")+" en "+displayPath(path));
   for(const m of appliedMsgs)print("  - "+m);
   totalApplied=totalApplied+applied;
  }
 }
 return totalApplied;
}
function sourceIr(entry:string,options:LoaderOptions,verbose:boolean,needIr:boolean):IrProject{
 const loadProfile=profileBegin();let loader=new ModuleLoader(options);const graph=loader.load(entry);profileEnd("load",loadProfile);for(let m:number=0;m<graph.modules.length;m=m+1)analyzedFiles.push(graph.modules[m].file);
 publishWatchList("");
 const irKey=irCacheKey(graph,options);
 // La clave está también aparte, para no leer un IR de cientos de MB que no sirve.
 const keySnapshot=irKey!=""?readSnapshot(irCachePath(options,entry)+".key"):[""];
 if(irKey!=""&&keySnapshot[0]==irKey&&envDepsMatch(irCachePath(options,entry)+".env")&&embedDepsMatch(irCachePath(options,entry)+".embed")){const snapshot=readSnapshot(irCachePath(options,entry));const newline=snapshot.length>=2&&snapshot[1]==""?snapshot[0].indexOf("\n"):-1;
  if(newline>0&&snapshot[0].slice(0,newline)==irKey){const cachedProfile=profileBegin();progressDetail("Sin cambios en las fuentes: se reutiliza el IR verificado");const text=snapshot[0].slice(newline+1,snapshot[0].length);
   // Solo comprobar (--check): no hace falta reconstruir el IR, basta su texto.
   if(environment("ESTATIC_VERIFY_CACHE")=="1"){formattedIr=text;let reused=new IrProject();verifyCachedResult(entry,options,reused);}
   // Si la vez anterior hubo avisos, hace falta el IR para repetirlos.
   const warned=readSnapshot(irCachePath(options,entry)+".avisos");if(!needIr&&warned[0]!=irKey){formattedIr=text;let empty=new IrProject();empty.success=true;profileEnd("ir-cache",cachedProfile);return empty;}
   const cached=parseIrProject(text);profileEnd("ir-cache",cachedProfile);if(cached.success&&cached.diagnostics.length==0){formattedIr=text;collectWarnings(cached,options.library);return cached;}}}const project=analyzeProject(graph,verbose||progressInteractive());
 for(const ef of project.checked.embeddedFiles){const c=canonicalFile(ef);const p=c!=""?c:ef;if(!analyzedFiles.includes(p))analyzedFiles.push(p);}
 let diagnostics=project.graph.diagnostics;for(const d of project.binding.diagnostics)diagnostics.push(d);for(const d of project.checked.diagnostics)diagnostics.push(d);
 let ir=new IrProject();if(diagnostics.length==0){progressDetail("Generando IR verificado");ir=lowerProject(project.graph,project.binding,project.checked,verbose||progressInteractive());}
 publishDiagnostics(diagnostics,ir);
 if(environment("ESTATIC_VERIFY_CACHE")=="1"&&graph.analysisCache!="")verifyCachedResult(entry,options,ir);
 if(ir.success&&ir.diagnostics.length==0)collectWarnings(ir,options.library);
 if(irKey!=""&&ir.success&&ir.diagnostics.length==0){
  if(warnings.length>0)writeText(irCachePath(options,entry)+".avisos",irKey);
  if(project.checked.envDeps.length>0)publishRecord(irCachePath(options,entry)+".env",project.checked.envDeps.join("\n"));
  else if(exists(irCachePath(options,entry)+".env"))remove(irCachePath(options,entry)+".env");
  if(project.checked.embeddedFiles.length>0){
   let embedLines:string[]=[];
   for(const ef of project.checked.embeddedFiles){const c=canonicalFile(ef);const p=c!=""?c:ef;embedLines.push(p+"\t"+fileMetadata(p));}
   publishRecord(irCachePath(options,entry)+".embed",embedLines.join("\n"));
  }else if(exists(irCachePath(options,entry)+".embed"))remove(irCachePath(options,entry)+".embed");
  // Al construir no hace falta el texto: un proceso hijo lo escribe en la caché
  // mientras este genera y compila el C++ (finishIrCache lo espera al final).
  if(needIr)irWriter=forkWorker();
  if(irWriter==0){publishIr(irCachePath(options,entry),irKey,formatIr(ir));finishWorker(0);}
  if(irWriter<0){formattedIr=formatIr(ir);publishIr(irCachePath(options,entry),irKey,formattedIr);}
 }
 if(jsonDiagnostics){progressFinish(ir.success&&ir.diagnostics.length==0);printJsonDiagnostics(ir);exitProcess(0);}
 if(!ir.success||ir.diagnostics.length>0){
  progressFinish(false);
  let seenKeys:string[]=[];
  let uniqueIdx:number[]=[];
  let fixableCount:number=0;
  for(let idx:number=0;idx<ir.diagnostics.length;idx=idx+1){
   const key:string=ir.diagnostics[idx].code+"|"+ir.diagnostics[idx].source.file+"|"+numberToString(ir.diagnostics[idx].source.start)+"|"+numberToString(ir.diagnostics[idx].source.end)+"|"+ir.diagnostics[idx].message;
   if(seenKeys.includes(key))continue;
   seenKeys.push(key);
   uniqueIdx.push(idx);
   const sugs:FixSuggestion[]=extractFixSuggestions(ir.diagnostics[idx].code,ir.diagnostics[idx].message);
   let hasSafe:boolean=false;
   for(const s of sugs)if(s.safe){hasSafe=true;break;}
   if(hasSafe)fixableCount=fixableCount+1;
  }
  if(fixMode){
   const fixed:number=applyAutoFixes(ir,fixDryRun,fixUnsafe);
   if(fixed>0){
    if(fixDryRun||fixed>=uniqueIdx.length){exitProcess(0);}
    let reLoader=new ModuleLoader(options);const reProject=analyzeProject(reLoader.load(entry),false);
    const remain=reProject.graph.diagnostics.length+reProject.binding.diagnostics.length+reProject.checked.diagnostics.length;
    exitProcess(remain>0?1:0);
   }
   printError(fixUnsafe?"etsc --fix: no hay arreglos automáticos disponibles para estos errores.":"etsc --fix: no hay arreglos automáticos seguros disponibles para estos errores (usa --fix --unsafe para renombrados sugeridos).");
  }
  const limit:number=(maxErrorsLimit>0&&uniqueIdx.length>maxErrorsLimit)?maxErrorsLimit:uniqueIdx.length;
  for(let k:number=0;k<limit;k=k+1){
   const idx:number=uniqueIdx[k];
   nodeSign(ir.diagnostics[idx].code,ir.diagnostics[idx].message,ir.diagnostics[idx].source.file);
   printError(renderDiagnostic(ir.diagnostics[idx].code,ir.diagnostics[idx].message,ir.diagnostics[idx].source.file,ir.diagnostics[idx].source.start,ir.diagnostics[idx].source.end));
   printError("");
  }
  const hidden:number=uniqueIdx.length-limit;
  driverError(renderSummary(uniqueIdx.length,hidden,fixableCount,entry)+nodeHint());
 }return ir;
}
// Escribe un fichero de tipos del editor, guardando el anterior como `.bak`.
// Las declaraciones de los modulos del runtime (`estatic:*`) van en otro
// fichero: `types/estatic.d.ts` es un modulo (usa `declare global`) y en un
// modulo TypeScript trata `declare module "x"` como una augmentacion, no como
// una declaracion ambiental; ese otro fichero es un script y si resuelve.
function writeTypesFile(target:string,contents:string):void{if(exists(target)){const previous=checkedRead(target);if(previous==contents)return;if(exists(target+".bak"))driverError("Ya existe "+target+".bak");checkedWrite(target+".bak",previous);}checkedWrite(target,contents);}
// La herencia necesita los objetos compartidos: { "node": true, "refObjects": false } quita las dos.
function inheritanceOn(compiler:constRef<JsonValue>):boolean{return modeOn(compiler,"inheritance")&&(jsonIsBool(jsonObjectGet(compiler,"inheritance"))||modeOn(compiler,"refObjects"));}
// init --node: la misma plantilla con "node": true, los tipos de Node para el editor y un ejemplo de Node.
function nodeTemplate(path:string,text:string):string{
 if(path=="estatic.config.json")return text.replace("\"enabled\": true,\n    \"command\"","\"enabled\": true,\n    \"node\": true,\n    \"command\"");
 if(path=="tsconfig.json")return text.replace("\"types\": []","\"types\": [\"node\"]");
 if(path=="src/main.ts")return "import { basename } from \"node:path\";\n\nfunction greet(name: string) {\n  return `Hola, ${name}`;\n}\n\nconsole.log(greet(process.argv[2] ?? basename(process.cwd())));\n";
 return text;
}
function initialize(root:string,directory:string,update:boolean,sources:boolean=true,node:boolean=false):void{
 const target=directory+"/types/estatic.d.ts";const types=checkedRead(root+"/types/estatic.d.ts");
 const moduleTarget=directory+"/types/estatic-modules.d.ts";const moduleTypes=checkedRead(root+"/types/estatic-modules.d.ts");
 if(update){writeTypesFile(target,types);writeTypesFile(moduleTarget,moduleTypes);return;}
 let templates=root+"/templates";if(!exists(templates))templates=root+"/native-cpp/templates";if(!exists(templates))driverError("Faltan las plantillas de instalación");// --no-src: el proyecto ya tiene su codigo; no se crea ni se comprueba src/.
 let paths:string[]=[];for(const path of files(templates))if(sources||!path.startsWith("src/"))paths.push(path);if(exists(target))driverError("No se sobrescribe "+target);if(exists(moduleTarget))driverError("No se sobrescribe "+moduleTarget);for(const path of paths)if(exists(directory+"/"+path))driverError("No se sobrescribe "+directory+"/"+path);for(const path of paths)if(path!="types/estatic.d.ts"&&path!="types/estatic-modules.d.ts")checkedWrite(directory+"/"+path,node?nodeTemplate(path,checkedRead(templates+"/"+path)):checkedRead(templates+"/"+path));checkedWrite(target,types);checkedWrite(moduleTarget,moduleTypes);
}
// #461: manda el último -O (compiler.flags y después --cxx-flag); sin ninguno, la base es -O0.
function optimizes(configured:string[],extra:string[]):boolean{let level="-O0";for(const flag of configured)if(flag.startsWith("-O"))level=flag;for(const flag of extra)if(flag.startsWith("-O"))level=flag;return level!="-O0";}
function warnUnoptimized():void{printError("etsc: aviso: compilando sin optimizar; usa --release");}
// --- Huella de entradas (#149, fase 3) ---------------------------------------
// Si nada de lo que determina el binario ha cambiado (fuentes, configuración,
// argumentos, etsc, runtime y compilador C++), build no analiza ni compila.
function buildKey(args:string[],configText:string,root:string,cxx:string,scratch:string):string{
 let text="etsc "+executable()+" "+fileMetadata(executable())+"\nroot "+root+" "+runtimeIdentity(root)+"\ncxx "+compilerIdentity(cxx,scratch)+"\nCXX "+environment("CXX")+"\nconfig "+configText+"\n";
 for(const arg of args)text=text+"arg "+arg+"\n";return contentHash(text);
}
function fingerprintText(key:string,inputs:string[],outputs:string[]):string{
 let text=key+"\n";for(const file of inputs)text=text+"in\t"+file+"\t"+fileMetadata(file)+"\n";for(const file of outputs)text=text+"out\t"+file+"\t"+fileMetadata(file)+"\n";return text;
}
// Vigente si la clave coincide y cada fichero sigue con la misma metadata.
function fingerprintCurrent(path:string,key:string):boolean{
 if(!exists(path))return false;const lines=readText(path).split("\n");if(lines.length<2||lines[0]!=key)return false;let outputs=0;
 for(let k:number=1;k<lines.length;k=k+1){if(lines[k]=="")continue;const fields=lines[k].split("\t");if(fields.length!=3)return false;if(!exists(fields[1])||fileMetadata(fields[1])!=fields[2])return false;if(fields[0]=="out")outputs=outputs+1;}
 return outputs>0;
}
// --- Compilación C++ con caché de objetos del runtime (#149, fase 1) -------
// Los .cpp del runtime (libuv, red, httplib, regex) no cambian entre
// compilaciones: cada uno se compila a un .o guardado en la caché de usuario
// con una huella de todo lo que lo determina (compilador, flags, fuente y
// ficheros del runtime). El programa se compila a su propio .o y se enlaza.
// flags: comunes a todo (base, del proyecto e -I). programFlags: los que solo
// necesita el programa por las cabeceras que incluye. sourceFlags[k]: los que
// necesita cada fuente del runtime. Así un objeto del runtime no depende de qué
// otras APIs use el programa y se comparte entre proyectos.
// archived[k] (#377): la fuente plan.sources[k] es parte del runtime dividido en
// .hpp + .cpp y su objeto va a un .a, del que el enlazador solo saca lo usado.
class CppPlan{flags:string[];programFlags:string[];sources:string[];sourceFlags:string[][];archived:boolean[];libraries:string[];pchHeader:string;programUnits:number;constructor(){this.flags=[];this.programFlags=[];this.sources=[];this.sourceFlags=[];this.archived=[];this.libraries=[];this.pchHeader="";this.programUnits=1;}}
// Implementación del runtime dividido (#377, runtime/ets_api.hpp). Con
// -DETS_RUNTIME_PRECOMPILED las cabeceras solo declaran y estas fuentes se
// compilan una vez (caché de objetos del runtime) y se enlazan desde un .a.
const precompiledRuntimeFlag:string="-DETS_RUNTIME_PRECOMPILED";
// Cada fuente se compila solo si el programa usa su backend: las de libuv
// necesitan <uv.h>; las de TLS, OpenSSL, y las de curl, libcurl. Las dependencias
// se toman de <raiz>/build/libs/<nombre> (las compila install.sh, #485) y, si no
// estan (un checkout de desarrollo), de las del sistema.
class HeaderBackends{libuv:boolean;curl:boolean;tls:boolean;openssl:boolean;zlib:boolean;httplib:boolean;drogon:boolean;regex:boolean;constructor(){this.libuv=false;this.curl=false;this.tls=false;this.openssl=false;this.zlib=false;this.httplib=false;this.drogon=false;this.regex=false;}}
function headerBackends(result:constRef<IrCppResult>,root:string):HeaderBackends{
 let out=new HeaderBackends();
 out.libuv=result.runtimeBackends.libuv;out.curl=result.runtimeBackends.curl;out.tls=result.runtimeBackends.tls;
 let queue:string[]=[];let seen:string[]=[];
 for(const h of result.headers)if(!seen.includes(h)){seen.push(h);queue.push(h);}
 for(let at:number=0;at<queue.length;at=at+1){
  const h=queue[at];
  if(h=="runtime/ets_http_httplib.hpp")out.httplib=true;
  if(h=="runtime/ets_http_drogon.hpp"){out.drogon=true;out.openssl=true;out.zlib=true;}
  if(h=="runtime/ets_regex.hpp")out.regex=true;
  if(h=="runtime/ets_tls.hpp"){out.tls=true;out.openssl=true;}
  if(h=="runtime/ets_http_curl_client.hpp"||h=="runtime/ets_http_curl_async.hpp"||h=="runtime/ets_http_curl_detail.hpp"){out.curl=true;out.libuv=true;}
  if(h=="runtime/ets_event_loop_libuv.hpp"||h=="runtime/ets_event_loop_libuv_api.hpp"||h=="runtime/ets_file.hpp"||h=="runtime/ets_child_process.hpp"||h=="runtime/ets_async.hpp"||h=="runtime/ets_net.hpp"||h=="runtime/ets_timer.hpp"||h=="runtime/ets_dns.hpp"||h=="runtime/ets_fs_watcher.hpp"||h=="runtime/ets_worker.hpp")out.libuv=true;
  if(h=="runtime/lib/node/crypto.hpp")out.openssl=true;
  if(h=="runtime/lib/node/zlib.hpp")out.zlib=true;
  if(!h.startsWith("runtime/")||h.startsWith("runtime/external/"))continue;
  const full=root+"/"+h;if(!exists(full))continue;
  const dir=parent(h);
  for(const raw of readText(full).split("\n")){
   const line=raw.trim();if(!line.startsWith("#include"))continue;
   const rest=line.slice(8,line.length).trim();
   if(rest.startsWith("<")){
    const close=rest.indexOf(">",1);if(close<0)continue;
    const inc=rest.slice(1,close);
    if(inc=="uv.h")out.libuv=true;
    else if(inc.startsWith("curl/"))out.curl=true;
    else if(inc.startsWith("openssl/"))out.openssl=true;
    else if(inc=="zlib.h")out.zlib=true;
   }else if(rest.startsWith("\"")){
    const close=rest.indexOf("\"",1);if(close<0)continue;
    const inc=rest.slice(1,close);
    let resolved=inc;
    if(!inc.startsWith("runtime/")&&dir!="."&&dir!="")resolved=normalizePath(dir+"/"+inc);
    if(resolved.startsWith("./"))resolved=resolved.slice(2,resolved.length);
    if(!seen.includes(resolved)){seen.push(resolved);queue.push(resolved);}
   }
  }
 }
 if(out.tls||out.curl||out.drogon)out.openssl=true;
 if(out.curl||out.drogon)out.zlib=true;
 return out;
}
function precompiledRuntimeSources(backends:constRef<HeaderBackends>):string[]{
 let sources:string[]=["ets_core.cpp","ets_io.cpp","ets_runtime.cpp","ets_net_sync.cpp","ets_process.cpp","ets_terminal.cpp"];
 if(backends.libuv){const uv:string[]=["ets_file_sync.cpp","ets_file_async.cpp","ets_net.cpp","ets_net_async.cpp","ets_timer.cpp"];for(const source of uv)sources.push(source);}
 if(backends.tls){sources.push("ets_tls.cpp");sources.push("ets_tls_async.cpp");}
 if(backends.curl){sources.push("ets_http_curl_client.cpp");sources.push("ets_http_curl_async.cpp");sources.push("lib/fetch.cpp");}
 return sources;
}
// archives (#215): los .a de las librerías, justo después de los objetos del programa.
// precompiledRuntime (#377): con --release el runtime va header-only, para que
// el optimizador pueda hacer inline de todo; al desarrollar se usa el .a.
function cppPlan(result:constRef<IrCppResult>,root:string,cxx:string,flags:string[],archives:string[],precompiledRuntime:boolean):CppPlan{
 const backends=headerBackends(result,root);
 let plan=new CppPlan();for(const archive of archives)plan.libraries.push(archive);const throwing:boolean=result.capabilities.includes("exceptions");let base:string[]=[cxx,"-std=c++20","-O0","-pipe","-pthread",throwing?"-fexceptions":"-fno-exceptions","-I"+root];if(throwing)base.push("-DETS_EXCEPTIONS");for(const flag of base)plan.flags.push(flag);if(precompiledRuntime)plan.flags.push(precompiledRuntimeFlag);for(const flag of flags)if(!throwing||flag!="-fno-exceptions")plan.flags.push(flag);
 const noFlags:string[]=[];if(precompiledRuntime)for(const source of precompiledRuntimeSources(backends)){plan.sources.push(root+"/runtime/"+source);plan.sourceFlags.push(noFlags);plan.archived.push(true);}
 if(backends.libuv){const uv=root+"/build/libs/libuv";const none:string[]=[];if(exists(uv+"/include/uv.h"))plan.flags.push("-I"+uv+"/include");plan.sources.push(root+"/runtime/runtime_ets_libuv.cpp");plan.sourceFlags.push(none);plan.archived.push(false);plan.sources.push(root+"/runtime/runtime_ets_net_libuv.cpp");plan.sourceFlags.push(none);plan.archived.push(false);plan.libraries.push(exists(uv+"/lib/libuv.a")?uv+"/lib/libuv.a":"-luv");plan.libraries.push("-ldl");plan.libraries.push("-lrt");}
 if(backends.httplib){plan.programFlags.push("-DCPPHTTPLIB_NO_EXCEPTIONS");plan.sources.push(root+"/runtime/external/httplib/httplib.cc");plan.sourceFlags.push(["-DCPPHTTPLIB_NO_EXCEPTIONS"]);plan.archived.push(false);}
 if(backends.regex){plan.sources.push(root+"/runtime/ets_regex_compile.cpp");plan.sourceFlags.push(["-fexceptions"]);plan.archived.push(false);plan.programFlags.push("-fexceptions");}
 if(backends.zlib){const zlib:string=root+"/build/libs/zlib";if(exists(zlib+"/include/zlib.h")&&exists(zlib+"/lib/libz.a")){plan.flags.push("-I"+zlib+"/include");plan.libraries.push("-L"+zlib+"/lib");}}
 if(backends.curl||backends.drogon){const uuid:string=root+"/build/libs/uuid";if(exists(uuid+"/lib/libuuid.a"))plan.libraries.push("-L"+uuid+"/lib");}
 const sslPrefix:string=root+"/build/libs/openssl";
 if(backends.openssl&&exists(sslPrefix+"/include/openssl/ssl.h")&&exists(sslPrefix+"/lib/libssl.a")){plan.flags.push("-I"+sslPrefix+"/include");plan.libraries.push("-L"+sslPrefix+"/lib");}
 if(backends.drogon){plan.programFlags.push("-fexceptions");plan.flags.push("-I/usr/include/jsoncpp");const drogon=root+"/build/libs/drogon";if(exists(drogon+"/include/drogon/drogon.h"))plan.flags.push("-I"+drogon+"/include");if(exists(drogon+"/lib/libdrogon.a"))plan.libraries.push("-L"+drogon+"/lib");const dependencies:string[]=["-ldrogon","-ltrantor","-ljsoncpp","-luuid","-lz","-lssl","-lcrypto","-lresolv","-ldl"];for(const dependency of dependencies)plan.libraries.push(dependency);}
 if(backends.tls){plan.libraries.push("-lssl");plan.libraries.push("-lcrypto");}if(backends.curl){const curl:string=root+"/build/libs/curl";if(exists(curl+"/include/curl/curl.h")&&exists(curl+"/lib/libcurl.a")){plan.flags.push("-I"+curl+"/include");plan.libraries.push(curl+"/lib/libcurl.a");const curlDependencies:string[]=["-lssl","-lcrypto","-lz","-ldl","-lpthread"];for(const dependency of curlDependencies)plan.libraries.push(dependency);}else plan.libraries.push("-lcurl");}
 for(const link of result.links)if(!plan.libraries.includes(link))plan.libraries.push(link);
 return plan;
}
// Directorio de la caché de objetos del runtime: ESTC_OBJECT_CACHE, o
// $XDG_CACHE_HOME/estc/objects, o ~/.cache/estc/objects. Vacío = sin caché.
function runtimeObjectCache():string{
 let directory=environment("ESTC_OBJECT_CACHE");if(directory=="off")return "";
 if(directory==""){const xdg=environment("XDG_CACHE_HOME");const home=environment("HOME");if(xdg!="")directory=xdg+"/estc/objects";else if(home!="")directory=home+"/.cache/estc/objects";}
 if(directory==""||!directories(directory))return "";return directory;
}
// Identidad del compilador C++: su salida de --version (cambia al actualizarlo), memorizada en memoria.
let cachedCompilerKey:string="";let cachedCompilerText:string="";
function compilerIdentity(cxx:string,scratch:string):string{
 if(cachedCompilerKey==cxx&&cachedCompilerText!="")return cachedCompilerText;
 const file=scratch+".cxx-version";const pid=launch([cxx,"--version"],file,"/dev/null");if(pid<0)return cxx;let status=poll(pid);while(status<0){pause(2);status=poll(pid);}
 const text=readText(file);remove(file);cachedCompilerKey=cxx;cachedCompilerText=cxx+"\n"+text;return cachedCompilerText;
}
// Huella de los ficheros del runtime instalado: ruta, tamaño y fecha de cada
// fuente o cabecera. La instalación es inmutable; en un checkout de desarrollo
// cualquier edición cambia la fecha y con ella la huella.
function runtimeIdentity(root:string):string{
 let text="";for(const path of files(root+"/runtime")){if(path.endsWith(".hpp")||path.endsWith(".h")||path.endsWith(".cpp")||path.endsWith(".cc")||path.endsWith(".c"))text=text+path+" "+fileMetadata(root+"/runtime/"+path)+"\n";}
 return contentHash(text);
}
// Lanza todos los comandos a la vez y espera a que acaben. Devuelve el primer
// estado distinto de cero (o 0).
// Ejecuta los comandos en paralelo, con como mucho `compileJobs()` a la vez
// (#178: con una unidad por módulo puede haber decenas de g++).
function executeAll(commands:string[][]):number{
 const limit:number=compileJobs();let pids:number[]=[];let statuses:number[]=[];for(const command of commands){pids.push(-1);statuses.push(-1);}
 let next:number=0;let running:number=0;let done:number=0;
 while(done<commands.length){
  while(running<limit&&next<commands.length){progressDetail(commands[next].join(" "));const pid=launch(commands[next]);if(pid<0)driverError(hostError());pids[next]=pid;next=next+1;running=running+1;}
  let finished:boolean=false;
  for(let k:number=0;k<next;k=k+1){if(statuses[k]<0){const status=poll(pids[k]);if(status>=0){statuses[k]=status;running=running-1;done=done+1;finished=true;}}}
  if(!finished){progressTick();pause(5);}
 }
 for(const status of statuses)if(status!=0)return status;return 0;
}
// Procesos de compilación en paralelo: ETSC_CXX_JOBS o min(procesadores, RAM disponible / 3.5 GB).
function availableMemoryKb():number{
 if(!exists("/proc/meminfo"))return 0;
 const info:string=readText("/proc/meminfo");let freeKb:number=0;
 for(const line of info.split("\n")){
  if(line.startsWith("MemAvailable:")||line.startsWith("MemFree:")){
   const parts:string[]=line.split(" ");
   for(let k:number=1;k<parts.length;k=k+1){
    if(parts[k]=="")continue;
    let digits:number=0;let ok:boolean=true;
    for(let i:number=0;i<parts[k].length;i=i+1){const c:number=parts[k].charCodeAt(i);if(c<48||c>57){ok=false;break;}digits=digits*10+c-48;}
    if(ok&&digits>0){if(line.startsWith("MemAvailable:"))return digits;freeKb=digits;}
    break;
   }
  }
 }
 return freeKb;
}
function compileJobs():number{
 const text=environment("ETSC_CXX_JOBS");if(text!=""){const value=JSON.parseValue(text);if(jsonIsNumber(value)&&jsonAsNumber(value)>=1)return Math.floor(jsonAsNumber(value));}
 let jobs:number=processors();if(jobs<1)jobs=1;
 const memKb:number=availableMemoryKb();
 if(memKb>0){const byMem:number=Math.floor(memKb/3670016);const cap:number=byMem>=1?byMem:1;if(jobs>cap)jobs=cap;}
 return jobs;
}
function fastLinkerFlag(links:constRef<string[]>):string{
 if(exists("/System/Library"))return "";
 for(const f of links)if(f.startsWith("-fuse-ld="))return "";
 if(exists("/usr/bin/ld.mold")||exists("/usr/local/bin/ld.mold"))return "-fuse-ld=mold";
 if(exists("/usr/bin/ld.lld")||exists("/usr/local/bin/ld.lld"))return "-fuse-ld=lld";
 return "";
}
function linkCommand(plan:constRef<CppPlan>,objects:string[],links:string[],binary:string):string[]{
 let command:string[]=[];for(const flag of plan.flags)command.push(flag);for(const flag of plan.programFlags)command.push(flag);const fastLd:string=fastLinkerFlag(links);if(fastLd!="")command.push(fastLd);for(const object of objects)command.push(object);for(const library of plan.libraries)command.push(library);for(const link of links)command.push(link);command.push("-o");command.push(binary);return command;
}
// --- Cabecera precompilada compuesta según el uso (#149, fase 2) -----------
// GCC admite una sola PCH por unidad, así que se compone una por combinación:
// las líneas #include que el backend pone al principio del C++ generado (las
// del runtime que el programa usa) más los flags. Se busca primero en la
// instalación (<root>/build/pch) y después en la caché del usuario; si no
// existe, el programa se compila sin ella y la PCH se crea en paralelo para el
// siguiente build.
function generatedIncludes(cpp:string):string[]{
 let lines:string[]=[];for(const line of readText(cpp).split("\n")){if(line.startsWith("#include")){lines.push(line);continue;}if(line==""||line.startsWith("//")||line=="#pragma once")continue;break;}return lines;
}
// Identidad de las cabeceras que entran en la PCH: su ruta y su fecha/tamaño.
// Sin ella, una PCH vieja se reutilizaba tras cambiar una cabecera fuera de
// runtime/ (p. ej. compiler/modules/platform.hpp) y el build fallaba (#340).
function includesIdentity(root:string,includes:string[]):string{
 let text="";for(const line of includes){const open=line.indexOf("\"",0);const close=open>=0?line.indexOf("\"",open+1):-1;if(open<0||close<0)continue;const path=line.slice(open+1,close);const file=exists(path)?path:root+"/"+path;if(exists(file))text=text+path+" "+fileMetadata(file)+"\n";}
 return text;
}
// Cabecera precompilada del runtime (#450): la misma para todos los programas
// (solo cambia si el programa es asíncrono), así la instalación la deja hecha y
// cada proyecto la reutiliza. Lo que una unidad use además (lib/fs.hpp, red...)
// se analiza aparte: las cabeceras del runtime ya solo declaran.
const pchBase:string[]=["#include <array>","#include <tuple>","#include <functional>","#include <iterator>","#include <variant>","#include \"runtime/ets_runtime.hpp\"","#include \"runtime/ets_ir.hpp\"","#include \"runtime/ets_result.hpp\""];
function runtimePchLines(includes:constRef<string[]>):string[]{
 let lines:string[]=[];for(const line of pchBase)lines.push(line);
 if(includes.includes("#include \"runtime/ets_async.hpp\""))lines.push("#include \"runtime/ets_async.hpp\"");
 if(includes.includes("#include \"runtime/ets_collections.hpp\""))lines.push("#include \"runtime/ets_collections.hpp\"");
 if(includes.includes("#include \"runtime/ets_any.hpp\""))lines.push("#include \"runtime/ets_any.hpp\"");
 return lines;
}
function pchArtifact(header:string,compiler:string):string{return header+(compiler.includes("clang",0)?".pch":".gch");}
// Deja solo las `keep` PCH usadas más recientemente en la caché del usuario.
function prunePch(directory:string,keep:number):void{
 let keys:string[]=[];let times:string[]=[];
 for(const file of files(directory)){if(!(file.endsWith(".gch")||file.endsWith(".pch")))continue;const slash=file.indexOf("/",0);if(slash<0)continue;const fields=fileMetadata(directory+"/"+file).split("|");keys.push(file.slice(0,slash));times.push(fields.length>1?fields[1]:"");}
 while(keys.length>keep){
  // Fechas "segundos:nanosegundos" de la misma longitud: el orden de texto es el temporal.
  let oldest=0;for(let k:number=1;k<keys.length;k=k+1)if(times[k].localeCompare(times[oldest])<0)oldest=k;
  const dir=directory+"/"+keys[oldest];for(const file of files(dir))remove(dir+"/"+file);remove(dir);
  let restKeys:string[]=[];let restTimes:string[]=[];for(let k:number=0;k<keys.length;k=k+1)if(k!=oldest){restKeys.push(keys[k]);restTimes.push(times[k]);}keys=restKeys;times=restTimes;
 }
}
function compileCommand(plan:constRef<CppPlan>,index:number,source:string,object:string):string[]{
 let command:string[]=[];for(const flag of plan.flags)command.push(flag);if(index<plan.programUnits){for(const flag of plan.programFlags)command.push(flag);if(plan.pchHeader!=""){command.push("-include");command.push(plan.pchHeader);}}else{for(const flag of plan.sourceFlags[index-plan.programUnits])command.push(flag);}command.push("-c");command.push(source);command.push("-o");command.push(object);return command;
}
// Objetos de compilación:
// - runtime: primero los preparados en la instalación (<root>/build/objects, de
//   solo lectura, comunes a todos los usuarios); si no, la caché del usuario.
// - programa: en la caché del proyecto, por huella del C++ generado; si el C++
//   no cambia (comentarios, espacios…), no se vuelve a compilar.
// Contenido de las cabeceras forzadas con `-include X` (#143): si cambian,
// los objetos cacheados que las incluyen dejan de valer.
function includedHeaders(flags:string[]):string{
 let text="";for(let k:number=0;k<flags.length;k=k+1){let header="";if(flags[k]=="-include"&&k+1<flags.length)header=flags[k+1];else if(flags[k].startsWith("-include")&&flags[k].length>8)header=flags[k].slice(8,flags[k].length);
  if(header!="")text=text+header+"\n"+(exists(header)?contentHash(readText(header)):"missing")+"\n";}
 return text;
}
// #444: cabeceras propias (de librerías, por -I) que el programa incluye, también las que ellas incluyen.
// Su contenido entra en la clave de los objetos del programa y de las librerías; las del runtime y las del
// sistema no (las cubre runtimeIdentity o no son del proyecto).
function headerDependencies(texts:string[],flags:string[],root:string):string{
 let dirs:string[]=[];
 for(let k:number=0;k<flags.length;k=k+1){let dir="";if(flags[k]=="-I"&&k+1<flags.length)dir=flags[k+1];else if(flags[k].startsWith("-I")&&flags[k].length>2)dir=flags[k].slice(2,flags[k].length);
  if(dir!=""&&dir!=root&&!dir.startsWith(root+"/runtime")&&!dirs.includes(dir))dirs.push(dir);}
 if(dirs.length==0)return "";
 let visited:string[]=[];let text="";let queue:string[]=[];let queueDirs:string[]=[];
 for(const t of texts){queue.push(t);queueDirs.push("");}
 for(let head:number=0;head<queue.length&&visited.length<512;head=head+1){
  for(const line of queue[head].split("\n")){
   if(!line.startsWith("#include"))continue;
   let open=line.indexOf("\"",0);let closing="\"";const angle=line.indexOf("<",0);
   if(open<0||(angle>=0&&angle<open)){open=angle;closing=">";}
   if(open<0)continue;const close=line.indexOf(closing,open+1);if(close<0)continue;
   const name=line.slice(open+1,close);
   let found="";
   if(queueDirs[head]!=""&&closing=="\""&&exists(queueDirs[head]+"/"+name))found=queueDirs[head]+"/"+name;
   if(found=="")for(const dir of dirs)if(exists(dir+"/"+name)){found=dir+"/"+name;break;}
   if(found==""||visited.includes(found))continue;
   visited.push(found);const content=readText(found);text=text+found+" "+contentHash(content)+"\n";queue.push(content);queueDirs.push(parent(found));
  }
 }
 return text;
}
// --explain-perf (#509): de la copia más cara a la más barata, con el cambio que la evita.
// Los offsets son unidades UTF-16: con acentos no coinciden con los bytes de la cadena.
function sourcePosition(file:string,text:string,offset:number):string{
 let line:number=1;let column:number=1;const end:number=byteIndex(text,offset);
 for(let k:number=0;k<end;k=k+1){const code:number=text.charCodeAt(k);if(code==10){line=line+1;column=1;}else if(code<128||code>=192)column=column+1;}
 return displayPath(file)+":"+numberToString(line)+":"+numberToString(column);
}
function sourceSlice(text:string,start:number,end:number):string{return text.slice(byteIndex(text,start),byteIndex(text,end));}
function printCopies(notes:CopyNote[]):void{
 if(notes.length==0){print("Sin copias evitables: ningún valor grande se copia para un parámetro que solo se lee.");return;}
 for(const note of notes){
  const text=readText(note.source.file);const target=readText(note.parameterSource.file);
  // El tipo, tal como está escrito en la declaración del parámetro.
  const declaration=sourceSlice(target,note.parameterSource.start,note.parameterSource.end);const colon=declaration.indexOf(":");let written=colon>=0?declaration.slice(colon+1,declaration.length).trim():note.shape;
  const value=written.indexOf(" = ");if(value>=0)written=written.slice(0,value).trim();
  print(`${sourcePosition(note.source.file,text,note.source.start)}: ${sourceSlice(text,note.source.start,note.source.end)} se copia entero al llamar a ${note.callee}${note.looped?", en cada vuelta del bucle":""} (${written})`);
  print(`    arreglo: ${note.callee} solo lee ${note.parameter}; decláralo ${note.parameter}: constRef<${written}> en ${sourcePosition(note.parameterSource.file,target,note.parameterSource.start)}`);
 }
 print(`${notes.length} ${notes.length==1?"copia evitable":"copias evitables"}`);
}
// --tree (#512): cada función y dato en su sección; el enlazador descarta los que nadie usa y los símbolos.
function treeCompileFlags():string[]{return ["-ffunction-sections","-fdata-sections","-fvisibility=hidden"];}
function treeLinkFlags():string[]{const macos:boolean=exists("/System/Library");return macos?["-Wl,-dead_strip","-Wl,-x"]:["-Wl,--gc-sections","-Wl,--as-needed","-s"];}
function compileCpp(result:constRef<IrCppResult>,cpp:string,binary:string,root:string,cxx:string,flags:string[],links:string[],cacheObjects:boolean,projectCache:string,unity:boolean,archives:string[],precompiledRuntime:boolean):void{
 if(!directories(parent(binary)))driverError(hostError());progressStart("Preparando runtime");let plan=cppPlan(result,root,cxx,flags,archives,precompiledRuntime);
 // Modo por módulo (#178): cabecera común + una unidad por módulo en <cpp>.units/;
 // cada unidad es un objeto con su propia clave. --unity compila solo `cpp`.
 let units:string[]=[cpp];let includeSource:string=cpp;
 // Paso 3b (#192): cabecera de cada unidad y cabeceras propias de las librerías.
 let unitHeaders:string[]=[];let unitModules:string[]=[];let libraryNames:string[]=[];let libraryRoots:string[]=[];let libraryTexts:string[]=[];
 if(!unity&&result.units.length>0){
  // Copias locales: escribir archivos es un efecto opaco y no puede ocurrir
  // mientras se presta `result`.
  let header:string=result.header;let unitNames:string[]=[];let unitTexts:string[]=[];
  for(const unit of result.units){unitNames.push(unit.name);unitTexts.push(unit.text);unitHeaders.push(unit.header);unitModules.push(unit.module);}
  for(const library of result.libraries){libraryNames.push(library.name);libraryRoots.push(library.root);libraryTexts.push(library.text);}
  const directory=cpp+".units";if(!directories(directory))driverError(hostError());
  writeIfChanged(directory+"/program.hpp",header);units=[];includeSource=directory+"/program.hpp";
  let keep:string[]=["program.hpp"];for(let k:number=0;k<libraryNames.length;k=k+1){writeIfChanged(directory+"/"+libraryNames[k],libraryTexts[k]);keep.push(libraryNames[k]);}
  for(let k:number=0;k<unitNames.length;k=k+1){writeIfChanged(directory+"/"+unitNames[k],unitTexts[k]);units.push(directory+"/"+unitNames[k]);keep.push(unitNames[k]);}
  for(const file of files(directory))if(!keep.includes(file))remove(directory+"/"+file);
  plan.programUnits=units.length;
 }
 const userCache=cacheObjects?runtimeObjectCache():"";const shipped=root+"/build/objects";
 const programCache=cacheObjects&&projectCache!=""&&directories(projectCache+"/objects")?projectCache+"/objects":"";
 if(userCache==""&&programCache==""&&!(cacheObjects&&exists(shipped))){
  // Sin caché: una sola llamada, como siempre. El runtime vuelve a ser
  // header-only (#377): sin caché no hay dónde guardar el .a.
  plan.flags=withoutFlag(plan.flags,precompiledRuntimeFlag);
  let sources:string[]=[];for(const unit of units)sources.push(unit);for(let k:number=0;k<plan.sources.length;k=k+1)if(!plan.archived[k])sources.push(plan.sources[k]);
  progressStart("Compilando y enlazando C++");const status=executeAll([linkCommand(plan,sources,links,binary)]);
  if(status!=0)driverError(cxx+" terminó con "+numberToString(status),status);if(!exists(binary))driverError("El compilador no creó "+binary);return;
 }
 const identity=contentHash(compilerIdentity(cxx,binary)+"\n"+plan.flags.join("\n")+"\n"+includedHeaders(plan.flags)+includedHeaders(plan.programFlags)+runtimeIdentity(root));
 // targets[k]: objeto a enlazar; build[k]: hay que compilarlo; publish[k]: ruta
 // final si se compila a un temporal; drop[k]: borrar al acabar (sin caché).
 let sources:string[]=[];for(const unit of units)sources.push(unit);for(const source of plan.sources)sources.push(source);
 let targets:string[]=[];let build:boolean[]=[];let publish:string[]=[];let drop:boolean[]=[];
 // La clave de una unidad del programa incluye la cabecera común: si cambian
 // tipos o firmas se recompilan todas; si cambia un cuerpo, solo la suya.
 const headerText:string=includeSource!=cpp?readText(includeSource):"";
 // Cabeceras de librerías (-I) que usa el programa: si cambian, los objetos del programa y de las librerías no valen.
 let dependencyTexts:string[]=[headerText];for(const text of libraryTexts)dependencyTexts.push(text);for(const unit of units)dependencyTexts.push(readText(unit));
 const dependencies:string=headerDependencies(dependencyTexts,plan.flags,root);
 for(let k:number=0;k<sources.length;k=k+1){
  if(k<plan.programUnits){
   // Unidad de una librería: su clave solo depende de su cabecera y su texto (no
   // de la ruta ni del resto del proyecto) y el objeto se guarda junto a la
   // librería, así se reutiliza entre compilaciones y proyectos.
   let libraryIndex:number=-1;if(k<unitHeaders.length)for(let m:number=0;m<libraryNames.length;m=m+1)if(libraryNames[m]==unitHeaders[k])libraryIndex=m;
   // Módulos de estatic: y del preludio (#377): el objeto va a los de la
   // instalación (los precompila install.sh) o a la caché del usuario.
   if(cacheObjects&&libraryIndex>=0&&libraryRoots[libraryIndex].startsWith(root+"/runtime/")){
    const name="lib-"+contentHash(identity+"\n"+plan.programFlags.join("\n")+"\n"+libraryTexts[libraryIndex]+"\n"+readText(sources[k]))+".o";
    if(exists(shipped+"/"+name)){targets.push(shipped+"/"+name);build.push(false);publish.push("");drop.push(false);continue;}
    if(userCache!=""){targets.push(userCache+"/"+name);build.push(!exists(userCache+"/"+name));publish.push(userCache+"/"+name);drop.push(false);continue;}
   }
   if(cacheObjects&&libraryIndex>=0&&directories(libraryRoots[libraryIndex]+"/.estatic-cache/objects")){
    const object=libraryRoots[libraryIndex]+"/.estatic-cache/objects/lib-"+contentHash(identity+"\n"+plan.programFlags.join("\n")+"\n"+libraryTexts[libraryIndex]+"\n"+dependencies+"\n"+readText(sources[k]))+".o";
    targets.push(object);build.push(!exists(object));publish.push(object);drop.push(false);continue;
   }
   // Módulos de runtime/ cuando comparten program.hpp (p. ej. --node / --ref-objects): cachear por contenido en userCache.
   if(cacheObjects&&userCache!=""&&k<unitModules.length&&unitModules[k].startsWith(root+"/runtime/")){
    const name="rt-"+contentHash(identity+"\n"+plan.programFlags.join("\n")+"\n"+headerText+"\n"+readText(sources[k]))+".o";
    targets.push(userCache+"/"+name);build.push(!exists(userCache+"/"+name));publish.push(userCache+"/"+name);drop.push(false);continue;
   }
   // Con cabecera propia (#377) la clave depende de ella y no de program.hpp:
   // cambiar un tipo de otro módulo no recompila esta unidad si no lo usa.
   if(programCache!=""){const object=programCache+"/program-"+contentHash(identity+"\n"+plan.programFlags.join("\n")+"\n"+sources[k]+"\n"+(libraryIndex>=0?libraryTexts[libraryIndex]:headerText)+"\n"+dependencies+"\n"+readText(sources[k]))+".o";targets.push(object);build.push(!exists(object));publish.push(object);drop.push(false);}
   else{targets.push(binary+".unit"+numberToString(k)+".o");build.push(true);publish.push("");drop.push(true);}
   continue;
  }
  const name=contentHash(identity+"\n"+plan.sourceFlags[k-plan.programUnits].join("\n")+"\n"+sources[k]+"\n"+fileMetadata(sources[k]))+".o";
  if(cacheObjects&&exists(shipped+"/"+name)){targets.push(shipped+"/"+name);build.push(false);publish.push("");drop.push(false);}
  else if(userCache!=""){targets.push(userCache+"/"+name);build.push(!exists(userCache+"/"+name));publish.push(userCache+"/"+name);drop.push(false);}
  else{targets.push(binary+".runtime"+numberToString(k)+".o");build.push(true);publish.push("");drop.push(true);}
 }
 let pchPid:number=-1;let pchPartial="";let pchFinal="";
 let buildsProgram:boolean=false;for(let k:number=0;k<plan.programUnits;k=k+1)if(build[k])buildsProgram=true;
 if(buildsProgram){
  const generated=generatedIncludes(includeSource);const compiler=compilerIdentity(cxx,binary);
  if(generated.length>0){
   const includes=runtimePchLines(generated);
   const key=contentHash(identity+"\n"+plan.programFlags.join("\n")+"\n"+includes.join("\n")+"\n"+includesIdentity(root,includes));
   const shippedHeader=shipped+"/../pch/"+key+"/pch.hpp";
   if(cacheObjects&&exists(pchArtifact(shippedHeader,compiler)))plan.pchHeader=shippedHeader;
   else if(userCache!=""&&directories(userCache+"/../pch/"+key)){
    const header=userCache+"/../pch/"+key+"/pch.hpp";if(!exists(header))checkedWrite(header,includes.join("\n")+"\n");
    if(exists(pchArtifact(header,compiler)))plan.pchHeader=header;
    else{pchFinal=pchArtifact(header,compiler);pchPartial=pchFinal+"."+numberToString(now())+".tmp";let command:string[]=[];for(const flag of plan.flags)command.push(flag);for(const flag of plan.programFlags)command.push(flag);command.push("-x");command.push("c++-header");command.push(header);command.push("-o");command.push(pchPartial);
     // #361: crear la PCH primero compensa cuando hay muchas unidades por
     // compilar: cuesta ~2 veces analizar la cabecera, y en paralelo cada núcleo
     // la analizaría una vez por unidad. Con pocas (p. ej., las librerías ya
     // vienen precompiladas, #377), se compila sin ella y la PCH se crea en
     // paralelo para el siguiente build.
     let pending:number=0;for(let k:number=0;k<plan.programUnits;k=k+1)if(build[k])pending=pending+1;
     // ESTATIC_PCH_SYNC=1 (install.sh, #450): crearla ya y esperar, para dejarla en la instalación.
     if(pending>2*compileJobs()||environment("ESTATIC_PCH_SYNC")=="1"){progressStart("Precompilando cabeceras del runtime");const pchStatus=executeAll([command]);if(pchStatus==0&&exists(pchPartial)&&rename(pchPartial,pchFinal)){plan.pchHeader=header;prunePch(userCache+"/../pch",24);}else remove(pchPartial);pchPartial="";}
     else{
      // La PCH nueva es para el siguiente build: se crea en segundo plano y se
      // publica sola (mv atómico) al terminar; etsc no la espera (#377).
      let quoted:string[]=[];for(const part of command)quoted.push(shellQuote(part));
      pchPid=launch(["sh","-c",quoted.join(" ")+" && mv -f "+shellQuote(pchPartial)+" "+shellQuote(pchFinal)+" || rm -f "+shellQuote(pchPartial)],"/dev/null","/dev/null");
      prunePch(userCache+"/../pch",24);
     }}
   }
  }
 }
 // Agrupación en lotes (jumbo units) para builds fríos o grandes (> max(2*cores, 12) unidades pendientes):
 // reduce drásticamente el arranque de g++, recarga de PCH e instanciación repetida de templates.
 if(!unity&&includeSource!=cpp&&environment("ETSC_NO_BATCH")!="1"){
  let pendingIndices:number[]=[];
  for(let k:number=0;k<plan.programUnits;k=k+1)if(build[k])pendingIndices.push(k);
  const minBatch:number=compileJobs()*2>12?compileJobs()*2:12;
  if(pendingIndices.length>minBatch){
   const batchCount:number=compileJobs()*2>=4?compileJobs()*2:4;
   const batchDir:string=cpp+".units";
   let batchParts:string[][]=[];for(let b:number=0;b<batchCount;b=b+1){let empty:string[]=[];batchParts.push(empty);}
   for(let p:number=0;p<pendingIndices.length;p=p+1){
    const k:number=pendingIndices[p];
    batchParts[p%batchCount].push(stripUnitHeader(readText(sources[k])));
   }
   let newSources:string[]=[];let newTargets:string[]=[];let newBuild:boolean[]=[];let newPublish:string[]=[];let newDrop:boolean[]=[];
   for(let k:number=0;k<plan.programUnits;k=k+1){
    if(build[k])continue;
    newSources.push(sources[k]);newTargets.push(targets[k]);newBuild.push(false);newPublish.push(publish[k]);newDrop.push(drop[k]);
   }
   for(let b:number=0;b<batchCount;b=b+1){
    const batchText:string="// Generated batched unit.\n#include \"program.hpp\"\n"+batchParts[b].join("\n")+"\n";
    const batchPath:string=batchDir+"/__batch_"+numberToString(b)+".cpp";
    writeIfChanged(batchPath,batchText);
    newSources.push(batchPath);
    if(programCache!=""){
     const object:string=programCache+"/batch-"+contentHash(identity+"\n"+plan.programFlags.join("\n")+"\n"+headerText+"\n"+dependencies+"\n"+batchText)+".o";
     newTargets.push(object);newBuild.push(!exists(object));newPublish.push(object);newDrop.push(false);
    }else{
     newTargets.push(binary+".batch"+numberToString(b)+".o");newBuild.push(true);newPublish.push("");newDrop.push(true);
    }
   }
   const newProgramUnits:number=newSources.length;
   for(let k:number=plan.programUnits;k<sources.length;k=k+1){
    newSources.push(sources[k]);newTargets.push(targets[k]);newBuild.push(build[k]);newPublish.push(publish[k]);newDrop.push(drop[k]);
   }
   sources=newSources;targets=newTargets;build=newBuild;publish=newPublish;drop=newDrop;plan.programUnits=newProgramUnits;
  }
 }
 let status=compileObjects(plan,sources,targets,build,publish);

 if(status!=0)driverError(cxx+" terminó con "+numberToString(status),status);
 progressStart("Enlazando");status=executeAll([linkCommand(plan,linkedObjects(plan,targets,userCache,binary),links,binary)]);
 if(status!=0){
  // Un objeto reutilizado puede estar dañado: se recompila todo lo reutilizado
  // (fuera de la instalación, que es de solo lectura) y se enlaza otra vez.
  let retry:boolean=false;for(let k:number=0;k<sources.length;k=k+1){if(build[k])continue;retry=true;build[k]=true;
   if(targets[k].startsWith(shipped+"/")){if(userCache!=""){targets[k]=userCache+"/"+targets[k].slice(shipped.length+1,targets[k].length);publish[k]=targets[k];}else{targets[k]=binary+".runtime"+numberToString(k)+".o";publish[k]="";drop[k]=true;}}
   else remove(targets[k]);}
  if(retry){progressStart("Recompilando objetos de la caché");status=compileObjects(plan,sources,targets,build,publish);if(status==0)status=executeAll([linkCommand(plan,linkedObjects(plan,targets,userCache,binary),links,binary)]);}
 }
 for(let k:number=0;k<targets.length;k=k+1)if(drop[k])remove(targets[k]);
 if(userCache=="")remove(binary+".runtime.a");
 if(status!=0)driverError(cxx+" terminó con "+numberToString(status),status);if(!exists(binary))driverError("El compilador no creó "+binary);
 // La caché del proyecto solo guarda los objetos del programa vigente.
 if(programCache!=""){let current:string[]=[];for(let k:number=0;k<plan.programUnits;k=k+1)current.push(targets[k]);for(const file of files(programCache))if((file.startsWith("program-")||file.startsWith("batch-"))&&!current.includes(programCache+"/"+file))remove(programCache+"/"+file);}
}
function stripUnitHeader(text:string):string{
 let pos:number=0;
 while(pos<text.length){
  let nl:number=text.indexOf("\n",pos);if(nl<0)nl=text.length;
  const line:string=text.slice(pos,nl);
  if(line==""||line.startsWith("//")||line.startsWith("#include")){pos=nl<text.length?nl+1:text.length;continue;}
  break;
 }
 return text.slice(pos,text.length);
}
function shellQuote(text:string):string{return "'"+text.split("'").join("'\\''")+"'";}
function withoutFlag(flags:constRef<string[]>,removed:string):string[]{let result:string[]=[];for(const flag of flags)if(flag!=removed)result.push(flag);return result;}
// Objetos a enlazar: los del runtime dividido (#377) van juntos en un .a, del
// que el enlazador saca solo los que el programa usa. El .a se guarda en la
// caché por el hash de sus miembros (rutas con clave de contenido).
function linkedObjects(plan:constRef<CppPlan>,targets:string[],userCache:string,binary:string):string[]{
 let result:string[]=[];let members:string[]=[];
 for(let k:number=0;k<targets.length;k=k+1){const source:number=k-plan.programUnits;if(source>=0&&plan.archived[source])members.push(targets[k]);else result.push(targets[k]);}
 if(members.length==0)return result;
 const archive:string=userCache!=""?userCache+"/runtime-"+contentHash(members.join("\n"))+".a":binary+".runtime.a";
 if(!exists(archive)||userCache==""){
  const partial:string=archive+"."+numberToString(now())+".tmp";let command:string[]=["ar","rcs",partial];for(const member of members)command.push(member);
  if(executeAll([command])!=0||!rename(partial,archive)){remove(partial);driverError("No se pudo crear "+archive);}
 }
 result.push(archive);return result;
}
// Escribe solo si el contenido cambia (las fechas de las unidades intactas no se tocan).
function writeIfChanged(path:string,text:string):void{if(exists(path)&&readText(path)==text)return;checkedWrite(path,text);}
// Compila en paralelo los objetos marcados. Los que van a una caché se escriben
// en un temporal y se publican con rename al terminar bien.
function compileObjects(plan:constRef<CppPlan>,sources:string[],targets:string[],build:boolean[],publish:string[]):number{
 let commands:string[][]=[];let partials:string[]=[];let finals:string[]=[];
 for(let k:number=0;k<sources.length;k=k+1){if(!build[k])continue;const output=publish[k]!=""?publish[k]+"."+numberToString(now())+".tmp":targets[k];commands.push(compileCommand(plan,k,sources[k],output));if(publish[k]!=""){partials.push(output);finals.push(publish[k]);}}
 if(commands.length==0)return 0;
 progressStart(plan.programUnits>1?"Compilando C++ ("+numberToString(commands.length)+" unidades)":(commands.length==1&&build[0]?"Compilando C++":"Compilando C++ y runtime"));
 const status=executeAll(commands);
 for(let k:number=0;k<partials.length;k=k+1){if(status==0&&exists(partials[k]))rename(partials[k],finals[k]);else remove(partials[k]);}
 return status;
}
// --version (#143): "etsc X.Y.Z (vN)". Una instalación guarda la versión en
// installation.json (install.sh); un checkout la lee de package.json.
function versionLabel(root:string):string{
 let version="";let revision="";
 if(exists(root+"/installation.json")){const info=JSON.parseValue(readText(root+"/installation.json"));if(jsonIsObject(info)){version=jsonAsString(jsonObjectGet(info,"packageVersion"));revision=jsonAsString(jsonObjectGet(info,"revision"));}}
 if(version==""&&exists(root+"/package.json")){const info=JSON.parseValue(readText(root+"/package.json"));if(jsonIsObject(info)){version=jsonAsString(jsonObjectGet(info,"version"));const revisionValue=jsonObjectGet(info,"estaticRevision");if(jsonIsNumber(revisionValue))revision=numberToString(jsonAsNumber(revisionValue));}}
 if(version=="")return "etsc (versión desconocida, ets-ir-2)";
 return revision==""?"etsc "+version:"etsc "+version+" (v"+revision+")";
}
function main():void{
 let args:string[]=[];for(let k:number=1;k<argumentCount();k=k+1)args.push(argument(k));
 if(args.length==1&&args[0]=="--codegen-json"){const wireProject=parseIrProject(stdinText());const wireResult=generateCppFromIr(wireProject);print(formatCppResult(wireResult));return;}
 if(args.length==1&&["--help","-h","-H"].includes(args[0])){print(help());return;}
 let root=environment("ESTC_ROOT");if(root=="")root=compilerHome();root=normalizePath(root);
 // Ruta real (#447): una instalación vive en <prefix>/lib/estc/current, un enlace a
 // releases/<versión>, y el cargador resuelve los módulos a su ruta real. Sin esto, los
 // módulos de runtime/ no se reconocían como librerías y no se usaban sus objetos
 // precompilados al instalar: se compilaban en cada proyecto.
 {const marker="/runtime/ets_runtime.hpp";const real=canonicalFile(root+marker);if(real.endsWith(marker))root=real.slice(0,real.length-marker.length);}
 if(args.length==1&&["--version","-version","-v","-V","/V"].includes(args[0])){print(versionLabel(root));return;}
 // #215: install.sh compila aquí los .a de las bindings de la distribución.
 if(args.length==1&&args[0]=="--prepare-bindings"){const cxx=environment("CXX")!=""?environment("CXX"):"g++";if(!prepareBindings(root,cxx))driverError("No se pudieron preparar las bindings");return;}
 if(args.length>0&&args[0]=="update"){updateCommand(args);return;}
 if(args.length>0&&args[0]=="install"){installCommand(args);return;}
 if(args.length>0&&(args[0]=="migrate"||args[0]=="convert")){if(args[0]=="convert")printError("aviso: 'etsc convert' ahora se llama 'etsc migrate'");convertCommand(args,root);return;}
 if(args.length>0&&args[0]=="watch"){watchCommand(executable(),args.slice(1,args.length));return;}
 setDiagnosticCatalog(root);
 if(args.length>0&&args[0]=="fmt"){formatCommand(args.slice(1,args.length),help());return;}
 if(args.length==2&&args[0]=="--explain"){print(explainCode(args[1]));return;}
 // etsc init lib [directorio]: estructura de una librería (sin punto de entrada).
 if(args.length>1&&args[0]=="init"&&args[1]=="lib"){if(args.length>3||(args.length==3&&args[2].startsWith("-")))driverError(help(),2);initializeLibrary(root,args.length==3?args[2]:".");return;}
 if(args.length>0&&(args[0]=="init"||args[0]=="update-types")){
  let directory=".";let sources=true;let positional=0;let initVerbose=false;let initNode=false;
  for(let k:number=1;k<args.length;k=k+1){if(args[k]=="--no-src"&&args[0]=="init")sources=false;else if(args[k]=="--node"&&args[0]=="init")initNode=true;else if(args[k]=="--verbose")initVerbose=true;else if(args[k].startsWith("-")||positional>0)driverError(help(),2);else{directory=args[k];positional=positional+1;}}
  configureProgress(initVerbose,true);progressStart(args[0]=="init"?"Creando proyecto":"Actualizando tipos");initialize(root,directory,args[0]=="update-types",sources,initNode);progressSummary();return;}
 let automaticRef:boolean=false;let build:boolean=false;let run:boolean=false;let check:boolean=false;let verbose:boolean=false;let animate:boolean=true;let entry:string="";let libraryOverride:string="";let output:string="";let binary:string="";let target:string="";let fromIr:string="";let emitIr:string="";let emitInterface:boolean=false;let release:boolean=false;let unchecked:boolean=false;let unity:boolean=false;let tree:boolean=false;let explainPerf:boolean=false;let shared:boolean=false;let configPath:string="";let cxx:string="";let options=new LoaderOptions();let flags:string[]=[];let links:string[]=[];let libraryRoots:string[]=[];let programArgs:string[]=[];
 let at:number=0;if(args.length>0&&(args[0]=="build"||args[0]=="run")){build=true;run=args[0]=="run";at=1;}
 for(;at<args.length;at=at+1){const arg=args[at];if(arg=="--"){for(let k:number=at+1;k<args.length;k=k+1)programArgs.push(args[k]);break;}if(arg=="--profile-analysis"){if(!configureAnalysisProfile())driverError(hostError());continue;}if(arg=="--dump-etsgen"){setEnvironment("ESTATIC_DUMP_ETSGEN","1");continue;}if(arg=="--allow-native-scripts"){setEnvironment("ESTC_ALLOW_NATIVE_SCRIPTS","1");continue;}if(arg=="--fix"){fixMode=true;check=true;animate=false;continue;}if(arg=="--dry-run"){fixDryRun=true;continue;}if(arg=="--unsafe"){fixUnsafe=true;continue;}if(arg=="--max-errors"){at=at+1;const parsedLim:number=at<args.length?parseNonNegInt(args[at]):-1;if(parsedLim<0)driverError("--max-errors requiere un entero >= 0",2);maxErrorsLimit=parsedLim;continue;}if(arg=="--jobs"){at=at+1;if(at>=args.length||!configureAnalysisJobs(args[at]))driverError("--jobs requiere un entero entre 1 y 32",2);continue;}if(arg=="--verbose"){verbose=true;continue;}if(arg=="--no-progress"){animate=false;continue;}if(arg=="--build"){build=true;continue;}if(arg=="--run"){run=true;build=true;continue;}if(arg=="--check"){check=true;continue;}if(arg=="--format"){at=at+1;if(at>=args.length||args[at]!="json")driverError("--format solo admite json",2);jsonDiagnostics=true;check=true;animate=false;continue;}if(arg=="--stdin-file"){at=at+1;if(at>=args.length)driverError("--stdin-file necesita la ruta del fichero",2);const normalized=normalizePath(args[at]);const existing=canonicalFile(normalized);const file=existing!=""?existing:normalized;const text=stdinText();setSourceOverride(file,text);setDiagnosticSource(file,text);continue;}if(arg=="--emit-interface"){emitInterface=true;continue;}if(arg=="--unity"){unity=true;continue;}if(arg=="--tree"){tree=true;continue;}if(arg=="--auto-ref"){automaticRef=true;continue;}if(arg=="--exceptions"){options.exceptions=true;continue;}if(arg=="--node"){enableNode(options);continue;}if(arg=="--ref-objects"){options.refObjects=true;continue;}if(arg=="--inheritance"){options.inheritance=true;continue;}if(arg=="--any"){options.anyValues=true;continue;}if(arg=="--unknown"){options.unknownValues=true;continue;}if(arg=="--node-imports"){options.nodeImports=true;continue;}if(arg=="--infer-returns"){options.inferReturns=true;continue;}if(arg=="--explain-perf"){explainPerf=true;check=true;continue;}if(arg=="--shared"){shared=true;flags.push("-fPIC");links.push("-shared");continue;}if(arg=="--unchecked"){unchecked=true;flags.push("-DETS_UNCHECKED");continue;}if(arg=="--release"){release=true;continue;}
 if(["-o","--binary","--target","--from-ir","--emit-ir","--config","--cxx","--root","--cache","--alias","--cxx-flag","--link-flag","--library","--watch-list"].includes(arg)){at+=1;if(at>=args.length)driverError("Falta un valor para "+arg,2);const value=args[at];if(value.startsWith("-")&&arg!="--cxx-flag"&&arg!="--link-flag")driverError("Falta un valor para "+arg,2);if(arg=="-o")output=value;else if(arg=="--binary")binary=value;else if(arg=="--target"){if(value!="cpp"&&value!="wasm")driverError("--target solo admite cpp o wasm",2);target=value;}else if(arg=="--from-ir")fromIr=value;else if(arg=="--emit-ir")emitIr=value;else if(arg=="--config")configPath=value;else if(arg=="--cxx")cxx=value;else if(arg=="--cache")options.cacheDirectory=value;else if(arg=="--library")libraryOverride=value;else if(arg=="--watch-list")watchList=normalizePath(value);else if(arg=="--root")options.roots.push(normalizePath(value));else if(arg=="--cxx-flag")flags.push(value);else if(arg=="--link-flag")links.push(value);else if(arg=="--alias"){at+=1;if(at>=args.length)driverError("Falta la ruta del alias",2);options.aliases.push(new PathAlias(value,args[at]));}continue;}
 if(arg.startsWith("-")||entry!="")driverError("Argumento inesperado: "+arg,2);entry=arg;}
 if(entry!=""&&fromIr!="")driverError("Usa una fuente o --from-ir",2);if(emitInterface&&(fromIr!=""||build||run||check||emitIr!=""||output!=""||binary!=""))driverError("--emit-interface solo admite un módulo fuente y opciones de resolución (--config, --root, --alias, --cache)",2);if(check&&(build||run||output!=""||binary!=""))driverError("--check no admite generación o ejecución",2);if(programArgs.length>0&&!run)driverError("Los argumentos del programa requieren run",2);
 configureProgress(verbose,animate);progressStart("Cargando configuración");if(configPath==""&&entry==""&&fromIr==""){if(exists("estatic.config.json"))configPath="estatic.config.json";else if(exists("estatic.config.ts"))configPath="estatic.config.ts";}
 let config:JsonValue=JSON.parseValue("{}");let configText="";let base:string=".";if(configPath!=""){watchConfig=normalizePath(configPath);publishWatchList("");configText=checkedRead(configPath);config=parseConfig(configText);base=parent(configPath);}const configuredEntry=jsonAsString(jsonObjectGet(config,"entry"));if(entry==""&&fromIr==""&&configuredEntry!="")entry=pathAt(base,configuredEntry);if(entry==""&&fromIr=="")driverError(help(),2);
 const incremental=jsonObjectGet(config,"incremental");const cache=jsonAsString(jsonObjectGet(incremental,"cacheDirectory"));
 // incremental.enabled=false (#143): sin ninguna caché del proyecto, ni de sintaxis ni de objetos.
 const cacheEnabled=!jsonIsBool(jsonObjectGet(incremental,"enabled"))||jsonAsBool(jsonObjectGet(incremental,"enabled"));if(options.cacheDirectory==""&&cacheEnabled){
  // Un proyecto con configuración usa la caché aunque no diga dónde (#344).
  if(cache!="")options.cacheDirectory=pathAt(base,cache);else if(configPath!=""&&fromIr=="")options.cacheDirectory=pathAt(base,"build/.estatic/cache");
 }
 for(const path of configStrings(jsonObjectGet(config,"moduleRoots")))options.roots.push(pathAt(base,path));const aliases=jsonObjectGet(config,"aliases");for(const name of objectKeys(aliases))options.aliases.push(new PathAlias(name,pathAt(base,jsonAsString(jsonObjectGet(aliases,name)))));
 // #192: alias de las librerías de `dependencies`, sus linkFlags y paths de tsconfig.json.
 if(configPath!=""){for(const alias of dependencyAliases(config,base,options.aliases))options.aliases.push(alias);for(const flag of dependencyLinkFlags(config,base))links.push(flag);syncTsconfig(base,config);libraryRoots=dependencyRoots(config,base);}
 // Cargar compilerOptions.baseUrl y compilerOptions.paths de tsconfig.json (si existe) sin pisar alias explícitos.
 {
  let tsconfigDir: string = "";
  if (configPath != "") {
   if (exists(pathAt(base, "tsconfig.json"))) tsconfigDir = base;
  } else if (entry != "") {
   let dir: string = normalizePath(parent(entry));
   for (let depth: number = 0; depth < 6; depth = depth + 1) {
    if (exists(pathAt(dir, "tsconfig.json"))) { tsconfigDir = dir; break; }
    const up: string = normalizePath(parent(dir));
    if (up == dir || up == ".") break;
    dir = up;
   }
   if (tsconfigDir == "" && exists("tsconfig.json")) tsconfigDir = ".";
  }
  const tsconfigFile: string = tsconfigDir != "" ? pathAt(tsconfigDir, "tsconfig.json") : "";
  if (tsconfigFile != "" && exists(tsconfigFile)) {
   const tsconfig: JsonValue = parseJsonLoose(readText(tsconfigFile));
   const co: JsonValue = jsonObjectGet(tsconfig, "compilerOptions");
   if (jsonIsObject(co)) {
    const baseUrl: string = jsonAsString(jsonObjectGet(co, "baseUrl"));
    const resolveBase: string = baseUrl != "" ? pathAt(tsconfigDir, baseUrl) : tsconfigDir;
    if (baseUrl != "" && !options.roots.includes(resolveBase)) options.roots.push(resolveBase);
    const paths: JsonValue = jsonObjectGet(co, "paths");
    if (jsonIsObject(paths)) {
     for (const pattern of objectKeys(paths)) {
      if (pattern == "*" || pattern.startsWith("estatic:") || pattern.startsWith("node:")) continue;
      const targets: string[] = configStrings(jsonObjectGet(paths, pattern));
      if (targets.length == 0) continue;
      const first: string = targets[0];
      let aliasName: string = pattern;
      let targetPath: string = first;
      if (pattern.endsWith("/*")) {
       aliasName = pattern.slice(0, pattern.length - 2);
       if (targetPath.endsWith("/*")) targetPath = targetPath.slice(0, targetPath.length - 2);
      }
      if (aliasName == "" || aliasName.includes("*") || targetPath.includes("*")) continue;
      let already: boolean = false;
      for (const existing of options.aliases) if (existing.name == aliasName && existing.scope == "") { already = true; break; }
      if (!already) options.aliases.push(new PathAlias(aliasName, pathAt(resolveBase, targetPath)));
     }
    }
   }
  }
 }
 // #533: cada dependencia conserva el modo de su propio estatic.config.json.
 if(modeOn(jsonObjectGet(config,"compiler"),"exceptions"))options.exceptions=true;
 if(modeOn(jsonObjectGet(config,"compiler"),"refObjects"))options.refObjects=true;if(inheritanceOn(jsonObjectGet(config,"compiler")))options.inheritance=true;if(modeOn(jsonObjectGet(config,"compiler"),"any"))options.anyValues=true;if(modeOn(jsonObjectGet(config,"compiler"),"unknown"))options.unknownValues=true;
 if(modeOn(jsonObjectGet(config,"compiler"),"nodeImports"))options.nodeImports=true;
 if(modeOn(jsonObjectGet(config,"compiler"),"inferReturns"))options.inferReturns=true;
 if(jsonAsBool(jsonObjectGet(jsonObjectGet(config,"compiler"),"node"))&&modeOn(jsonObjectGet(config,"compiler"),"refObjects"))options.nodeMode=true;
 nodeAdvice=!options.exceptions&&!options.nodeImports&&!options.inferReturns&&!options.refObjects;
 let dependencyFolders:string[]=[];for(const library of libraryRoots)dependencyFolders.push(library);for(const alias of options.aliases)dependencyFolders.push(alias.target);
 for(const library of dependencyFolders){const file=canonicalFile(library+"/estatic.config.json");if(file=="")continue;const folder=parent(file);if(options.dependencies.includes(folder)||(configPath!=""&&canonicalFile(configPath)==file))continue;const modes=jsonObjectGet(parseConfig(readText(file)),"compiler");options.dependencies.push(folder);options.dependencyExceptions.push(modeOn(modes,"exceptions"));options.dependencyNodeImports.push(modeOn(modes,"nodeImports"));options.dependencyRefObjects.push(modeOn(modes,"refObjects"));options.dependencyInheritance.push(inheritanceOn(modes));options.dependencyAny.push(modeOn(modes,"any"));options.dependencyUnknown.push(modeOn(modes,"unknown"));options.dependencyInferReturns.push(modeOn(modes,"inferReturns"));options.dependencyNodeMode.push(jsonAsBool(jsonObjectGet(modes,"node"))&&modeOn(modes,"refObjects"));}
 // Prelude (#165): el del runtime (runtime/prelude/*.ts: Error…) y el del proyecto ("prelude" en la config).
 for(const file of files(root+"/runtime/prelude"))if(file.endsWith(".ts"))options.prelude.push(root+"/runtime/prelude/"+file);
 // Librerías del runtime: import Math from "estatic:math" (runtime/lib/math.ts).
 // --library DIR la cambia (lo usan los tests del backend).
 options.library=libraryOverride!=""?normalizePath(libraryOverride):root+"/runtime/lib";
 for(const path of configStrings(jsonObjectGet(config,"prelude")))options.prelude.push(pathAt(base,path));
 if(emitInterface){emitModuleInterface(entry,options);return;}
 // Fase 3 de #149: con una huella vigente no se analiza ni se compila.
 const compilerConfig=jsonObjectGet(config,"compiler");const outputConfig=jsonObjectGet(config,"output");
 if(target==""){const configuredTarget=jsonAsString(jsonObjectGet(compilerConfig,"target"));if(configuredTarget=="wasm")target="wasm";else target="cpp";}
 // #512: también con "compiler": { "tree": true }. Una sola unidad, para que el compilador de C++ vea todo.
 if(jsonAsBool(jsonObjectGet(compilerConfig,"tree")))tree=true;if(jsonAsBool(jsonObjectGet(compilerConfig,"autoRef")))automaticRef=true;if(tree)unity=true;
 const willCompile=build||jsonAsBool(jsonObjectGet(compilerConfig,"enabled"));
 const incrementalEnabled=!jsonIsBool(jsonObjectGet(incremental,"enabled"))||jsonAsBool(jsonObjectGet(incremental,"enabled"));
 // #461: aviso al construir sin optimizar. No con run ni watch (ciclo de desarrollo) ni con --no-progress.
 const warnSlow=target=="cpp"&&willCompile&&!release&&!run&&animate&&watchList==""&&!optimizes(configStrings(jsonObjectGet(compilerConfig,"flags")),flags);
 let fingerprintPath="";let fingerprintKey="";
 if(target=="cpp"&&willCompile&&fromIr==""&&emitIr==""&&!check&&incrementalEnabled&&options.cacheDirectory!=""){
  if(output==""){const configured=jsonAsString(jsonObjectGet(outputConfig,"cpp"));output=(configured!=""?pathAt(base,configured):"build/"+stem(entry)+".cpp");}
  if(binary==""){const configured=jsonAsString(jsonObjectGet(outputConfig,"binary"));binary=(configured!=""?pathAt(base,configured):output+(shared?".so":".bin"));}
  if(cxx=="")cxx=jsonAsString(jsonObjectGet(compilerConfig,"command"));if(cxx=="")cxx=environment("CXX");if(cxx=="")cxx="g++";
  let keyArgs:string[]=["entry "+entry,"output "+output,"binary "+binary,"unity "+(unity?"1":"0"),"tree "+(tree?"1":"0"),"release "+(release?"1":"0")];if(options.exceptions)keyArgs.push("exceptions 1");if(options.refObjects)keyArgs.push("ref-objects 1");if(options.nodeMode)keyArgs.push("node-mode 1");if(automaticRef)keyArgs.push("auto-ref 1");if(options.inheritance)keyArgs.push("inheritance 1");if(options.anyValues)keyArgs.push("any 1");if(options.unknownValues)keyArgs.push("unknown 1");if(options.nodeImports)keyArgs.push("node-imports 1");if(options.inferReturns)keyArgs.push("infer-returns 1");for(const flag of flags)keyArgs.push("cxx-flag "+flag);for(const link of links)keyArgs.push("link-flag "+link);for(const moduleRoot of options.roots)keyArgs.push("root "+moduleRoot);for(const alias of options.aliases)keyArgs.push("alias "+alias.name+" "+alias.target+" "+alias.scope);for(const preludeFile of options.prelude)keyArgs.push("prelude "+preludeFile);
  // #344: el código nativo de cada librería (su configuración y sus fuentes) forma
  // parte del binario; sin esto, cambiar un .c no reconstruía nada.
  let nativeRoots:string[]=libraryRoots.slice(0,libraryRoots.length);for(const alias of options.aliases)if(!nativeRoots.includes(alias.target))nativeRoots.push(alias.target);
  for(const library of nativeRoots){keyArgs.push("library "+library);if(exists(library+"/estatic.config.json"))keyArgs.push("library-config "+contentHash(readText(library+"/estatic.config.json")));for(const file of files(library+"/native"))keyArgs.push("library-native "+file+" "+contentHash(readText(library+"/native/"+file)));}
  if(directories(options.cacheDirectory)){fingerprintPath=options.cacheDirectory+"/build-fingerprint";fingerprintKey=buildKey(keyArgs,configText,root,cxx,options.cacheDirectory+"/build-fingerprint");}
  if(fingerprintPath!=""&&fingerprintCurrent(fingerprintPath,fingerprintKey)&&envDepsMatch(irCachePath(options,entry)+".env")&&embedDepsMatch(irCachePath(options,entry)+".embed")){
   if(watchList!="")for(const line of readText(fingerprintPath).split("\n"))if(line.startsWith("in\t"))analyzedFiles.push(line.split("\t")[1]);
   publishWatchList(binary);progressStart("Sin cambios: se reutiliza el binario");progressSummary(output,binary);if(warnSlow)warnUnoptimized();
   if(run){let command:string[]=[normalizePath(binary)];for(const arg of programArgs)command.push(arg);exitProcess(execute(command));}
   return;
  }
 }
 if(fingerprintPath!=""&&exists(fingerprintPath))remove(fingerprintPath);
 options.verbose=verbose||progressInteractive();progressStart(fromIr==""?"Analizando fuentes y verificando IR":"Leyendo IR");let ir:IrProject=fromIr==""?sourceIr(entry,options,verbose,!check||explainPerf):parseIrProject(checkedRead(fromIr));if(warnings.length>0&&!jsonDiagnostics){progressFinish();printWarnings();}if(emitIr!="")checkedWrite(emitIr,(formattedIr!=""?formattedIr:formatIr(ir))+"\n");if(check){if(jsonDiagnostics){printJsonDiagnostics(ir);return;}progressSummary();if(explainPerf&&automaticRef)autoRef(ir,root+"/runtime/",shared);if(explainPerf)printCopies(explainCopies(ir,root+"/runtime/"));return;}
 if(target=="wasm"){
  if(emitIr==""&&fromIr==""){shakeIr(ir,shared,root+"/runtime/");}
  progressStart("Generando WebAssembly desde IR verificado");
  const wasmOut:IrWasmResult=generateWasmFromIr(ir);
  if(!wasmOut.success||wasmOut.diagnostics.length>0){
   progressFinish(false);
   for(const diag of wasmOut.diagnostics){printError(renderDiagnostic(diag.code,diag.message,diag.source.file,diag.source.start,diag.source.end));printError("");}
   driverError(renderSummary(wasmOut.diagnostics.length,0,0,entry));
  }
  const baseName:string=stem(fromIr==""?entry:fromIr);
  let wasmPath:string=output!=""?output:(binary!=""?binary:"build/"+baseName+".wasm");
  const gluePath:string=wasmPath.endsWith(".wasm")?wasmPath.slice(0,wasmPath.length-5)+".mjs":wasmPath+".mjs";
  progressStart("Guardando WebAssembly");
  checkedWriteBytes(wasmPath,wasmOut.bytes);
  checkedWrite(gluePath,wasmOut.jsGlue);
  finishIrCache();publishWatchList(wasmPath);progressSummary(wasmPath,gluePath);
  if(run){let command:string[]=["node",normalizePath(gluePath)];for(const arg of programArgs)command.push(arg);exitProcess(execute(command));}
  return;
 }
 if(tree){progressStart("Quitando lo que no se usa");const report=shakeIr(ir,shared);progressFinish();if(animate||verbose)progressNote("tree",`quedan ${report.functionsAfter} de ${report.functionsBefore} funciones y ${report.globalsAfter} de ${report.globalsBefore} globales`);}
 else if(willCompile&&emitIr==""&&fromIr==""){shakeIr(ir,shared,root+"/runtime/");}
 if(automaticRef){progressStart("Buscando copias que se pueden quitar");const lent=autoRef(ir,root+"/runtime/",shared);progressFinish();if(animate||verbose)progressNote("auto-ref",`${lent.copies} argumentos pasan por referencia en ${lent.parameters} parámetros`);}
 progressStart("Generando C++ desde IR verificado");// #377: cada módulo de estatic: y del preludio es una librería más: su unidad
 // incluye solo su cabecera y el objeto se reutiliza entre proyectos.
 for(const fn of ir.functions){const file:string=fn.source.file;if((file.startsWith(root+"/runtime/lib/")||file.startsWith(root+"/runtime/prelude/"))&&!libraryRoots.includes(file))libraryRoots.push(file);}
 // Cabecera por módulo también en el código del proyecto (#377): cada unidad
 // incluye solo sus tipos, prototipos y cabeceras del runtime.
 const dependencyCount:number=libraryRoots.length;
 for(const fn of ir.functions){const file:string=fn.source.file;let inDependency:boolean=false;for(let r:number=0;r<dependencyCount;r=r+1)if(file==libraryRoots[r]||file.startsWith(libraryRoots[r]+"/"))inDependency=true;if(!inDependency&&!file.startsWith(root+"/runtime/")&&!libraryRoots.includes(file))libraryRoots.push(file);}
 const generated=generateCppWithLibraries(ir,libraryRoots,shared);const outConfig=jsonObjectGet(config,"output");const compiler=jsonObjectGet(config,"compiler");if(output==""){const configured=jsonAsString(jsonObjectGet(outConfig,"cpp"));output=(configured!=""?pathAt(base,configured):"build/"+stem(fromIr==""?entry:fromIr)+".cpp");}progressStart("Guardando resultados");checkedWrite(output,generated.cpp);
 // #143: incremental.generatedDirectory guarda las versiones del C++ generado por contenido (las 10 últimas).
 const generatedDirectory=jsonAsString(jsonObjectGet(incremental,"generatedDirectory"));
 if(incrementalEnabled&&generatedDirectory!=""&&fromIr==""){const versions=pathAt(base,generatedDirectory);if(directories(versions)){const name=contentHash(generated.cpp)+".cpp";if(!exists(versions+"/"+name))checkedWrite(versions+"/"+name,generated.cpp);
  const index=versions+"/versions";let kept:string[]=[];if(exists(index))for(const line of checkedRead(index).split("\n"))if(line!=""&&line!=name)kept.push(line);kept.push(name);
  while(kept.length>10){const old=kept[0];kept=kept.slice(1,kept.length);if(exists(versions+"/"+old))remove(versions+"/"+old);}
  checkedWrite(index,kept.join("\n")+"\n");checkedWrite(versions+"/latest.cpp",generated.cpp);}}
 if(build||jsonAsBool(jsonObjectGet(compiler,"enabled"))){if(binary==""){const configured=jsonAsString(jsonObjectGet(outConfig,"binary"));binary=(configured!=""?pathAt(base,configured):output+(shared?".so":".bin"));}if(cxx=="")cxx=jsonAsString(jsonObjectGet(compiler,"command"));if(cxx=="")cxx=environment("CXX");if(cxx=="")cxx="g++";let compileFlags=configStrings(jsonObjectGet(compiler,"flags"));for(const flag of flags)compileFlags.push(flag);if(release){let releaseFlags=configStrings(jsonObjectGet(compiler,"releaseFlags"));if(releaseFlags.length==0)releaseFlags.push("-O2");for(const flag of releaseFlags)compileFlags.push(flag);if(unchecked)compileFlags.push("-O3");}let linkFlags=configStrings(jsonObjectGet(compiler,"linkFlags"));for(const flag of links)linkFlags.push(flag);for(const library of configStrings(jsonObjectGet(config,"linkLibraries")))linkFlags.push("-l"+library);let archives:string[]=[];if(configPath!=""){progressStart("Preparando código nativo de las dependencias");const native=nativeDependencies(config,base,cxx);if(native.failed)driverError("No se pudo preparar el código nativo de las dependencias");for(const flag of native.includeFlags)compileFlags.push(flag);for(const flag of native.linkFlags)linkFlags.push(flag);for(const archive of native.archives)archives.push(archive);}{let moduleFiles:string[]=[];for(const module of ir.modules)moduleFiles.push(module.file);const bindings=nativeBindings(root,moduleFiles,cxx);if(bindings.failed)driverError("No se pudo preparar el código nativo de las bindings");for(const flag of bindings.includeFlags)compileFlags.push(flag);for(const archive of bindings.archives)archives.push(archive);for(const flag of bindings.linkFlags)if(!linkFlags.includes(flag))linkFlags.push(flag);}if(tree){for(const flag of treeCompileFlags())compileFlags.push(flag);for(const flag of treeLinkFlags())linkFlags.push(flag);}compileCpp(generated,output,binary,root,cxx,compileFlags,linkFlags,incrementalEnabled,options.cacheDirectory,unity,archives,!tree);if(fingerprintPath!=""){let inputs:string[]=[];for(const file of analyzedFiles)inputs.push(file);if(configPath!="")inputs.push(configPath);for(let k:number=0;k+1<flags.length;k=k+1)if(flags[k]=="-include"&&exists(flags[k+1]))inputs.push(flags[k+1]);checkedWrite(fingerprintPath,fingerprintText(fingerprintKey,inputs,[output,binary]));}}
 finishIrCache();publishWatchList(binary);progressSummary(output,(build||jsonAsBool(jsonObjectGet(compiler,"enabled")))?binary:"");if(warnSlow)warnUnoptimized();if(run){let command:string[]=[normalizePath(binary)];for(const arg of programArgs)command.push(arg);exitProcess(execute(command));}
}
main();
