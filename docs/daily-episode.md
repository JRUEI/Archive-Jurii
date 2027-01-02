# 每日新集數流程

找出頻道與播放清單上新的逢田珠里依 SHOWROOM 存檔，做成集數檔，驗證後上線。排程任務每天照這份做；手動補一集也照這份。

動手寫之前先讀 `docs/episode-workflow.md`（段落格式、切段、逐字稿斷句、標籤用字）和 `docs/cast.md`（譯名），這裡不重複。下面所有輔助程式都支援直接輸出 UTF-8 檔案（`-o`），PowerShell 與 Git Bash 都能安全執行，不會碰到 PowerShell 5.1 `>` 改寫 UTF-16 編碼的問題。

## 1. 找新影片

```bash
python -I -X utf8 scripts/episode-tools/find_new.py
```

- `find_new.py` 會**同時掃描兩個來源**並以影片 ID 去重：
  1. 逢田珠里依專屬播放清單（網站 Header「影片清單」同源）：`https://www.youtube.com/playlist?list=PLlymhAaiVUgSg8_nmjqRDYykXz0x5SFcV`（最新 30 支）。
  2. 多成員 SHOWROOM 存檔頻道：`https://www.youtube.com/channel/UCS7HVTPZ1h4vMz-3IX7rbTA/videos`（最新 80 支），以不區分大小寫的正則 `jur|juli|aida|逢田|珠里|じゅり|ジュリ` 篩選（容錯各種拼寫與假名變體，例如 `Jurii`、`Jurie`、`Julie`、`逢田珠里依`、`じゅりい`）。
- 標 `NEW` 的是影片 ID 還沒出現在任何 `content/episodes/*.md` 裡的。
- 檔名規則：把標題日期換成 `YYMMDD`。
  - 若 `content/episodes/YYMMDD.md` 尚未存在，這一集 ID 就是 `YYMMDD`。
  - 若同一天有第二場（或更多場）不同影片 ID 的直播，依序命名為 `YYMMDD-2`、`YYMMDD-3`（對應 `content/episodes/YYMMDD-2.md` 與 `content/YYMMDD-2.ja.vtt`，front matter 的 `id` 同樣寫 `"YYMMDD-2"`）。
- 如果 `find_new.py` 回傳非 0 或印出 `ERROR:`，先確認 `yt-dlp` 報錯原因，不要誤判成「沒有新集數」。

## 2. 抓日文字幕

把暫存資料夾 `W` 建在 repo 外面（例如系統暫存目錄 `/tmp/jurii/<ID>` 或 `$env:TEMP\jurii\<ID>`）：

```bash
# <ID> 為 YYMMDD（同日第二場為 YYMMDD-2）
yt-dlp --no-update --skip-download --write-auto-subs --sub-langs ja --sub-format vtt -o "<W>/<ID>" "https://www.youtube.com/watch?v=<影片 ID>"
```

成功抓到 `<W>/<ID>.ja.vtt` 後，複製到 `content/<ID>.ja.vtt`。還沒有日文自動字幕就跳過這支，回報寫清楚；下次排程會再抓到它。

## 3. 做集數檔

輔助程式在 `scripts/episode-tools/`：

| 程式 | 做什麼 |
|---|---|
| `find_new.py` | 同步掃描專屬播放清單與多成員存檔頻道，列出已收／`NEW` 影片 |
| `chunk.py` | 讀字幕的逐字時間，以最長詞優先單次掃描套 `content/glossary.json`（支援 `--episode`），切成 `[mm:ss] 日文` 一列一列 |
| `zip.py` | 把 `ja.txt` 的時間（含 ≥100 分鐘的三位數分鐘）和 `zh*.txt` 的中文合成逐字稿；沒寫到的列號會略過 |
| `merge.py` | 拿掉語氣詞列、合併太短的列，印出字數分布，寫成 `transcript2.md` |
| `q.py` | 列出【無損還原】裡在逐字稿找不到原文的「」引文 |

1. 切日文（若該集在 `glossary.json` 有單集規則可加 `--episode <編號>`）：

   ```bash
   python -I -X utf8 scripts/episode-tools/chunk.py content/<ID>.ja.vtt content/glossary.json -o "<W>/ja.txt"
   ```

2. 翻成繁體中文（台灣用語），寫進 `<W>/zh1.txt`、`zh2.txt`……要分幾個檔都行。一行一列，格式 `列號|中文`，列號是 `ja.txt` 的行號（從 1 起算），不能重複。
3. 合併，看 `merge.py` 印的分布有沒有落在〈逐字稿斷句〉的範圍，沒有就回頭改 `zh*.txt`：

   ```bash
   # 在 <W> 目錄內執行（$T 為 repo 的 scripts/episode-tools 絕對路徑）
   python -I -X utf8 "<T>/zip.py" -o transcript.md
   python -I -X utf8 "<T>/merge.py"
   ```

4. 寫 `<W>/head.md`：從 front matter 到 `## 【完整逐字稿】` 標題（後面留一行空白）。front matter 照最新一集的樣子：
   - `id`：`"<ID>"`（`YYMMDD` 或同日第二場 `YYMMDD-2`）
   - `title`：`逢田珠里依 SHOWROOM YYYY/MM/DD`（同日第二場可附註場次，例如 `（第2場）`）
   - `date`：`YYYY-MM-DD`
   - `episode`：上一集加 1
   - `episodeLabel`：`N月第k回`，數當月第幾集
   - `abstract`：3～6 點
   - `youtube`：影片網址
5. 組起來（UTF-8 寫入 `content/episodes/<ID>.md`），再補 0.1 秒時間碼：

   ```bash
   python -I -X utf8 -c "import pathlib,sys; pathlib.Path(sys.argv[3]).write_text(pathlib.Path(sys.argv[1]).read_text(encoding='utf8')+pathlib.Path(sys.argv[2]).read_text(encoding='utf8'), encoding='utf8', newline='\n')" "<W>/head.md" "<W>/transcript2.md" "content/episodes/<ID>.md"
   node scripts/stamp-times.mjs <ID>
   ```

## 4. 檢查

```bash
npm run validate:content
python -I -X utf8 scripts/episode-tools/q.py content/episodes/<ID>.md
```

`validate:content` 要 0 個 error，新檔不能有 warning；`q.py` 第一行要是 `0`。沒過就修好重跑。

`q.py` 不看【精簡總結】，那一段的「」引文要另外對過逐字稿。

push 前若已完成 `npm run build`，可在本機執行 `npm run check:site`（`python3 scripts/check_site.py`）做部署前檢查（GitHub Actions 部署前也會強制跑這道關卡）。

## 5. 上線與回報

- 只 commit `content/episodes/<ID>.md` 和 `content/<ID>.ja.vtt`，不加其他未追蹤檔案。訊息 `新增 M/D 集數`（同日第二場可寫 `新增 M/D 第2場集數`），然後 push 到 `origin main`。
- 用繁體中文回報：新增哪幾集（附 commit hash）、跳過哪幾支和原因。沒有新集數就一行講完。
