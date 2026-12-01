import {IrSource,IrPlace,IrInstruction,IrBlock,IrFunction,IrModule,IrIssue,IrProject,IrDispatch,IrType,IrRuntimeContract,IrLease,IrEffectBorrow,IrEffectContract,IrAnnotation} from "../../ir/model";
import { jsonObjectGet, jsonArrayGet, jsonArrayLength, jsonAsString, jsonAsNumber, jsonAsBool } from "estatic:json";
import { exitProcess } from "estatic:process/args";
function decodestringArray(value:constRef<JsonValue>):string[]{let decoded:string[]=[];const count:number=jsonArrayLength(value);for(let k:number=0;k<count;k=k+1){const item:JsonValue=jsonArrayGet(value,k);decoded.push(jsonAsString(item));}return decoded;}
function decodenumberArray(value:constRef<JsonValue>):number[]{let decoded:number[]=[];const count:number=jsonArrayLength(value);for(let k:number=0;k<count;k=k+1){const item:JsonValue=jsonArrayGet(value,k);decoded.push(jsonAsNumber(item));}return decoded;}
function decodeIrEffectBorrowArray(value:constRef<JsonValue>):IrEffectBorrow[]{let decoded:IrEffectBorrow[]=[];const count:number=jsonArrayLength(value);for(let k:number=0;k<count;k=k+1){const item:JsonValue=jsonArrayGet(value,k);decoded.push(decodeIrEffectBorrow(item));}return decoded;}
export function decodeIrSource(value:constRef<JsonValue>):rc<IrSource>{
const field_generatedId:JsonValue=jsonObjectGet(value,"generatedId");
const field_generatedStart:JsonValue=jsonObjectGet(value,"generatedStart");
const field_generatedEnd:JsonValue=jsonObjectGet(value,"generatedEnd");
const field_moduleId:JsonValue=jsonObjectGet(value,"moduleId");
const field_sourceHash:JsonValue=jsonObjectGet(value,"sourceHash");
const field_file:JsonValue=jsonObjectGet(value,"file");
const field_node:JsonValue=jsonObjectGet(value,"node");
const field_start:JsonValue=jsonObjectGet(value,"start");
const field_end:JsonValue=jsonObjectGet(value,"end");
let decoded: rc<IrSource>=new IrSource(jsonAsString(field_moduleId),jsonAsString(field_sourceHash),jsonAsString(field_file),jsonAsNumber(field_node),jsonAsNumber(field_start),jsonAsNumber(field_end));
decoded.generatedId=jsonAsString(field_generatedId);
decoded.generatedStart=jsonAsNumber(field_generatedStart);
decoded.generatedEnd=jsonAsNumber(field_generatedEnd);
return decoded;}
export function decodeIrModule(value:constRef<JsonValue>):IrModule{
const field_id:JsonValue=jsonObjectGet(value,"id");
const field_sourceHash:JsonValue=jsonObjectGet(value,"sourceHash");
const field_file:JsonValue=jsonObjectGet(value,"file");
const field_initializer:JsonValue=jsonObjectGet(value,"initializer");
const field_finalizer:JsonValue=jsonObjectGet(value,"finalizer");
let decoded=new IrModule(jsonAsString(field_id),jsonAsString(field_sourceHash),jsonAsString(field_file),jsonAsNumber(field_initializer));
decoded.finalizer=jsonAsNumber(field_finalizer);
return decoded;}
export function decodeIrIssue(value:constRef<JsonValue>):IrIssue{
const field_code:JsonValue=jsonObjectGet(value,"code");
const field_message:JsonValue=jsonObjectGet(value,"message");
const field_source:JsonValue=jsonObjectGet(value,"source");
let decoded=new IrIssue(jsonAsString(field_code),jsonAsString(field_message),decodeIrSource(field_source));
return decoded;}
export function decodeIrDispatch(value:constRef<JsonValue>):IrDispatch{
const field_interfaceType:JsonValue=jsonObjectGet(value,"interfaceType");
const field_concreteType:JsonValue=jsonObjectGet(value,"concreteType");
const field_name:JsonValue=jsonObjectGet(value,"name");
const field_signature:JsonValue=jsonObjectGet(value,"signature");
const field_callee:JsonValue=jsonObjectGet(value,"callee");
let decoded=new IrDispatch(jsonAsNumber(field_interfaceType),jsonAsNumber(field_concreteType),jsonAsString(field_name),jsonAsNumber(field_signature),jsonAsNumber(field_callee));
return decoded;}
export function decodeIrType(value:constRef<JsonValue>):rc<IrType>{
const field_methods:JsonValue=jsonObjectGet(value,"methods");
const field_methodTypes:JsonValue=jsonObjectGet(value,"methodTypes");
const field_variants:JsonValue=jsonObjectGet(value,"variants");
const field_tag:JsonValue=jsonObjectGet(value,"tag");
const field_discriminator:JsonValue=jsonObjectGet(value,"discriminator");
const field_discriminatorType:JsonValue=jsonObjectGet(value,"discriminatorType");
const field_discriminatorValue:JsonValue=jsonObjectGet(value,"discriminatorValue");
const field_numericKind:JsonValue=jsonObjectGet(value,"numericKind");
const field_bits:JsonValue=jsonObjectGet(value,"bits");
const field_isSigned:JsonValue=jsonObjectGet(value,"signed");
const field_kind:JsonValue=jsonObjectGet(value,"kind");
const field_arguments:JsonValue=jsonObjectGet(value,"arguments");
const field_fields:JsonValue=jsonObjectGet(value,"fields");
const field_names:JsonValue=jsonObjectGet(value,"names");
const field_symbolId:JsonValue=jsonObjectGet(value,"symbolId");
const field_resource:JsonValue=jsonObjectGet(value,"resource");
const field_length:JsonValue=jsonObjectGet(value,"length");
let decoded: rc<IrType>=new IrType(jsonAsString(field_kind));
decoded.methods=decodestringArray(field_methods);
decoded.methodTypes=decodenumberArray(field_methodTypes);
decoded.variants=decodenumberArray(field_variants);
decoded.tag=jsonAsString(field_tag);
decoded.discriminator=jsonAsString(field_discriminator);
decoded.discriminatorType=jsonAsNumber(field_discriminatorType);
decoded.discriminatorValue=jsonAsString(field_discriminatorValue);
decoded.numericKind=jsonAsString(field_numericKind);
decoded.bits=jsonAsNumber(field_bits);
decoded.isSigned=jsonAsBool(field_isSigned);
decoded.arguments=decodenumberArray(field_arguments);
decoded.fields=decodenumberArray(field_fields);
decoded.names=decodestringArray(field_names);
decoded.symbolId=jsonAsString(field_symbolId);
decoded.resource=jsonAsBool(field_resource);
decoded.length=jsonAsNumber(field_length);
return decoded;}
export function decodeIrRuntimeContract(value:constRef<JsonValue>):IrRuntimeContract{
const field_name:JsonValue=jsonObjectGet(value,"name");
const field_parameters:JsonValue=jsonObjectGet(value,"parameters");
const field_returns:JsonValue=jsonObjectGet(value,"returns");
const field_effects:JsonValue=jsonObjectGet(value,"effects");
const field_capability:JsonValue=jsonObjectGet(value,"capability");
let decoded=new IrRuntimeContract(jsonAsString(field_name),decodenumberArray(field_parameters),jsonAsNumber(field_returns),decodestringArray(field_effects),jsonAsString(field_capability));
return decoded;}
export function decodeIrEffectBorrow(value:constRef<JsonValue>):IrEffectBorrow{
const field_source:JsonValue=jsonObjectGet(value,"source");
const field_callback:JsonValue=jsonObjectGet(value,"callback");
const field_root:JsonValue=jsonObjectGet(value,"root");
const field_mode:JsonValue=jsonObjectGet(value,"mode");
let decoded=new IrEffectBorrow(decodeIrSource(field_source),jsonAsString(field_callback),jsonAsString(field_root),jsonAsString(field_mode));
return decoded;}
export function decodeIrEffectContract(value:constRef<JsonValue>):IrEffectContract{
const field_source:JsonValue=jsonObjectGet(value,"source");
const field_phase:JsonValue=jsonObjectGet(value,"phase");
const field_creation:JsonValue=jsonObjectGet(value,"creation");
const field_callees:JsonValue=jsonObjectGet(value,"callees");
const field_parameters:JsonValue=jsonObjectGet(value,"parameters");
const field_reads:JsonValue=jsonObjectGet(value,"reads");
const field_writes:JsonValue=jsonObjectGet(value,"writes");
const field_moves:JsonValue=jsonObjectGet(value,"moves");
const field_invokes:JsonValue=jsonObjectGet(value,"invokes");
const field_retains:JsonValue=jsonObjectGet(value,"retains");
const field_returned:JsonValue=jsonObjectGet(value,"returned");
const field_borrows:JsonValue=jsonObjectGet(value,"borrows");
const field_unknown:JsonValue=jsonObjectGet(value,"unknown");
const field_recursive:JsonValue=jsonObjectGet(value,"recursive");
const field_external:JsonValue=jsonObjectGet(value,"external");
let decoded=new IrEffectContract(decodeIrSource(field_source));
decoded.phase=jsonAsString(field_phase);
decoded.creation=jsonAsNumber(field_creation);
decoded.callees=decodenumberArray(field_callees);
decoded.parameters=decodestringArray(field_parameters);
decoded.reads=decodestringArray(field_reads);
decoded.writes=decodestringArray(field_writes);
decoded.moves=decodestringArray(field_moves);
decoded.invokes=decodestringArray(field_invokes);
decoded.retains=decodestringArray(field_retains);
decoded.returned=decodestringArray(field_returned);
decoded.borrows=decodeIrEffectBorrowArray(field_borrows);
decoded.unknown=jsonAsBool(field_unknown);
decoded.recursive=jsonAsBool(field_recursive);
decoded.external=jsonAsBool(field_external);
return decoded;}
export function decodeIrAnnotation(value:constRef<JsonValue>):IrAnnotation{
const field_source:JsonValue=jsonObjectGet(value,"source");
const field_target:JsonValue=jsonObjectGet(value,"target");
const field_name:JsonValue=jsonObjectGet(value,"name");
const field_arguments:JsonValue=jsonObjectGet(value,"arguments");
let decoded=new IrAnnotation(decodeIrSource(field_source),decodeIrSource(field_target),jsonAsString(field_name),decodestringArray(field_arguments));
return decoded;}

// Read project arrays one element at a time. Keeping a second full JSON DOM for
// a compiler-sized IR would multiply memory use before typed decoding begins.
class WireCursor {
 at:number;end:number;
 // Orígenes ya leídos, por su texto: casi todas las instrucciones repiten uno.
 sources:Map<string,rc<IrSource>>;
 constructor(size:number){this.at=0;this.end=size;this.sources=new Map<string,rc<IrSource>>();}
 fail():void{printError("Se requiere ets-ir-2 verificado con success:true (JSON inválido)");exitProcess(1);}
 // Bytes con charCodeAt: charAt crea un string por carácter (#319).
 skip(text:constRef<string>):void{while(this.at<this.end){const c:number=text.charCodeAt(this.at);if(c!=32&&c!=9&&c!=13&&c!=10)break;this.at+=1;}}
 take(text:constRef<string>,token:string):boolean{this.skip(text);if(this.at>=this.end||text.charCodeAt(this.at)!=token.charCodeAt(0))return false;this.at+=1;return true;}
 expect(text:constRef<string>,token:string):void{if(!this.take(text,token))this.fail();}
 read(text:constRef<string>):string{
  this.skip(text);const start:number=this.at;let depth:number=0;let quoted:boolean=false;
  while(this.at<this.end){const c:number=text.charCodeAt(this.at);
   if(quoted){this.at+=1;if(c==92){if(this.at>=this.end)this.fail();this.at+=1;}else if(c==34){quoted=false;if(depth==0)return text.slice(start,this.at);}continue;}
   if(c==34){quoted=true;this.at+=1;continue;}
   if(c==91||c==123){depth+=1;this.at+=1;continue;}
   if(c==93||c==125){if(depth==0)break;depth-=1;this.at+=1;if(depth==0)return text.slice(start,this.at);continue;}
   if(depth==0&&(c==44||c==32||c==9||c==13||c==10))break;
   this.at+=1;
  }
  if(quoted||depth!=0||start==this.at)this.fail();return text.slice(start,this.at);
 }
}
// Funciones (casi todo el IR): se leen directamente del texto, sin construir un
// DOM por función. Un campo desconocido se salta y el orden no importa (#344).
function wireText(cursor:ref<WireCursor>,text:constRef<string>):string{
 cursor.expect(text,"\"");const start:number=cursor.at;
 while(cursor.at<cursor.end){const c:number=text.charCodeAt(cursor.at);
  if(c==34){const plain:string=text.slice(start,cursor.at);cursor.at+=1;return plain;}
  if(c==92){cursor.at=start-1;const value:JsonValue=JSON.parseValue(cursor.read(text));return jsonAsString(value);}
  cursor.at+=1;}
 cursor.fail();return "";
}
function wireNumber(cursor:ref<WireCursor>,text:constRef<string>):number{
 cursor.skip(text);const start:number=cursor.at;let negative:boolean=false;if(cursor.at<cursor.end&&text.charCodeAt(cursor.at)==45){negative=true;cursor.at+=1;}
 let value:number=0;let digits:number=0;
 while(cursor.at<cursor.end){const digit:number=text.charCodeAt(cursor.at)-48;if(digit<0||digit>9)break;value=value*10+digit;digits=digits+1;cursor.at+=1;}
 const next:number=cursor.at<cursor.end?text.charCodeAt(cursor.at):0;
 if(digits==0||digits>15||next==46||next==101||next==69){cursor.at=start;const other:JsonValue=JSON.parseValue(cursor.read(text));return jsonAsNumber(other);}
 return negative?-value:value;
}
function wireBool(cursor:ref<WireCursor>,text:constRef<string>):boolean{const value:string=cursor.read(text);if(value!="true"&&value!="false")cursor.fail();return value=="true";}
function wireNumbers(cursor:ref<WireCursor>,text:constRef<string>):number[]{
 let decoded:number[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){decoded.push(wireNumber(cursor,text));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
function wireTexts(cursor:ref<WireCursor>,text:constRef<string>):string[]{
 let decoded:string[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){decoded.push(wireText(cursor,text));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
function wireSource(cursor:ref<WireCursor>,text:constRef<string>):rc<IrSource>{
 const raw:string=cursor.read(text);const known:Optional<rc<IrSource>>=cursor.sources.get(raw);if(known.isPresent())return known.value();
 const value:JsonValue=JSON.parseValue(raw);const made:rc<IrSource>=decodeIrSource(value);cursor.sources.set(raw,made);return made;
}
function wirePlace(cursor:ref<WireCursor>,text:constRef<string>):rc<IrPlace>{
 let decoded:rc<IrPlace>=new IrPlace("",0,0,false,new IrSource("","","",-1,0,0));decoded.kind="";decoded.base=0;decoded.index=0;decoded.field=0;
 cursor.expect(text,"{");if(cursor.take(text,"}"))return decoded;
 while(true){
  const key:string=wireText(cursor,text);cursor.expect(text,":");
  if(key=="name")decoded.name=wireText(cursor,text);
  else if(key=="symbolId")decoded.symbolId=wireText(cursor,text);
  else if(key=="kind")decoded.kind=wireText(cursor,text);
  else if(key=="base")decoded.base=wireNumber(cursor,text);
  else if(key=="index")decoded.index=wireNumber(cursor,text);
  else if(key=="field")decoded.field=wireNumber(cursor,text);
  else if(key=="typeId")decoded.typeId=wireNumber(cursor,text);
  else if(key=="global")decoded.global=wireNumber(cursor,text);
  else if(key=="parameter")decoded.parameter=wireBool(cursor,text);
  else if(key=="readOnly")decoded.readOnly=wireBool(cursor,text);
  else if(key=="source")decoded.source=wireSource(cursor,text);
  else cursor.read(text);
  if(cursor.take(text,"}"))break;cursor.expect(text,",");
 }return decoded;
}
function wireInstruction(cursor:ref<WireCursor>,text:constRef<string>,unknown:rc<IrSource>):rc<IrInstruction>{
 let decoded:rc<IrInstruction>=new IrInstruction("",0,0,unknown);decoded.continuation=0;decoded.lease=0;decoded.contract=0;decoded.signature=0;decoded.place=0;decoded.callee=0;
 cursor.expect(text,"{");if(cursor.take(text,"}"))return decoded;
 while(true){
  const key:string=wireText(cursor,text);cursor.expect(text,":");
  if(key=="op")decoded.op=wireText(cursor,text);
  else if(key=="effects")decoded.effects=wireTexts(cursor,text);
  else if(key=="result")decoded.result=wireNumber(cursor,text);
  else if(key=="typeId")decoded.typeId=wireNumber(cursor,text);
  else if(key=="operands")decoded.operands=wireNumbers(cursor,text);
  else if(key=="place")decoded.place=wireNumber(cursor,text);
  else if(key=="callee")decoded.callee=wireNumber(cursor,text);
  else if(key=="contract")decoded.contract=wireNumber(cursor,text);
  else if(key=="lease")decoded.lease=wireNumber(cursor,text);
  else if(key=="continuation")decoded.continuation=wireNumber(cursor,text);
  else if(key=="signature")decoded.signature=wireNumber(cursor,text);
  else if(key=="text")decoded.text=wireText(cursor,text);
  else if(key=="names")decoded.names=wireTexts(cursor,text);
  else if(key=="source")decoded.source=wireSource(cursor,text);
  else cursor.read(text);
  if(cursor.take(text,"}"))break;cursor.expect(text,",");
 }return decoded;
}
function wireBlock(cursor:ref<WireCursor>,text:constRef<string>,unknown:rc<IrSource>):rc<IrBlock>{
 let decoded:rc<IrBlock>=new IrBlock(unknown);decoded.value=0;
 cursor.expect(text,"{");if(cursor.take(text,"}"))return decoded;
 while(true){
  const key:string=wireText(cursor,text);cursor.expect(text,":");
  if(key=="terminator")decoded.terminator=wireText(cursor,text);
  else if(key=="value")decoded.value=wireNumber(cursor,text);
  else if(key=="targets")decoded.targets=wireNumbers(cursor,text);
  else if(key=="source")decoded.source=wireSource(cursor,text);
  else if(key=="instructions"){cursor.expect(text,"[");if(!cursor.take(text,"]"))while(true){decoded.instructions.push(wireInstruction(cursor,text,unknown));if(cursor.take(text,"]"))break;cursor.expect(text,",");}}
  else cursor.read(text);
  if(cursor.take(text,"}"))break;cursor.expect(text,",");
 }return decoded;
}
function wireLease(cursor:ref<WireCursor>,text:constRef<string>):IrLease{
 let decoded=new IrLease(0,0,"");cursor.expect(text,"{");if(cursor.take(text,"}"))return decoded;
 while(true){
  const key:string=wireText(cursor,text);cursor.expect(text,":");
  if(key=="place")decoded.place=wireNumber(cursor,text);else if(key=="value")decoded.value=wireNumber(cursor,text);else if(key=="mode")decoded.mode=wireText(cursor,text);
  else cursor.read(text);
  if(cursor.take(text,"}"))break;cursor.expect(text,",");
 }return decoded;
}
function wireFunction(cursor:ref<WireCursor>,text:constRef<string>,unknown:rc<IrSource>):rc<IrFunction>{
 let decoded:rc<IrFunction>=new IrFunction("","",0,unknown);decoded.receiverType=0;decoded.bodyReturns=0;
 cursor.expect(text,"{");if(cursor.take(text,"}"))return decoded;
 while(true){
  const key:string=wireText(cursor,text);cursor.expect(text,":");
  if(key=="name")decoded.name=wireText(cursor,text);
  else if(key=="effectContracts")decoded.effectContracts=wireNumbers(cursor,text);
  else if(key=="signature")decoded.signature=wireText(cursor,text);
  else if(key=="leases"){cursor.expect(text,"[");if(!cursor.take(text,"]"))while(true){decoded.leases.push(wireLease(cursor,text));if(cursor.take(text,"]"))break;cursor.expect(text,",");}}
  else if(key=="captureSymbols")decoded.captureSymbols=wireTexts(cursor,text);
  else if(key=="captureTypes")decoded.captureTypes=wireNumbers(cursor,text);
  else if(key=="captureModes")decoded.captureModes=wireTexts(cursor,text);
  else if(key=="symbolId")decoded.symbolId=wireText(cursor,text);
  else if(key=="returns")decoded.returns=wireNumber(cursor,text);
  else if(key=="bodyReturns")decoded.bodyReturns=wireNumber(cursor,text);
  else if(key=="asynchronous")decoded.asynchronous=wireBool(cursor,text);
  else if(key=="generator")decoded.generator=wireBool(cursor,text);
  else if(key=="frameValues")decoded.frameValues=wireNumbers(cursor,text);
  else if(key=="framePlaces")decoded.framePlaces=wireNumbers(cursor,text);
  else if(key=="parameterTypes")decoded.parameterTypes=wireNumbers(cursor,text);
  else if(key=="values")decoded.values=wireNumbers(cursor,text);
  else if(key=="receiverType")decoded.receiverType=wireNumber(cursor,text);
  else if(key=="substitutionFrom")decoded.substitutionFrom=wireTexts(cursor,text);
  else if(key=="substitutionTo")decoded.substitutionTo=wireTexts(cursor,text);
  else if(key=="source")decoded.source=wireSource(cursor,text);
  else if(key=="places"){cursor.expect(text,"[");if(!cursor.take(text,"]"))while(true){decoded.places.push(wirePlace(cursor,text));if(cursor.take(text,"]"))break;cursor.expect(text,",");}}
  else if(key=="blocks"){cursor.expect(text,"[");if(!cursor.take(text,"]"))while(true){decoded.blocks.push(wireBlock(cursor,text,unknown));if(cursor.take(text,"]"))break;cursor.expect(text,",");}}
  else cursor.read(text);
  if(cursor.take(text,"}"))break;cursor.expect(text,",");
 }return decoded;
}
function scalarString(cursor:ref<WireCursor>,text:constRef<string>):string{const value:JsonValue=JSON.parseValue(cursor.read(text));return jsonAsString(value);}
function scalarNumber(cursor:ref<WireCursor>,text:constRef<string>):number{const value:JsonValue=JSON.parseValue(cursor.read(text));return jsonAsNumber(value);}
function scalarBool(cursor:ref<WireCursor>,text:constRef<string>):boolean{const value:JsonValue=JSON.parseValue(cursor.read(text));return jsonAsBool(value);}
function streamIrAnnotationArray(cursor:ref<WireCursor>,text:constRef<string>):IrAnnotation[]{
 let decoded:IrAnnotation[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){const item:JsonValue=JSON.parseValue(cursor.read(text));decoded.push(decodeIrAnnotation(item));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
function streamIrDispatchArray(cursor:ref<WireCursor>,text:constRef<string>):IrDispatch[]{
 let decoded:IrDispatch[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){const item:JsonValue=JSON.parseValue(cursor.read(text));decoded.push(decodeIrDispatch(item));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
function streamIrEffectContractArray(cursor:ref<WireCursor>,text:constRef<string>):IrEffectContract[]{
 let decoded:IrEffectContract[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){const item:JsonValue=JSON.parseValue(cursor.read(text));decoded.push(decodeIrEffectContract(item));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
function streamIrFunctionArray(cursor:ref<WireCursor>,text:constRef<string>):rc<IrFunction>[]{
 const unknown:rc<IrSource>=new IrSource("","","",-1,0,0);let decoded:rc<IrFunction>[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){decoded.push(wireFunction(cursor,text,unknown));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
function streamIrIssueArray(cursor:ref<WireCursor>,text:constRef<string>):IrIssue[]{
 let decoded:IrIssue[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){const item:JsonValue=JSON.parseValue(cursor.read(text));decoded.push(decodeIrIssue(item));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
function streamIrModuleArray(cursor:ref<WireCursor>,text:constRef<string>):IrModule[]{
 let decoded:IrModule[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){const item:JsonValue=JSON.parseValue(cursor.read(text));decoded.push(decodeIrModule(item));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
function streamIrPlaceArray(cursor:ref<WireCursor>,text:constRef<string>):rc<IrPlace>[]{
 let decoded:rc<IrPlace>[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){decoded.push(wirePlace(cursor,text));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
function streamIrRuntimeContractArray(cursor:ref<WireCursor>,text:constRef<string>):IrRuntimeContract[]{
 let decoded:IrRuntimeContract[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){const item:JsonValue=JSON.parseValue(cursor.read(text));decoded.push(decodeIrRuntimeContract(item));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
function streamIrTypeArray(cursor:ref<WireCursor>,text:constRef<string>):rc<IrType>[]{
 let decoded:rc<IrType>[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){const item:JsonValue=JSON.parseValue(cursor.read(text));decoded.push(decodeIrType(item));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
function streamnumberArray(cursor:ref<WireCursor>,text:constRef<string>):number[]{
 let decoded:number[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){const item:JsonValue=JSON.parseValue(cursor.read(text));decoded.push(jsonAsNumber(item));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
function streamstringArray(cursor:ref<WireCursor>,text:constRef<string>):string[]{
 let decoded:string[]=[];cursor.expect(text,"[");if(cursor.take(text,"]"))return decoded;
 while(true){const item:JsonValue=JSON.parseValue(cursor.read(text));decoded.push(jsonAsString(item));if(cursor.take(text,"]"))break;cursor.expect(text,",");}return decoded;
}
export function parseIrProject(text:string):IrProject{
 let cursor=new WireCursor(text.length);let project=new IrProject();let format:string="";let sawDiagnostics:boolean=false;cursor.expect(text,"{");
 while(!cursor.take(text,"}")){
  const key:string=scalarString(cursor,text);cursor.expect(text,":");
  if(key=="format")format=scalarString(cursor,text);
  else if(key=="dispatches"){project.dispatches=streamIrDispatchArray(cursor,text);}
  else if(key=="effectContracts"){project.effectContracts=streamIrEffectContractArray(cursor,text);}
  else if(key=="annotations"){project.annotations=streamIrAnnotationArray(cursor,text);}
  else if(key=="runtimeContracts"){project.runtimeContracts=streamIrRuntimeContractArray(cursor,text);}
  else if(key=="typeDefinitions"){project.typeDefinitions=streamIrTypeArray(cursor,text);}
  else if(key=="finalizationOrder"){project.finalizationOrder=streamnumberArray(cursor,text);}
  else if(key=="types"){project.types=streamstringArray(cursor,text);}
  else if(key=="modules"){project.modules=streamIrModuleArray(cursor,text);}
  else if(key=="globals"){project.globals=streamIrPlaceArray(cursor,text);}
  else if(key=="functions"){project.functions=streamIrFunctionArray(cursor,text);}
  else if(key=="initializationOrder"){project.initializationOrder=streamnumberArray(cursor,text);}
  else if(key=="entry"){project.entry=scalarNumber(cursor,text);}
  else if(key=="diagnostics"){project.diagnostics=streamIrIssueArray(cursor,text);sawDiagnostics=true;}
  else if(key=="success"){project.success=scalarBool(cursor,text);}
  else cursor.read(text);
  if(cursor.take(text,"}"))break;cursor.expect(text,",");
 }
 cursor.skip(text);
 if(cursor.at!=text.length||format!="ets-ir-2"||!project.success||!sawDiagnostics||project.diagnostics.length!=0)cursor.fail();return project;
}
