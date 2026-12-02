import glob
ja=[l.rstrip('\n') for l in open('ja.txt',encoding='utf8')]
out=[];seen=set()
for f in glob.glob('zh*.txt'):
    for l in open(f,encoding='utf8'):
        l=l.rstrip('\n')
        if not l: continue
        n,t=l.split('|',1); n=int(n)
        assert n not in seen, n; seen.add(n)
        out.append((n,t))
out.sort()
for n,t in out:
    ts=ja[n-1][1:6]
    m,s=int(ts[:2]),int(ts[3:])
    tag=f"{m:02d}:{s:02d}"
    print(f"[{tag}] [逢田珠里依] {t}\n")
