# 每日新集數流程

找出頻道上新的逢田珠里依 SHOWROOM 存檔，做成集數檔，驗證後上線。排程任務 `jurii-daily-episode` 每天照這份做；手動補一集也照這份。

動手寫之前先讀 `docs/episode-workflow.md`（段落格式、切段、逐字稿斷句、標籤用字）和 `docs/cast.md`（譯名），這裡不重複。指令都在 repo 根目錄用 Git Bash 跑（PowerShell 5.1 的 `>` 會改編碼，輔助程式會讀錯）。

## 1. 找新影片

```bash
PYTHONIOENCODING=utf-8 yt-dlp --no-update --flat-playlist --playlist-end 80 --print "%(id)s|%(title)s" "https://www.youtube.com/channel/UCS7HVTPZ1h4vMz-3IX7rbTA/videos" \
  | grep -iE "jur|juli|aida|逢田|珠里" \
  | while IFS='|' read -r id title; do f=$(grep -l -- "$id" content/episodes/*.md); echo "${f:-NEW} $id $title"; done
```

- 頻道混著好幾位成員，一週就有十幾支，所以列 80 支。
- 標題寫法不固定，名字也會拼錯，例如 `逢田珠里依（≒JOY）SHOWROOM 2026年11月18日 21:20`、`Jurii Aida (≒JOY) SHOWROOM November 25, 2026 10:04 PM`、`Jurie Aida_SHOWROOM_11_03_2026_22_28`、`Julie Aida_SHOWROOM_11/06/2026_22:49`。
- 標 `NEW` 的是影片 ID 還沒出現在任何集數檔裡的。再用標題日期換成 YYMMDD，確認 `content/episodes/YYMMDD.md` 不存在，才算新的一集。
- 一行輸出都沒有，先確認 yt-dlp 有沒有報錯，再下「沒有新集數」的結論。

## 2. 抓日文字幕

```bash
W=<暫存資料夾>/YYMMDD   # 放 repo 外面
mkdir -p "$W"
PYTHONIOENCODING=utf-8 yt-dlp --no-update --skip-download --write-auto-subs --sub-langs ja --sub-format vtt -o "$W/YYMMDD" "https://www.youtube.com/watch?v=<影片 ID>"
cp "$W/YYMMDD.ja.vtt" content/YYMMDD.ja.vtt
```

還沒有日文自動字幕就跳過這支，回報寫清楚；下次跑會再抓到它。

## 3. 做集數檔

輔助程式在 `scripts/episode-tools/`：

| 程式 | 做什麼 |
|---|---|
| `chunk.py` | 讀字幕的逐字時間，套 `content/glossary.json` 的替換，切成 `[mm:ss] 日文` 一列一列 |
| `zip.py` | 把 `ja.txt` 的時間和 `zh*.txt` 的中文合成逐字稿；沒寫到的列號會略過 |
| `merge.py` | 拿掉語氣詞列、合併太短的列，印出字數分布，寫成 `transcript2.md` |
| `q.py` | 列出【無損還原】裡在逐字稿找不到原文的「」引文 |

1. 切日文：

   ```bash
   T="$PWD/scripts/episode-tools"
   python -I -X utf8 "$T/chunk.py" content/YYMMDD.ja.vtt content/glossary.json > "$W/ja.txt"
   ```

2. 翻成繁體中文（台灣用語），寫進 `$W/zh1.txt`、`zh2.txt`……要分幾個檔都行。一行一列，格式 `列號|中文`，列號是 `ja.txt` 的行號（從 1 起算），不能重複。
3. 合併，看 `merge.py` 印的分布有沒有落在〈逐字稿斷句〉的範圍，沒有就回頭改 `zh*.txt`：

   ```bash
   (cd "$W" && python -I -X utf8 "$T/zip.py" > transcript.md && python -I -X utf8 "$T/merge.py")
   ```

4. 寫 `$W/head.md`：從 front matter 到 `## 【完整逐字稿】` 標題（後面留一行空白）。front matter 照最新一集的樣子：
   - `title`：`逢田珠里依 SHOWROOM YYYY/MM/DD`
   - `episode`：上一集加 1
   - `episodeLabel`：`N月第k回`，數當月第幾集
   - `abstract`：3～6 點
   - `youtube`：影片網址
5. 組起來，補 0.1 秒時間碼：

   ```bash
   cat "$W/head.md" "$W/transcript2.md" > content/episodes/YYMMDD.md
   node scripts/stamp-times.mjs YYMMDD
   ```

## 4. 檢查

```bash
npm run validate:content
python -I -X utf8 scripts/episode-tools/q.py content/episodes/YYMMDD.md
```

`validate:content` 要 0 個 error，新檔不能有 warning；`q.py` 第一行要是 `0`。沒過就修好重跑。

`q.py` 不看【精簡總結】，那一段的「」引文要另外對過逐字稿。

## 5. 上線與回報

- 只 commit `content/episodes/YYMMDD.md` 和 `content/YYMMDD.ja.vtt`，不加其他未追蹤檔案。訊息 `新增 M/D 集數`，然後 push 到 `origin main`。
- 用繁體中文回報：新增哪幾集（附 commit hash）、跳過哪幾支和原因。沒有新集數就一行講完。
