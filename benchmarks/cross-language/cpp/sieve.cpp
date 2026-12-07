#include <cstdio>
#include <cstdint>
#include <vector>
int main(){ const int64_t n=20000000; std::vector<bool> c; for(int64_t i=0;i<=n;i++) c.push_back(false);
 int64_t count=0; for(int64_t i=2;i<=n;i++){ if(!c[i]){ count++; for(int64_t j=i*i;j<=n;j+=i) c[j]=true; } }
 printf("%lld\n",(long long)count); }
