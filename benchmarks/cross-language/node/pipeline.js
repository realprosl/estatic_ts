const n=2000000; const arr=[]; for(let i=0;i<n;i++) arr.push(i); let total=0;
for(let r=0;r<20;r++){ const ev=arr.filter(v=>v%2===0); const sq=ev.map(v=>v%1000*3); total+=sq.reduce((a,v)=>a+v,0); } console.log(String(total));
