import re,sys
t=open(sys.argv[1],encoding='utf-8').read()
body,tr=t.split('## 【完整逐字稿】')
norm=lambda s:re.sub(r'[\s，。！？、,.!?「」…~～・]','',s)
T=norm(''.join(re.sub(r'^\[[\d:.]+\] \[[^\]]+\] ','',l) for l in tr.splitlines()))
bad=[q for q in re.findall(r'「([^」]+)」',body.split('## 【無損還原】')[1]) if norm(q) not in T]
print(len(bad)); print('\n'.join(bad))
