#include <cstdio>
#include <cstdint>
int main(){ const double size=1200.0; const int64_t maxIter=200; int64_t inside=0;
 for(double py=0.0;py<size;py+=1.0) for(double px=0.0;px<size;px+=1.0){ double cr=3.0*px/size-2.0, ci=2.0*py/size-1.0, zr=0,zi=0; int64_t k=0;
  while(k<maxIter && zr*zr+zi*zi<=4.0){ double t=zr*zr-zi*zi+cr; zi=2.0*zr*zi+ci; zr=t; k++; } if(k==maxIter) inside++; }
 printf("%lld\n",(long long)inside); }
