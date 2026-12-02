import re
import statistics as s

rows = []
for l in open("transcript.md", encoding="utf8"):
    m = re.match(r"\[(\d+):(\d+)\] \[逢田珠里依\] (.*)", l.strip())
    if m:
        rows.append([int(m[1]) * 60 + int(m[2]), m[3]])

FILLER = {"嗯", "嗯 嗯", "嗯嗯", "嗯嗯嗯", "呢", "啊", "欸", "呼", "嗚", "咦", "那個", "嗯嗯嗯嗯"}
rows = [r for r in rows if r[1] not in FILLER]
L = lambda t: len(re.sub(r"\[[^\]]*\]|［[^］]*］|\s", "", t))

out = []
i = 0
while i < len(rows):
    t0, txt = rows[i]
    last = t0
    j = i + 1
    while (
        j < len(rows)
        and rows[j][0] - last <= 3
        and L(txt) <= 8
        and L(txt) + L(rows[j][1]) <= 14
        and "［唱歌］" not in txt + rows[j][1]
    ):
        txt += " " + rows[j][1]
        last = rows[j][0]
        j += 1
    out.append((t0, txt))
    i = j

n = [L(t) for _, t in out]
print(len(out), "median", s.median(n), "<=5", round(sum(x <= 5 for x in n) / len(n), 2), ">17", sum(x > 17 for x in n))
with open("transcript2.md", "w", encoding="utf8", newline="\n") as f:
    for t, txt in out:
        f.write(f"[{t // 60:02d}:{t % 60:02d}] [逢田珠里依] {txt}\n\n")
