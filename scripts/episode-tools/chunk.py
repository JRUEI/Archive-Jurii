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


SENTENCE_END = "。？！?!"
SOFT_LEN = 14  # from here on, break at 、 or a pause
HARD_LEN = 24  # always break


def split_untimed(text):
    """Split a caption without per-word times into sentences, then by length."""
    pieces = []
    for sentence in re.findall(rf"[^{SENTENCE_END}]*[{SENTENCE_END}]+[」』）)]*|[^{SENTENCE_END}]+$", text):
        piece = ""
        for i, ch in enumerate(sentence):
            piece += ch
            # never leave the closing punctuation on a line of its own
            if not re.search(r"\w", sentence[i + 1 :]):
                piece += sentence[i + 1 :]
                break
            if (len(piece) >= SOFT_LEN and ch == "、") or (len(piece) >= HARD_LEN and sentence[i + 1] != "、"):
                pieces.append(piece)
                piece = ""
        pieces.append(piece)
    return pieces


# (time, text, kind)
#   word:  has its own time
#   short: caption of a single short phrase, no <c>; its time is the caption start and it flows like a word
#   piece: part of a caption shown all at once, time estimated, always its own chunk
#   punct: punctuation-only caption, closes the previous word
words = []
prev_lines = []  # lines of the last non-empty caption, to spot reprints
blocks = vtt.replace("\r\n", "\n").split("\n\n")
for b in blocks:
    ls = b.strip("\n").split("\n")
    if not ls or "-->" not in ls[0]:
        continue
    start, end = (t2s(x.split()[0]) for x in ls[0].split(" --> "))
    plain = [re.sub(r"<[^>]+>", "", l).strip() for l in ls[1:]]
    seen = prev_lines
    prev_lines = [p for p in plain if p] or prev_lines
    for l, text in zip(ls[1:], plain):
        if "<c>" not in l:
            # skip blanks, reprints of the previous caption and sound-only lines like [音楽]
            if not text or text in seen or not re.sub(r"\[[^\]]*\]", "", text).strip():
                continue
            if not re.search(r"\w", text):
                words.append((start, text, "punct"))
                continue
            pieces = split_untimed(text)
            if len(pieces) == 1 and len(text) < SOFT_LEN:
                words.append((start, text, "short"))
                continue
            pos = 0
            for piece in pieces:
                kind = "piece" if re.search(r"\w", piece) else "punct"
                words.append((start + (end - start) * pos / len(text), piece, kind))
                pos += len(piece)
            continue
        first, *rest = re.split(r"(<\d\d:\d\d:\d\d\.\d+>)", l)
        cur = start
        toks = [(cur, first)]
        for i in range(0, len(rest), 2):
            toks.append((t2s(rest[i][1:-1]), rest[i + 1]))
        for t, w in toks:
            w = re.sub(r"</?c>", "", w)
            if w.strip():
                words.append((t, w.strip(), "word"))

# chunk: sentence end, or 、/pause when long
chunks = []
cur = []


def flush():
    global cur
    if cur:
        chunks.append(cur)
        cur = []


prev_t = None
for t, w, kind in words:
    if kind == "punct":
        if cur:
            cur.append((prev_t, w))
            if w[-1] in SENTENCE_END:
                flush()
        elif chunks:
            chunks[-1].append((prev_t, w))
        continue
    if kind == "piece":
        flush()
        cur.append((t, w))
        flush()
        prev_t = t
        continue
    jl = sum(len(x[1]) for x in cur)
    if cur and prev_t is not None and t - prev_t >= 1.5:
        flush()
    elif cur and jl >= SOFT_LEN and (cur[-1][1] in "、" or (t - prev_t) >= 0.4):
        flush()
    elif cur and (jl >= HARD_LEN or (kind == "short" and jl + len(w) > HARD_LEN)):
        flush()
    cur.append((t, w))
    prev_t = t
    if w in SENTENCE_END or (kind == "short" and w[-1] in SENTENCE_END):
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
