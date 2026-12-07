const n=3000000; const a=new Array(); let x=12345n; for(let i=0;i<n;i++){ x=(x*1103515245n+12345n)%2147483648n; a.push(Number(x)); }
a.sort((p,q)=>p<q?-1:p>q?1:0); let ch=0n; for(let i=0;i<n;i+=1000) ch=(ch*31n+BigInt(a[i]))%1000000007n; console.log(a[0]+" "+a[n-1]+" "+ch);
