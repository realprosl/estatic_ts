#include <cstdio>
#include <cstdint>
#include <string>
#include <unordered_map>
int main(){ std::unordered_map<std::string,int64_t> m; const int64_t n=1000000; for(int64_t i=0;i<n;i++) m["k"+std::to_string(i)]=i;
 int64_t sum=0; for(int64_t i=0;i<n;i++){ auto it=m.find("k"+std::to_string(i)); sum+= it==m.end()?0:it->second; } printf("%zu %lld\n",m.size(),(long long)sum); }
