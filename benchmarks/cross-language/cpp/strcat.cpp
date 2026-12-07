#include <cstdio>
#include <cstdint>
#include <string>
int main(){ std::string s; for(int64_t i=0;i<2000000;i++){ s = s + "ab"; } int64_t c=0; for(size_t i=0;i<s.size();i++) if(s[i]==97) c++; printf("%zu %lld\n",s.size(),(long long)c); }
