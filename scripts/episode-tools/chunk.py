import argparse
import json
import re
import sys

parser = argparse.ArgumentParser(description="Chunk YouTube auto-sub VTT into [mm:ss] Japanese lines.")
parser.add_argument("vtt", help="Path to .ja.vtt file")
parser.add_argument("glossary", help="Path to content/glossary.json")
parser.add_argument("--episode", help="Optional episode number to also apply episode-specific glossary rules")
parser.add_argument("-o", "--output", help="Optional UTF-8 output path (defaults to stdout)")
args = parser.parse_args()

vtt = open(args.vtt, encoding="utf8").read()
gl_data = json.load(open(args.glossary, encoding="utf8"))
rules = dict(gl_data.get("global", {}))
if args.episode:
    rules.update(gl_data.get("episodes", {}).get(str(args.episode), {}))

# Single-pass longest-first matching (consistent with scripts/glossary-dry-run.mjs)
active_rules = {k: v for k, v in rules.items() if k and k != v}
glossary_re = (
    re.compile("|".join(re.escape(k) for k in sorted(active_rules, key=len, reverse=True)))
    if active_rules
    else None
)


def t2s(t):
    h, m, s = t.split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


words = []
blocks = vtt.replace("\r\n", "\n").split("\n\n")
for b in blocks:
    ls = b.strip("\n").split("\n")
    if not ls or "-->" not in ls[0]:
        continue
    start = t2s(ls[0].split(" --> ")[0])
    for l in ls[1:]:
        if "<c>" not in l:
            continue
        first, *rest = re.split(r"(<\d\d:\d\d:\d\d\.\d+>)", l)
        cur = start
        toks = [(cur, first)]
        for i in range(0, len(rest), 2):
            toks.append((t2s(rest[i][1:-1]), rest[i + 1]))
        for t, w in toks:
            w = re.sub(r"</?c>", "", w)
            if w.strip():
                words.append((t, w.strip()))

# chunk: sentence end, or 、/pause when long
chunks = []
cur = []


def flush():
    global cur
    if cur:
        chunks.append(cur)
        cur = []


prev_t = None
for t, w in words:
    jl = sum(len(x[1]) for x in cur)
    if cur and prev_t is not None and t - prev_t >= 1.5:
        flush()
    elif cur and jl >= 14 and (cur[-1][1] in "、" or (t - prev_t) >= 0.4):
        flush()
    elif cur and jl >= 24:
        flush()
    cur.append((t, w))
    prev_t = t
    if w in "。？！?!":
        flush()
flush()

# merge same integer second
rows = []
for c in chunks:
    sec = int(c[0][0])
    text = "".join(w for _, w in c)
    if rows and rows[-1][0] == sec:
        rows[-1][1] += text
    else:
        rows.append([sec, text])

out_lines = []
for sec, text in rows:
    if glossary_re:
        text = glossary_re.sub(lambda m: active_rules[m.group(0)], text)
    m, s = divmod(sec, 60)
    out_lines.append(f"[{m:02d}:{s:02d}] {text}\n")

content = "".join(out_lines)
if args.output:
    with open(args.output, "w", encoding="utf8", newline="\n") as fh:
        fh.write(content)
else:
    sys.stdout.write(content)
