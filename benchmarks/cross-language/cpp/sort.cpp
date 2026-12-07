#include <cstdio>
#include <cstdint>
#include <vector>
#include <algorithm>
int main(){ const int64_t n=3000000; std::vector<int64_t> a; int64_t x=12345; for(int64_t i=0;i<n;i++){ x=(x*1103515245+12345)%2147483648LL; a.push_back(x);} 
 std::sort(a.begin(),a.end(),[](int64_t p,int64_t q){return p<q;}); int64_t ch=0; for(int64_t i=0;i<n;i+=1000) ch=(ch*31+a[i])%1000000007; printf("%lld %lld %lld\n",(long long)a[0],(long long)a[n-1],(long long)ch); }
