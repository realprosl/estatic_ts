// Catálogo de los builtins nativos: firma canónica de cada global y método.
// Se generaba desde stage 0 (src/); ahora es la fuente (#140). Agrupado por
// longitud de la clave: se consulta por cada nodo del análisis de efectos (#344).
export function nativeBuiltinSignatures(key: string): string[] {
  const size: number = key.length;
  if (size == 5) {
    if (key == "print") return ["()=>void"];
    if (key == "sleep") return ["(number)=>Promise<void>"];
    if (key == "spawn") return ["(Promise<void>)=>void"];
    if (key == "write") return ["()=>void"];
    return [];
  }
  if (size == 6) {
    if (key == "cancel") return ["(CancellationSource)=>void"];
    return [];
  }
  if (size == 8) {
    if (key == "stopLoop") return ["()=>void"];
    return [];
  }
  if (size == 9) {
    if (key == "!Date.now") return ["()=>number"];
    if (key == "!Date.utc") return ["(number,number,number)=>number"];
    if (key == "!Math.abs") return ["(number)=>number"];
    if (key == "!Math.max") return ["(number,number)=>number"];
    if (key == "!Math.min") return ["(number,number)=>number"];
    if (key == "!Math.pow") return ["(number,number)=>number"];
    return [];
  }
  if (size == 10) {
    if (key == "!Math.ceil") return ["(number)=>number"];
    if (key == "!Math.sqrt") return ["(number)=>number"];
    if (key == "compileCpp") return ["(string,string,string,string,string,ref<string>)=>boolean"];
    if (key == "printError") return ["()=>void"];
    if (key == "Server.get") return ["(string,(Request,Response)=>void)=>void"];
    if (key == "Server.put") return ["(string,(Request,Response)=>void)=>void"];
    if (key == "setTimeout") return ["(()=>void,number)=>Timer"];
    if (key == "writeError") return ["()=>void"];
    return [];
  }
  if (size == 11) {
    if (key == "!JSON.parse") return ["(string)=>string"];
    if (key == "!Math.floor") return ["(number)=>number"];
    if (key == "!Math.round") return ["(number)=>number"];
    if (key == "cancelTimer") return ["(Timer)=>void"];
    if (key == "isCancelled") return ["(CancellationToken)=>boolean"];
    if (key == "Server.post") return ["(string,(Request,Response)=>void)=>void"];
    if (key == "setInterval") return ["(()=>void,number)=>Timer"];
    if (key == "string.trim") return ["()=>string"];
    if (key == "Timer.valid") return ["()=>boolean"];
    return [];
  }
  if (size == 12) {
    if (key == "!Math.random") return ["()=>number"];
    if (key == "compilerRoot") return ["()=>string"];
    if (key == "Console.rows") return ["()=>number"];
    if (key == "FsEvent.path") return ["()=>string"];
    if (key == "Request.body") return ["()=>string"];
    if (key == "Request.path") return ["()=>string"];
    if (key == "Server.patch") return ["(string,(Request,Response)=>void)=>void"];
    if (key == "string.slice") return ["(number,number)=>string"];
    if (key == "string.split") return ["(string)=>string[]"];
    return [];
  }
  if (size == 13) {
    if (key == "Console.clear") return ["()=>boolean"];
    if (key == "Console.color") return ["(string)=>boolean"];
    if (key == "Console.flush") return ["()=>boolean"];
    if (key == "Console.isTTY") return ["()=>boolean"];
    if (key == "Console.reset") return ["()=>boolean"];
    if (key == "Console.style") return ["(string)=>boolean"];
    if (key == "Console.write") return ["(string)=>boolean"];
    if (key == "FsEvent.flags") return ["()=>number"];
    if (key == "Response.json") return ["(string)=>Response"];
    if (key == "Response.send") return ["(string)=>Response"];
    if (key == "Server.delete") return ["(string,(Request,Response)=>void)=>void"];
    if (key == "Server.listen") return ["(number)=>void","(string,number)=>void"];
    if (key == "string.charAt") return ["(number)=>string"];
    if (key == "string.padEnd") return ["(number,string)=>string"];
    if (key == "string.repeat") return ["(number)=>string"];
    if (key == "string.substr") return ["(number,number)=>string"];
    return [];
  }
  if (size == 14) {
    if (key == "Console.moveBy") return ["(number,number)=>boolean"];
    if (key == "Console.moveTo") return ["(number,number)=>boolean"];
    if (key == "etsNetSyncEcho") return ["(string,number,string,number)=>string"];
    if (key == "numberToString") return ["(number)=>string"];
    if (key == "Request.method") return ["()=>string"];
    if (key == "string.indexOf") return ["(string,number)=>number"];
    if (key == "string.replace") return ["(string,string)=>string"];
    if (key == "string.trimEnd") return ["()=>string"];
    if (key == "syntaxTreeJson") return ["(string,ref<string>,ref<string>)=>boolean"];
    if (key == "validateSyntax") return ["(string,ref<string>)=>boolean"];
    return [];
  }
  if (size == 15) {
    if (key == "!JSON.stringify") return ["(string)=>string"];
    if (key == "ChildProcess.on") return ["(string,(number)=>void)=>ChildProcess","(string,(string)=>void)=>ChildProcess"];
    if (key == "Console.columns") return ["()=>number"];
    if (key == "etsNetSyncLarge") return ["(string,number,number)=>string"];
    if (key == "FsWatcher.valid") return ["()=>boolean"];
    if (key == "Response.header") return ["(string,string)=>Response"];
    if (key == "Response.status") return ["(number)=>Response"];
    if (key == "string.endsWith") return ["(string)=>boolean"];
    if (key == "string.includes") return ["(string,number)=>boolean","(string)=>boolean"];
    if (key == "string.padStart") return ["(number,string)=>string"];
    if (key == "string.toString") return ["()=>string"];
    return [];
  }
  if (size == 16) {
    if (key == "!JSON.parseValue") return ["(string)=>JsonValue"];
    if (key == "Request.rawQuery") return ["()=>string"];
    if (key == "string.substring") return ["(number,number)=>string"];
    if (key == "string.trimStart") return ["()=>string"];
    return [];
  }
  if (size == 17) {
    if (key == "cancellationToken") return ["(CancellationSource)=>CancellationToken"];
    if (key == "Console.clearLine") return ["()=>boolean"];
    if (key == "Console.writeLine") return ["(string)=>boolean"];
    if (key == "estaticAstRecords") return ["(string,ref<string>,ref<string>)=>boolean"];
    if (key == "resolveImportPath") return ["(string,string)=>string"];
    if (key == "string.charCodeAt") return ["(number)=>number"];
    if (key == "string.replaceAll") return ["(string,string)=>string"];
    if (key == "string.startsWith") return ["(string)=>boolean"];
    if (key == "syntaxTreeRecords") return ["(string,ref<string>,ref<string>)=>boolean"];
    return [];
  }
  if (size == 18) {
    if (key == "Console.background") return ["(string)=>boolean"];
    if (key == "Console.hideCursor") return ["()=>boolean"];
    if (key == "Console.showCursor") return ["()=>boolean"];
    if (key == "createCancellation") return ["()=>CancellationSource"];
    if (key == "ProcessReadable.on") return ["(string,(string)=>void)=>ProcessReadable","(string,()=>void)=>ProcessReadable","(string,(string)=>Promise<void>)=>ProcessReadable","(string,()=>Promise<void>)=>ProcessReadable"];
    if (key == "resolveProjectPath") return ["(string,string)=>string"];
    if (key == "string.lastIndexOf") return ["(string)=>number"];
    if (key == "string.toLowerCase") return ["()=>string"];
    if (key == "string.toUpperCase") return ["()=>string"];
    return [];
  }
  if (size == 19) {
    if (key == "!JSON.stringifyBool") return ["(boolean)=>string"];
    if (key == "estaticTypedAstJson") return ["(string,ref<string>,ref<string>)=>boolean"];
    if (key == "ProcessWritable.end") return ["()=>void"];
    return [];
  }
  if (size == 20) {
    if (key == "!JSON.stringifyValue") return ["(JsonValue)=>string"];
    if (key == "Console.supportsAnsi") return ["()=>boolean"];
    if (key == "string.localeCompare") return ["(string)=>number"];
    return [];
  }
  if (size == 21) {
    if (key == "!JSON.stringifyNumber") return ["(number)=>string"];
    if (key == "ProcessWritable.write") return ["(string)=>boolean"];
    return [];
  }
  if (size == 22) {
    if (key == "estaticTypedAstRecords") return ["(string,ref<string>,ref<string>)=>boolean"];
    return [];
  }
  if (size == 23) {
    if (key == "HttpClientResponse.body") return ["()=>string"];
    return [];
  }
  if (size == 25) {
    if (key == "HttpClientResponse.header") return ["(string)=>string"];
    if (key == "HttpClientResponse.status") return ["()=>number"];
    return [];
  }
  return [];
}
export function nativeBuiltinNames(): string[] {
  return ["cancel","cancelTimer","cancellationToken","compileCpp","compilerRoot","comptime","createCancellation","err","estaticAstRecords","estaticTypedAstJson","estaticTypedAstRecords","etsNetSyncEcho","etsNetSyncLarge","isCancelled","numberToString","ok","optionalAndThen","optionalMap","print","printError","promiseAll","promiseRace","resolveImportPath","resolveProjectPath","retry","setInterval","setTimeout","sleep","spawn","stopLoop","syntaxTreeJson","syntaxTreeRecords","timeout","validateSyntax","write","writeError"];
}
export function nativeBuiltinTypes(): string[] {
  return ["ChildProcess","FsEvent","FsWatcher","HttpClientResponse","ProcessReadable","ProcessWritable","Promise","Request","Response","Server","Timer"];
}
