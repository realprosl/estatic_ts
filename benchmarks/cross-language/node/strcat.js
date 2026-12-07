let s=""; for(let i=0;i<2000000;i++){ s=s+"ab"; } let c=0; for(let i=0;i<s.length;i++) if(s.charCodeAt(i)===97) c++; console.log(s.length+" "+c);
