"""Scan both the multi-member SHOWROOM archive channel and Jurii's dedicated playlist
to find YouTube videos not yet recorded in content/episodes/*.md.
"""

import glob
import os
import re
import subprocess
import sys

CHANNEL_URL = "https://www.youtube.com/channel/UCS7HVTPZ1h4vMz-3IX7rbTA/videos"
PLAYLIST_URL = "https://www.youtube.com/playlist?list=PLlymhAaiVUgSg8_nmjqRDYykXz0x5SFcV"
TITLE_PATTERN = re.compile(r"jur|juli|aida|逢田|珠里|じゅり|ジュリ", re.IGNORECASE)
MISSING_TITLES = {"", "NA", "[Private video]", "[Deleted video]"}


def yt_env() -> dict[str, str]:
    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    return env


def fetch_flat(url: str, limit: int) -> list[tuple[str, str]]:
    cmd = [
        "yt-dlp",
        "--no-update",
        "--flat-playlist",
        "--playlist-end",
        str(limit),
        "--print",
        "%(id)s|%(title)s",
        url,
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", env=yt_env())
    if proc.returncode != 0:
        raise RuntimeError(f"yt-dlp failed ({proc.returncode}) for {url}:\n{proc.stderr.strip()}")
    rows: list[tuple[str, str]] = []
    for line in proc.stdout.splitlines():
        if "|" not in line:
            continue
        vid, title = line.split("|", 1)
        vid = vid.strip()
        if vid:
            rows.append((vid, title.strip()))
    return rows


def probe_title(vid: str) -> str | None:
    """Resolve real title for a playlist-only video whose flat title is NA/missing.
    Returns None when the video is private, deleted, or otherwise unavailable.
    """
    cmd = [
        "yt-dlp",
        "--no-update",
        "--js-runtimes",
        "node",
        "--skip-download",
        "--print",
        "%(title)s",
        f"https://www.youtube.com/watch?v={vid}",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", env=yt_env())
    if proc.returncode != 0:
        return None
    title = proc.stdout.strip().splitlines()
    return title[0].strip() if title and title[0].strip() not in MISSING_TITLES else None


def load_existing_map() -> dict[str, str]:
    id_re = re.compile(r"(?:youtu\.be/|youtube\.com/(?:watch\?(?:.*&)?v=|(?:embed|v)/))([a-zA-Z0-9_-]{11})")
    existing: dict[str, str] = {}
    for path in sorted(glob.glob(os.path.join("content", "episodes", "*.md"))):
        text = open(path, encoding="utf-8").read()
        for m in id_re.finditer(text):
            existing[m.group(1)] = path.replace("\\", "/")
    return existing


def main() -> int:
    errors: list[str] = []
    combined: dict[str, list] = {}

    sources = [
        ("playlist", PLAYLIST_URL, 30, False),
        ("channel", CHANNEL_URL, 80, True),
    ]
    for label, url, limit, filter_title in sources:
        try:
            for vid, title in fetch_flat(url, limit):
                if filter_title and not TITLE_PATTERN.search(title):
                    continue
                if vid not in combined:
                    combined[vid] = [title, [label]]
                else:
                    if combined[vid][0] in MISSING_TITLES and title not in MISSING_TITLES:
                        combined[vid][0] = title
                    if label not in combined[vid][1]:
                        combined[vid][1].append(label)
        except RuntimeError as exc:
            errors.append(str(exc))

    if errors:
        for err in errors:
            print(f"ERROR: {err}", file=sys.stderr)
        if not combined:
            return 1

    existing = load_existing_map()
    if not combined:
        print("ERROR: 0 matching videos returned from both sources.", file=sys.stderr)
        return 1

    for vid, (title, srcs) in combined.items():
        status = existing.get(vid, "NEW")
        if status == "NEW" and title in MISSING_TITLES:
            resolved = probe_title(vid)
            if resolved is None:
                status = "UNAVAILABLE"
            else:
                title = resolved
        src_tag = "+".join(srcs)
        print(f"{status}\t{vid}\t[{src_tag}]\t{title}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
