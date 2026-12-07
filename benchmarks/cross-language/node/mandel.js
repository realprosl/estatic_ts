const size=1200.0,maxIter=200; let inside=0;
for(let py=0.0;py<size;py+=1.0) for(let px=0.0;px<size;px+=1.0){ const cr=3.0*px/size-2.0, ci=2.0*py/size-1.0; let zr=0,zi=0,k=0;
 while(k<maxIter && zr*zr+zi*zi<=4.0){ const t=zr*zr-zi*zi+cr; zi=2.0*zr*zi+ci; zr=t; k++; } if(k===maxIter) inside++; }
console.log(String(inside));
