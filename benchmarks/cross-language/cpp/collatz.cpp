#include <cstdio>
#include <cstdint>
int main(){ int64_t best=0,bestLen=0; for(int64_t s=1;s<3000000;s++){ int64_t n=s,len=1; while(n!=1){ if(n%2==0) n=n/2; else n=3*n+1; len++; } if(len>bestLen){bestLen=len;best=s;} }
 printf("%lld %lld\n",(long long)best,(long long)bestLen); }
