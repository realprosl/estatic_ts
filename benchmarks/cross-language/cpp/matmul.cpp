#include <cstdio>
#include <cstdint>
#include <vector>
int main(){ const int64_t n=400; std::vector<double> a,b,c; for(int64_t i=0;i<n*n;i++){ a.push_back((i%7)*1.0); b.push_back((i%5)*1.0); c.push_back(0.0);} 
 for(int64_t i=0;i<n;i++) for(int64_t k=0;k<n;k++){ double aik=a[i*n+k]; for(int64_t j=0;j<n;j++) c[i*n+j]=c[i*n+j]+aik*b[k*n+j]; }
 double tr=0; for(int64_t i=0;i<n;i++) tr+=c[i*n+i]; printf("%.0f\n",tr); }
