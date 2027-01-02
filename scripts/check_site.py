#!/usr/bin/env python3
"""Pre-deploy static site checks for Archive-Jurii (local + CI hard gate).

Pure Python 3 standard library only (zero external dependencies).
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import posixpath
import re
import subprocess
import sys
from urllib.parse import unquote, urlsplit


DEFAULT_BASE_PATH = "/Archive-Jurii"

TEXT_EXTENSIONS = {".html", ".js", ".css", ".json", ".txt", ".xml"}

FORBIDDEN_OUTPUT_DIRS = {
    "scripts",
    "tools",
    "docs",
    ".git",
    ".github",
    "content",
    "src",
}

REQUIRED_CONTENT_JSON = [
    "content/articles.json",
    "content/songs.json",
    "content/releases.json",
    "content/song-intros.json",
    "content/members.json",
    "content/videos.json",
    "content/glossary.json",
    "content/songs-videos-categories.json",
]

PATH_LEAK_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("Windows 本機路徑", re.compile(r"E:\\{1,2}Documents\\{1,2}AI_Project", re.IGNORECASE)),
    ("macOS 本機路徑", re.compile(r"/Users/jonathan_mac_mini/")),
    ("file:/// 本機 URI", re.compile(r"file:///", re.IGNORECASE)),
]

CO_AUTHOR_RE = re.compile(r"Co-Authored-By:\s*[^\r\n]*(claude|anthropic)[^\r\n]*", re.IGNORECASE)
ANTHROPIC_EMAIL_RE = re.compile(r"noreply@anthropic\.com", re.IGNORECASE)
NOINDEX_RE = re.compile(r"\bnoindex\b", re.IGNORECASE)

SKIP_LINK_SCHEMES = (
    "http://",
    "https://",
    "//",
    "mailto:",
    "tel:",
    "data:",
    "javascript:",
    "blob:",
    "about:",
)
TEMPLATE_PLACEHOLDER_MARKERS = ("${", "{{", "}}", "<%", "%>")


class HtmlInspector(HTMLParser):
    """Extract local href/src attributes and robots meta directives from HTML."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[tuple[str, str, str]] = []
        self.has_robots_noindex = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_lower = tag.lower()
        attr_map: dict[str, str] = {}
        for key, value in attrs:
            key_lower = key.lower()
            val = value or ""
            attr_map[key_lower] = val
            if key_lower in ("href", "src") and value is not None:
                self.links.append((tag_lower, key_lower, value))

        if tag_lower == "meta":
            name = attr_map.get("name", "").strip().lower()
            content = attr_map.get("content", "")
            if name == "robots" and NOINDEX_RE.search(content):
                self.has_robots_noindex = True


def rel_posix(path: Path, base: Path) -> str:
    return path.relative_to(base).as_posix()


def is_within(child: Path, parent_resolved: Path) -> bool:
    try:
        child.resolve().relative_to(parent_resolved)
        return True
    except ValueError:
        return False


def has_page(out_dir: Path, slug_path: str) -> bool:
    clean = slug_path.strip("/")
    if not clean:
        return (out_dir / "index.html").is_file()
    return (out_dir / f"{clean}.html").is_file() or (out_dir / clean / "index.html").is_file()


def check_js_file(js_file: Path) -> tuple[Path, str | None]:
    try:
        proc = subprocess.run(
            ["node", "--check", str(js_file)],
            capture_output=True,
            text=True,
            check=False,
        )
    except FileNotFoundError:
        return js_file, "找不到 node 執行檔，無法執行 node --check"
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout).strip() or f"exit code {proc.returncode}"
        return js_file, detail
    return js_file, None


def check_syntax_and_data(out_dir: Path, repo_dir: Path) -> tuple[list[str], str]:
    errors: list[str] = []

    if not out_dir.is_dir():
        return [f"靜態匯出目錄不存在：{out_dir}"], ""

    html_files = sorted(out_dir.rglob("*.html"))
    if not html_files:
        errors.append(f"{out_dir} 底下找不到任何 .html 檔案")

    # 1a. HTML completeness
    required_tags = ("<html", "</html>", "<head", "<body")
    for html_file in html_files:
        rel = rel_posix(html_file, out_dir)
        try:
            content = html_file.read_text(encoding="utf-8")
        except OSError as exc:
            errors.append(f"HTML 讀取失敗：{rel} ({exc})")
            continue
        if not content.strip():
            errors.append(f"HTML 為空：{rel}")
            continue
        lower = content.lower()
        missing_tags = [tag for tag in required_tags if tag not in lower]
        if missing_tags:
            errors.append(f"HTML 結構不完整：{rel}（缺少 {', '.join(missing_tags)}）")

    # Required core routes in out/
    if not (out_dir / "index.html").is_file():
        errors.append("缺少首頁：out/index.html")

    episode_htmls = [
        p for p in (out_dir / "episodes").rglob("*.html")
    ] if (out_dir / "episodes").is_dir() else []
    if not episode_htmls:
        errors.append("缺少單集輸出頁：out/episodes/*.html 為空")

    article_htmls = [
        p for p in (out_dir / "articles").rglob("*.html")
    ] if (out_dir / "articles").is_dir() else []
    if not article_htmls:
        errors.append("缺少報導・訪談輸出頁：out/articles/*.html 為空")

    song_htmls = [
        p for p in (out_dir / "songs").rglob("*.html")
    ] if (out_dir / "songs").is_dir() else []
    if not song_htmls:
        errors.append("缺少歌曲輸出頁：out/songs/*.html 為空")

    if not has_page(out_dir, "members"):
        errors.append("缺少成員頁：找不到 members.html 或 members/index.html")

    # 1b. JSON validation (out/ + core repo content/*.json)
    json_targets: list[tuple[Path, str]] = []
    seen_json: set[Path] = set()

    for p in sorted(out_dir.rglob("*.json")):
        rp = p.resolve()
        if rp not in seen_json:
            seen_json.add(rp)
            json_targets.append((p, f"out/{rel_posix(p, out_dir)}"))

    for rel_json in REQUIRED_CONTENT_JSON:
        p = repo_dir / rel_json
        if not p.is_file():
            errors.append(f"缺少核心資料檔：{rel_json}")
            continue
        rp = p.resolve()
        if rp not in seen_json:
            seen_json.add(rp)
            json_targets.append((p, rel_json))

    content_dir = repo_dir / "content"
    if content_dir.is_dir():
        for p in sorted(content_dir.rglob("*.json")):
            rel = rel_posix(p, repo_dir)
            if rel.startswith("content/private-lyrics/"):
                continue
            rp = p.resolve()
            if rp not in seen_json:
                seen_json.add(rp)
                json_targets.append((p, rel))

    articles_data = None
    for json_path, label in json_targets:
        try:
            raw = json_path.read_text(encoding="utf-8")
        except OSError as exc:
            errors.append(f"JSON 讀取失敗：{label} ({exc})")
            continue
        if not raw.strip():
            errors.append(f"JSON 檔案為空：{label}")
            continue
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError as exc:
            errors.append(f"JSON 語法錯誤：{label} ({exc})")
            continue
        if parsed is None or (isinstance(parsed, (list, dict, str)) and len(parsed) == 0):
            errors.append(f"JSON 資料內容為空：{label}")
            continue
        if label == "content/articles.json":
            articles_data = parsed

    # 1c. Core episodes & articles non-empty + output correspondence
    episodes_dir = repo_dir / "content" / "episodes"
    episode_mds = sorted(episodes_dir.glob("*.md")) if episodes_dir.is_dir() else []
    if not episode_mds:
        errors.append("核心節目資料為空：content/episodes/*.md 筆數為 0")
    else:
        for ep_md in episode_mds:
            ep_id = ep_md.stem
            if not has_page(out_dir, f"episodes/{ep_id}"):
                errors.append(f"集數缺少對應輸出頁：content/episodes/{ep_md.name} -> episodes/{ep_id}.html")

    if not isinstance(articles_data, list) or len(articles_data) == 0:
        errors.append("核心專訪資料為空：content/articles.json 必須為非空陣列")
    else:
        for idx, item in enumerate(articles_data):
            if isinstance(item, dict) and isinstance(item.get("slug"), str) and item["slug"].strip():
                slug = item["slug"].strip()
                if not has_page(out_dir, f"articles/{slug}"):
                    errors.append(
                        f"專訪缺少對應輸出頁：content/articles.json[{idx}] ({slug}) -> articles/{slug}.html"
                    )

    # 1d. JS syntax validation via node --check
    js_files = sorted(out_dir.rglob("*.js"))
    if not js_files:
        errors.append(f"{out_dir} 底下找不到任何 .js 檔案")
    else:
        max_workers = min(8, os.cpu_count() or 4)
        with ThreadPoolExecutor(max_workers=max_workers) as pool:
            for js_file, err in pool.map(check_js_file, js_files):
                if err:
                    errors.append(f"JS 語法錯誤：{rel_posix(js_file, out_dir)} -> {err}")

    summary = (
        f"{len(html_files)} HTML, {len(json_targets)} JSON, {len(js_files)} JS, "
        f"{len(episode_mds)} episodes, {len(articles_data) if isinstance(articles_data, list) else 0} articles"
    )
    return errors, summary


def resolve_local_link(
    raw_url: str,
    html_file: Path,
    out_dir: Path,
    out_resolved: Path,
    base_path: str,
) -> tuple[bool, str]:
    """Return (exists, reason_if_missing)."""
    trimmed = raw_url.strip()
    if not trimmed or trimmed.startswith("#"):
        return True, ""
    lower = trimmed.lower()
    if lower.startswith(SKIP_LINK_SCHEMES):
        return True, ""
    if any(marker in trimmed for marker in TEMPLATE_PLACEHOLDER_MARKERS):
        return True, ""

    path_part = unquote(urlsplit(trimmed).path)
    if not path_part:
        return True, ""

    norm_base = base_path.rstrip("/")
    if path_part.startswith("/"):
        if norm_base:
            if path_part == norm_base or path_part == f"{norm_base}/":
                rel_str = ""
            elif path_part.startswith(f"{norm_base}/"):
                rel_str = path_part[len(norm_base) + 1 :]
            else:
                return False, f"站內絕對路徑缺少 basePath ({norm_base})"
        else:
            rel_str = path_part.lstrip("/")
        norm_rel = posixpath.normpath(rel_str) if rel_str else ""
    else:
        parent_rel = html_file.parent.relative_to(out_dir).as_posix()
        joined = posixpath.join("" if parent_rel == "." else parent_rel, path_part)
        norm_rel = posixpath.normpath(joined)

    if norm_rel == ".." or norm_rel.startswith("../"):
        return False, "相對路徑超出靜態匯出根目錄"

    if norm_rel in ("", "."):
        candidates = [out_dir / "index.html"]
    else:
        clean = norm_rel.rstrip("/")
        candidates = [
            out_dir / clean,
            out_dir / f"{clean}.html",
            out_dir / clean / "index.html",
        ]

    for candidate in candidates:
        if is_within(candidate, out_resolved) and candidate.is_file():
            return True, ""

    return False, f"目標檔案不存在（解析為 {norm_rel or 'index.html'}）"


def check_links_and_noindex(
    out_dir: Path,
    base_path: str,
) -> tuple[list[str], str, list[str], str]:
    link_errors: list[str] = []
    noindex_errors: list[str] = []

    if not out_dir.is_dir():
        msg = f"靜態匯出目錄不存在：{out_dir}"
        return [msg], "", [msg], ""

    out_resolved = out_dir.resolve()
    html_files = sorted(out_dir.rglob("*.html"))
    checked_links = 0

    for html_file in html_files:
        rel = rel_posix(html_file, out_dir)
        try:
            content = html_file.read_text(encoding="utf-8")
        except OSError as exc:
            link_errors.append(f"HTML 讀取失敗：{rel} ({exc})")
            noindex_errors.append(f"HTML 讀取失敗：{rel} ({exc})")
            continue

        inspector = HtmlInspector()
        inspector.feed(content)
        inspector.close()

        if not inspector.has_robots_noindex:
            noindex_errors.append(f"缺少 <meta name=\"robots\" content=\"...noindex...\">：{rel}")

        seen_in_file: set[tuple[str, str, str]] = set()
        for tag, attr, val in inspector.links:
            key = (tag, attr, val)
            if key in seen_in_file:
                continue
            seen_in_file.add(key)

            trimmed = val.strip()
            if not trimmed or trimmed.startswith("#"):
                continue
            if trimmed.lower().startswith(SKIP_LINK_SCHEMES):
                continue
            if any(marker in trimmed for marker in TEMPLATE_PLACEHOLDER_MARKERS):
                continue

            checked_links += 1
            ok, reason = resolve_local_link(val, html_file, out_dir, out_resolved, base_path)
            if not ok:
                link_errors.append(f"死連結：{rel} <{tag} {attr}=\"{val}\"> -> {reason}")

    return (
        link_errors,
        f"掃描 {len(html_files)} 頁，共驗證 {checked_links} 條站內／相對連結",
        noindex_errors,
        f"全部 {len(html_files)} 頁均含 robots noindex",
    )


def check_path_leaks(out_dir: Path) -> tuple[list[str], str]:
    errors: list[str] = []
    if not out_dir.is_dir():
        return [f"靜態匯出目錄不存在：{out_dir}"], ""

    scanned = 0
    for file_path in sorted(out_dir.rglob("*")):
        if not file_path.is_file():
            continue
        if file_path.suffix.lower() not in TEXT_EXTENSIONS:
            continue
        scanned += 1
        rel = rel_posix(file_path, out_dir)
        try:
            content = file_path.read_text(encoding="utf-8", errors="replace")
        except OSError as exc:
            errors.append(f"文字檔讀取失敗：{rel} ({exc})")
            continue

        for label, pattern in PATH_LEAK_PATTERNS:
            match = pattern.search(content)
            if match:
                line_no = content.count("\n", 0, match.start()) + 1
                errors.append(
                    f"偵測到本機路徑外洩（{label}）：{rel}:{line_no} 命中 {match.group(0)!r}"
                )

    return errors, f"掃描 {scanned} 個發布文字檔，0 筆本機路徑外洩"


def check_clean_output(out_dir: Path) -> tuple[list[str], str]:
    errors: list[str] = []
    if not out_dir.is_dir():
        return [f"靜態匯出目錄不存在：{out_dir}"], ""

    dir_count = 0
    for root, dirnames, _ in os.walk(out_dir):
        root_path = Path(root)
        for dirname in sorted(dirnames):
            dir_count += 1
            if dirname in FORBIDDEN_OUTPUT_DIRS:
                rel = rel_posix(root_path / dirname, out_dir)
                errors.append(f"輸出目錄混入內部目錄：{rel}/")

    return errors, f"掃描 {dir_count} 個子目錄，無內部目錄混入"


def check_commit_text(text: str, label: str) -> list[str]:
    errors: list[str] = []
    for match in CO_AUTHOR_RE.finditer(text):
        errors.append(f"{label} 含禁止的 Co-Authored-By：{match.group(0).strip()!r}")
    if ANTHROPIC_EMAIL_RE.search(text):
        errors.append(f"{label} 含禁止的 Anthropic 信箱：noreply@anthropic.com")
    return errors


def check_git_commits(
    repo_dir: Path,
    commit_count: int = 20,
    commit_msg_file: Path | None = None,
) -> tuple[list[str], str]:
    errors: list[str] = []

    proc = subprocess.run(
        [
            "git",
            "-C",
            str(repo_dir),
            "log",
            "-n",
            str(commit_count),
            "--format=%H%x1f%an%x1f%ae%x1f%cn%x1f%ce%x1f%B%x1e",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout).strip() or f"exit code {proc.returncode}"
        return [f"執行 git log 失敗：{detail}"], ""

    records = [rec for rec in proc.stdout.split("\x1e") if rec.strip()]
    if not records:
        return ["git log 未回傳任何 commit 紀錄"], ""

    for rec in records:
        parts = rec.lstrip("\r\n").split("\x1f", 5)
        if len(parts) < 6:
            continue
        commit_hash, _an, author_email, _cn, committer_email, body = parts
        short_hash = commit_hash[:8]

        for match in CO_AUTHOR_RE.finditer(body):
            errors.append(
                f"commit {short_hash} 訊息含禁止的 Co-Authored-By：{match.group(0).strip()!r}"
            )
        if ANTHROPIC_EMAIL_RE.search(author_email):
            errors.append(f"commit {short_hash} author email 含禁止位址：{author_email}")
        if ANTHROPIC_EMAIL_RE.search(committer_email):
            errors.append(f"commit {short_hash} committer email 含禁止位址：{committer_email}")

    extra_note = ""
    if commit_msg_file is not None:
        if not commit_msg_file.is_file():
            errors.append(f"指定的 commit 訊息檔不存在：{commit_msg_file}")
        else:
            msg_text = commit_msg_file.read_text(encoding="utf-8", errors="replace")
            errors.extend(check_commit_text(msg_text, f"commit 訊息檔 {commit_msg_file}"))
            extra_note = f" + 外部訊息檔 ({commit_msg_file.name})"

    return errors, f"檢查近期 {len(records)} 筆 commits{extra_note}，無 Claude Co-Authored-By 或 Anthropic 作者"


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    default_repo = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(
        description="Archive-Jurii 部署前自動檢查腳本（本機＋CI 硬關卡）"
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=None,
        help="靜態匯出目錄（預設為 <repo-dir>/out）",
    )
    parser.add_argument(
        "--repo-dir",
        type=Path,
        default=default_repo,
        help="Repository 根目錄（預設自動偵測）",
    )
    parser.add_argument(
        "--base-path",
        default=DEFAULT_BASE_PATH,
        help=f"Next.js basePath（預設 {DEFAULT_BASE_PATH}）",
    )
    parser.add_argument(
        "--commit-count",
        type=int,
        default=20,
        help="檢查最近幾筆 git commits（預設 20）",
    )
    parser.add_argument(
        "--check-commit-msg-file",
        type=Path,
        default=None,
        help="額外檢查指定檔案中的 commit 訊息／作者是否違反禁止 Claude Co-Authored-By 規則",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    repo_dir = args.repo_dir.resolve()
    out_dir = (args.out_dir if args.out_dir is not None else repo_dir / "out").resolve()

    print(f"Archive-Jurii 部署前檢查")
    print(f"  repo: {repo_dir}")
    print(f"  out : {out_dir}")
    print()

    syntax_errs, syntax_summary = check_syntax_and_data(out_dir, repo_dir)
    link_errs, link_summary, noindex_errs, noindex_summary = check_links_and_noindex(
        out_dir, args.base_path
    )
    leak_errs, leak_summary = check_path_leaks(out_dir)
    clean_errs, clean_summary = check_clean_output(out_dir)
    git_errs, git_summary = check_git_commits(
        repo_dir, commit_count=args.commit_count, commit_msg_file=args.check_commit_msg_file
    )

    checks = [
        ("1. 語法與資料完整性", syntax_errs, syntax_summary),
        ("2. 站內與相對路徑無死連結", link_errs, link_summary),
        ("3. 防搜尋 noindex", noindex_errs, noindex_summary),
        ("4. 防本機路徑外洩", leak_errs, leak_summary),
        ("5. 發布產物乾淨", clean_errs, clean_summary),
        ("6. 禁止 Claude Co-Authored-By 與 Anthropic 作者", git_errs, git_summary),
    ]

    failed_groups = 0
    for title, errs, summary in checks:
        if errs:
            failed_groups += 1
            print(f"[FAIL] {title}（{len(errs)} 項違規）")
            for err in errs[:30]:
                print(f"  - {err}")
            if len(errs) > 30:
                print(f"  ... 其餘 {len(errs) - 30} 項省略")
        else:
            print(f"[PASS] {title}：{summary}")

    print()
    if failed_groups:
        print(f"RESULT: FAILED（{failed_groups}/6 項檢查未通過）")
        return 1

    print("RESULT: ALL CHECKS PASSED（6/6 項檢查全部通過）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
