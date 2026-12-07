const n=400; const a=[],b=[],c=[]; for(let i=0;i<n*n;i++){ a.push((i%7)*1.0); b.push((i%5)*1.0); c.push(0.0); }
for(let i=0;i<n;i++) for(let k=0;k<n;k++){ const aik=a[i*n+k]; for(let j=0;j<n;j++) c[i*n+j]=c[i*n+j]+aik*b[k*n+j]; }
let tr=0; for(let i=0;i<n;i++) tr+=c[i*n+i]; console.log(tr.toFixed(0));
