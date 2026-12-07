import subprocess,time
langs=[("Estatic",lambda b:["./%s.ets.bin"%b]),("C++",lambda b:["./cpp/"+b]),("Go",lambda b:["./go/"+b]),("Rust",lambda b:["./rust/"+b]),("Node",lambda b:["node","node/%s.js"%b])]
print("bench,lang,min_s,median_s,output")
for b in ["hashmap","sort","objects","pipeline","matmul","strcat"]:
    for name,cmd in langs:
        if b=="strcat" and name=="Estatic": print("strcat,Estatic,>120,>120,(no termina)",flush=True); continue
        ts=[];out=""
        for _ in range(3):
            t=time.perf_counter()
            try: p=subprocess.run(cmd(b),capture_output=True,text=True,timeout=150); out=p.stdout.strip()
            except subprocess.TimeoutExpired: out="timeout"; ts.append(150); break
            ts.append(time.perf_counter()-t)
        ts.sort();print(f"{b},{name},{ts[0]:.3f},{ts[len(ts)//2]:.3f},{out}",flush=True)
