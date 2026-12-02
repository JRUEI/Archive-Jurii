import re, sys, json
vtt = open(sys.argv[1], encoding='utf8').read()
gl = json.load(open(sys.argv[2], encoding='utf8'))['global']
def t2s(t):
    h,m,s = t.split(':'); return int(h)*3600+int(m)*60+float(s)
words = []
blocks = vtt.split('\n\n')
for b in blocks:
    ls = b.strip('\n').split('\n')
    if not ls or '-->' not in ls[0]: continue
    start = t2s(ls[0].split(' --> ')[0])
    for l in ls[1:]:
        if '<c>' not in l: continue
        first, *rest = re.split(r'(<\d\d:\d\d:\d\d\.\d+>)', l)
        cur = start
        toks = [(cur, first)]
        for i in range(0, len(rest), 2):
            toks.append((t2s(rest[i][1:-1]), rest[i+1]))
        for t, w in toks:
            w = re.sub(r'</?c>', '', w)
            if w.strip(): words.append((t, w.strip()))
# chunk: sentence end, or 、/pause when long
chunks=[]; cur=[]; 
def flush():
    global cur
    if cur: chunks.append(cur); cur=[]
prev_t=None
for t,w in words:
    jl = sum(len(x[1]) for x in cur)
    if cur and prev_t is not None and t-prev_t>=1.5: flush()
    elif cur and jl>=14 and (cur[-1][1] in '、' or (t-prev_t)>=0.4): flush()
    elif cur and jl>=24: flush()
    cur.append((t,w)); prev_t=t
    if w in '。？！?!': flush()
flush()
# merge same integer second
rows=[]
for c in chunks:
    sec=int(c[0][0]); text=''.join(w for _,w in c)
    if rows and rows[-1][0]==sec: rows[-1][1]+=text
    else: rows.append([sec,text])
for sec,text in rows:
    for k,v in gl.items(): text=text.replace(k,v)
    m,s=divmod(sec,60)
    print(f"[{m:02d}:{s:02d}] {text}")
