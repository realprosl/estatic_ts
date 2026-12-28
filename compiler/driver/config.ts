// Declarative configuration only: importing TypeScript never executes it.
import { jsonArrayGet, jsonArrayLength, jsonAsString, jsonIsObject, jsonEscape } from "estatic:json";
import { exitProcess } from "estatic:process/args";
class ConfigReader {
 source:string;at:number;
 constructor(source:string){this.source=source;this.at=0;}
 fail():void{printError("Configuración no declarativa o incompleta; utiliza un objeto literal o JSON");exitProcess(2);}
 skip():void{while(this.at<this.source.length){const c=this.source.charAt(this.at);if(c==" "||c=="\n"||c=="\r"||c=="\t"){this.at+=1;continue;}if(this.source.slice(this.at,this.at+2)=="//"){while(this.at<this.source.length&&this.source.charAt(this.at)!="\n")this.at+=1;continue;}if(this.source.slice(this.at,this.at+2)=="/*"){this.at+=2;while(this.at<this.source.length&&this.source.slice(this.at,this.at+2)!="*/")this.at+=1;if(this.at>=this.source.length)this.fail();this.at+=2;continue;}break;}}
 take(c:string):boolean{this.skip();if(this.source.charAt(this.at)!=c)return false;this.at+=1;return true;}
 word():string{this.skip();const start=this.at;while(this.at<this.source.length&&"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_$".includes(this.source.charAt(this.at)))this.at+=1;if(start==this.at)this.fail();return this.source.slice(start,this.at);}
 quoted():string{this.skip();const delimiter=this.source.charAt(this.at);this.at+=1;let value:string="";while(this.at<this.source.length){let c=this.source.charAt(this.at);this.at+=1;if(c==delimiter)return "\""+jsonEscape(value)+"\"";if(c=="\\"){c=this.source.charAt(this.at);this.at+=1;if(c=="n")c="\n";else if(c=="r")c="\r";else if(c=="t")c="\t";else if(c!="\\"&&c!="\""&&c!="'")this.fail();}value+=c;}this.fail();return "";}
 value():string{this.skip();if(this.take("{")){let fields:string[]=[];let keys:string[]=[];while(!this.take("}")){this.skip();const c=this.source.charAt(this.at);const key:string=c=="\""||c=="'"?this.quoted():"\""+jsonEscape(this.word())+"\"";if(keys.includes(key))this.fail();keys.push(key);if(!this.take(":"))this.fail();fields.push(key+":"+this.value());if(this.take("}"))break;if(!this.take(","))this.fail();}return "{"+fields.join(",")+"}";}if(this.take("[")){let values:string[]=[];while(!this.take("]")){values.push(this.value());if(this.take("]"))break;if(!this.take(","))this.fail();}return "["+values.join(",")+"]";}const c=this.source.charAt(this.at);if(c=="\""||c=="'")return this.quoted();const start=this.at;while(this.at<this.source.length&&!",}] \t\r\n".includes(this.source.charAt(this.at)))this.at+=1;if(start==this.at)this.fail();return this.source.slice(start,this.at);}
 parse():JsonValue{this.skip();if(this.source.slice(this.at,this.at+6)=="import"){while(this.at<this.source.length&&this.source.charAt(this.at)!=";")this.at+=1;this.at+=1;}this.skip();if(this.source.slice(this.at,this.at+6)=="export"){if(this.word()!="export"||this.word()!="default")this.fail();}const encoded=this.value();this.skip();if(this.source.slice(this.at,this.at+2)=="as"){if(this.word()!="as"||this.word()!="const")this.fail();}else if(this.source.slice(this.at,this.at+9)=="satisfies"){this.word();this.word();}this.take(";");this.skip();if(this.at!=this.source.length)this.fail();const result=JSON.parseValue(encoded);if(!jsonIsObject(result))this.fail();return result;}
}
export function parseConfig(source:string):JsonValue{let reader=new ConfigReader(source);return reader.parse();}
export function configStrings(value:JsonValue):string[]{let values:string[]=[];for(let k:number=0;k<jsonArrayLength(value);k=k+1)values.push(jsonAsString(jsonArrayGet(value,k)));return values;}

// Parsea JSON con comentarios (// y /* */) y comas finales (como tsconfig.json) sin abortar si falla.
export function parseJsonLoose(source: string): JsonValue {
  let stripped: string[] = [];
  let at: number = 0;
  let inString: boolean = false;
  while (at < source.length) {
    const c: string = source.charAt(at);
    if (inString) {
      stripped.push(c);
      if (c == "\\" && at + 1 < source.length) {
        at = at + 1;
        stripped.push(source.charAt(at));
      } else if (c == "\"") {
        inString = false;
      }
      at = at + 1;
      continue;
    }
    if (c == "\"") {
      inString = true;
      stripped.push(c);
      at = at + 1;
      continue;
    }
    if (c == "/" && at + 1 < source.length && source.charAt(at + 1) == "/") {
      at = at + 2;
      while (at < source.length && source.charAt(at) != "\n") at = at + 1;
      continue;
    }
    if (c == "/" && at + 1 < source.length && source.charAt(at + 1) == "*") {
      at = at + 2;
      while (at + 1 < source.length && !(source.charAt(at) == "*" && source.charAt(at + 1) == "/")) at = at + 1;
      at = at + 2;
      continue;
    }
    stripped.push(c);
    at = at + 1;
  }
  // Quita comas finales antes de '}' o ']' fuera de cadenas.
  const text: string = stripped.join("");
  let clean: string[] = [];
  inString = false;
  for (let i: number = 0; i < text.length; i = i + 1) {
    const c: string = text.charAt(i);
    if (inString) {
      clean.push(c);
      if (c == "\\" && i + 1 < text.length) {
        i = i + 1;
        clean.push(text.charAt(i));
      } else if (c == "\"") {
        inString = false;
      }
      continue;
    }
    if (c == "\"") {
      inString = true;
      clean.push(c);
      continue;
    }
    if (c == ",") {
      let next: number = i + 1;
      while (next < text.length && " \t\r\n".includes(text.charAt(next))) next = next + 1;
      if (next < text.length && (text.charAt(next) == "}" || text.charAt(next) == "]")) continue;
    }
    clean.push(c);
  }
  return JSON.parseValue(clean.join(""));
}

