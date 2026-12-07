#include <cstdio>
#include <cstdint>
#include <vector>
#include <memory>
struct Point{int64_t x,y;};
int main(){ const int64_t n=3000000; std::vector<std::unique_ptr<Point>> p; for(int64_t i=0;i<n;i++) p.push_back(std::make_unique<Point>(Point{i,i*2}));
 int64_t sum=0; for(int r=0;r<5;r++) for(int64_t i=0;i<n;i++) sum+=p[i]->x+p[i]->y; printf("%lld\n",(long long)sum); }
