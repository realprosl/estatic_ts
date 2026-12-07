let best=0,bestLen=0; for(let s=1;s<3000000;s++){ let n=s,len=1; while(n!==1){ if(n%2===0) n=n/2; else n=3*n+1; len++; } if(len>bestLen){bestLen=len;best=s;} }
console.log(best+" "+bestLen);
