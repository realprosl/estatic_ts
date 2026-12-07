#include <cstdio>
#include <cstdint>
#include <vector>
int main(){ const int64_t n=2000000; std::vector<int64_t> arr; for(int64_t i=0;i<n;i++) arr.push_back(i); int64_t total=0;
 for(int r=0;r<20;r++){ std::vector<int64_t> ev; for(auto v:arr) if(v%2==0) ev.push_back(v); std::vector<int64_t> sq; for(auto v:ev) sq.push_back(v%1000*3); int64_t acc=0; for(auto v:sq) acc+=v; total+=acc; }
 printf("%lld\n",(long long)total); }
