const m=new Map(); const n=1000000; for(let i=0;i<n;i++) m.set("k"+i,i); let sum=0; for(let i=0;i<n;i++) sum+=(m.get("k"+i)??0); console.log(m.size+" "+sum);
