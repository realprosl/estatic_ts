import {terminal,environment,environmentDefined,pause,exists,readText,compilerHome} from "./host";
// Mascota de etsc ("Etsi"): un chip con antena dibujado con ANSI. Solo se anima en un terminal
// interactivo (stderr es un tty, sin NO_COLOR ni CI, TERM distinto de dumb) y se puede apagar con
// ETSC_NO_MASCOT=1. En cualquier otro caso no escribe nada.
const ESC:string="";
function mascotPaint(code:string,text:string):string{return ESC+"["+code+"m"+text+ESC+"[0m";}
export function mascotEnabled():boolean{
 return terminal()&&!environmentDefined("NO_COLOR")&&environment("TERM")!="dumb"&&environment("CI")==""&&environment("ETSC_NO_MASCOT")=="";
}
// Cara de una línea para el indicador de progreso (cinco columnas): parpadea y mira.
export function mascotFace(frame:number):string{
 const faces:string[]=["(•ᴗ•)","(•ᴗ•)","(•ᴗ•)","(•ᴗ•)","(-ᴗ-)","(•ᴗ•)","(°ᴗ°)","(•ᴗ•)","(•ᴗ•)","(•ᴗ•)","(-ᴗ-)","(•ᴗ•)"];
 return mascotPaint("36",faces[frame%faces.length]);
}
// El dibujo vive en messages/mascot.txt (lo comparten el instalador y etsc); aquí se rellena.
// Sin el fichero no se dibuja nada. `eyes` son tres columnas; `raised` levanta el brazo.
function mascotSprite(eyes:string,raised:boolean,spark:boolean,message:string,title:string):string[]{
 let root:string=environment("ESTC_ROOT");if(root=="")root=compilerHome();
 const file:string=root+"/messages/mascot.txt";
 let lines:string[]=[];
 if(!exists(file))return lines;
 const antenna:string=spark?ESC+"[33;1m✦"+ESC+"[36m":ESC+"[35m✦"+ESC+"[36m";
 const rows:string[]=readText(file).split("\n");
 for(let k:number=0;k<rows.length;k+=1){
  if(rows[k]=="")continue;
  let line:string=rows[k].split("{antenna}").join(antenna);
  line=line.split("{eyes}").join(ESC+"[97;1m"+eyes+ESC+"[36m");
  line=line.split("{arm}").join(raised?"╱":" ");
  line=line.split("{down}").join(raised?" ":"╲");
  line=line.split("{title}").join(ESC+"[0;1m"+title+ESC+"[0m");
  line=line.split("{message}").join(ESC+"[0m"+message);
  lines.push(ESC+"[36m"+line+ESC+"[0m");
 }
 return lines;
}
function mascotDraw(lines:string[]):void{for(let k:number=0;k<lines.length;k+=1)writeError(lines[k]+"\n");}
function mascotRedraw(lines:string[]):void{
 writeError(ESC+"["+numberToString(lines.length)+"A");
 for(let k:number=0;k<lines.length;k+=1)writeError(ESC+"[2K"+lines[k]+"\n");
}
// Saluda: parpadea y mueve el brazo ~1 s. Termina con la mascota contenta y `message` al lado.
export function mascotIntro(title:string,message:string):void{
 if(!mascotEnabled())return;
 const steps:string[]=["•ᴗ•","•ᴗ•","-ᴗ-","•ᴗ•","•ᴗ•","-ᴗ-","^ᴗ^"];
 const first:string[]=mascotSprite(steps[0],true,true,"",title);
 if(first.length==0)return;
 writeError(ESC+"[?25l");
 mascotDraw(first);
 for(let k:number=1;k<steps.length;k+=1){
  pause(130);
  mascotRedraw(mascotSprite(steps[k],k%2==1,k%2==0,k==steps.length-1?message:"",title));
 }
 writeError(ESC+"[?25h");
}
// Versión estática (sin pausas) para el final de una tarea larga.
export function mascotDone(title:string,message:string):void{
 if(!mascotEnabled())return;
 mascotDraw(mascotSprite("^ᴗ^",true,true,message,title));
}
