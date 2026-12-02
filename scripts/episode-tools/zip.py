import glob
import sys

args = sys.argv[1:]
out_path = None
if len(args) == 2 and args[0] == "-o":
    out_path = args[1]
elif args:
    sys.exit("Usage: python zip.py [-o transcript.md]")

ja = [l.rstrip("\n") for l in open("ja.txt", encoding="utf8")]
out = []
seen = set()
for f in sorted(glob.glob("zh*.txt")):
    for l in open(f, encoding="utf8"):
        l = l.rstrip("\n")
        if not l:
            continue
        n, t = l.split("|", 1)
        n = int(n)
        assert n not in seen, n
        seen.add(n)
        out.append((n, t))
out.sort()

lines = []
for n, t in out:
    row = ja[n - 1]
    end = row.index("]")
    ts = row[1:end]
    m, s = map(int, ts.split(":"))
    lines.append(f"[{m:02d}:{s:02d}] [逢田珠里依] {t}\n\n")

content = "".join(lines)
if out_path:
    with open(out_path, "w", encoding="utf8", newline="\n") as fh:
        fh.write(content)
else:
    sys.stdout.write(content)
