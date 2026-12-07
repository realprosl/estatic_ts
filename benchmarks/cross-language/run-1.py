import subprocess,time,resource,sys,os
progs={"fib":None,"sieve":None,"collatz":None,"mandel":None}
langs=[("Estatic",lambda b:["./%s.ets.bin"%b]),("C++",lambda b:["./cpp/"+b]),("Go",lambda b:["./go/"+b]),("Rust",lambda b:["./rust/"+b]),("Node",lambda b:["node","node/%s.js"%b])]
print("bench,lang,min_s,median_s,maxrss_MB,output")
for b in progs:
    for name,cmd in langs:
        ts=[];out="";rss=0
        for _ in range(3):
            r0=resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss
            t=time.perf_counter();p=subprocess.run(cmd(b),capture_output=True,text=True,timeout=600);d=time.perf_counter()-t
            ts.append(d);out=p.stdout.strip()
            rss=max(rss,resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss)
        ts.sort();print(f"{b},{name},{ts[0]:.3f},{ts[1]:.3f},{rss/1024:.0f},{out}",flush=True)
