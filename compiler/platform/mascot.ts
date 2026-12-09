import {terminal,environment,environmentDefined,pause} from "./host";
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
// Cinco líneas: antena, cabeza, cara, cuerpo y pies. `eyes` son tres columnas; `raised` levanta el brazo.
function mascotSprite(eyes:string,raised:boolean,spark:boolean,message:string,title:string):string[]{
 const body:string="36";
 const antenna:string=mascotPaint(spark?"33;1":"35","✦");
 const arm:string=raised?mascotPaint(body,"╱"):" ";
 const down:string=raised?" ":mascotPaint(body,"╲");
 let lines:string[]=[];
 lines.push("      "+antenna);
 lines.push("   "+mascotPaint(body,"╭───────╮"));
 lines.push("   "+mascotPaint(body,"│")+"  "+mascotPaint("97;1",eyes)+"  "+mascotPaint(body,"│")+arm+"  "+mascotPaint("1",title));
 lines.push("   "+mascotPaint(body,"╰─┬───┬─╯")+down+"  "+message);
 lines.push("     "+mascotPaint(body,"┴")+"   "+mascotPaint(body,"┴"));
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
 writeError(ESC+"[?25l");
 mascotDraw(mascotSprite(steps[0],true,true,"",title));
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
