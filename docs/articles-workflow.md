# 專訪整理流程

找出還沒收進 `content/articles.json` 的逢田珠里依（≒JOY）專訪，寫成中文整理稿，加進「報導・訪談」頁。排程任務 `jurii-articles-watch` 每週照這份做；手動加一篇也照 3～6 的寫法。

## 1. 讀現況

讀 `docs/cast.md`（譯名一律照這份）、`content/articles.json`，以及一篇現有整理稿（`content/articles/vanitymix-rockstarsama.md`）當格式範本。`articles.json` 裡已有的 `url` 都算已收，不重做。

## 2. 搜尋

- 用網路搜尋，日文關鍵字為主，只看最近 30 天：「逢田珠里依 インタビュー」「≒JOY インタビュー」「ニアジョイ インタビュー」，加上當期新歌名（從 `articles.json` 最新一篇的標題推）。
- 常見媒體：音楽ナタリー、USEN encore、VANITYMIX、STREAM（strmweb.jp）、Real Sound、WWSチャンネル、BUBKA、ENTAME next、モデルプレス、BARKS、Pop'n'Roll。
- 只收專訪、對談，而且受訪者包含逢田珠里依，或主題是 ≒JOY 團體作品。珠里依沒出場的要在開頭寫明，像 `strm-rockstarsama.md`。
- 新聞稿（MV 公開、銷量、發售資訊）不收。

## 3. 讀原文

讀全文再寫。碰到 403 或人機驗證（例如 natalie.mu）就停，不用其他方式繞過；把標題和網址記下來，回報時請使用者手動貼內文。

## 4. 寫整理稿

每篇一份 `content/articles/<媒體>-<主題>.md`，檔名（slug）用英數小寫加連字號。

- 開頭一段寫媒體、受訪成員、採訪者，最後一句是「以下是本站用中文整理的重點。」
- `## 珠里依說了什麼` 放最前面，其他成員的內容在後面。每一點都標明是誰說的（`**名字**：內容`）。
- 用自己的話寫摘要，不整段翻譯原文；只引用短的歌詞或關鍵句。
- 只用標題和清單。網站不支援 markdown 表格。

## 5. 加進 `content/articles.json`

| 欄位 | 內容 |
|---|---|
| `slug` | 整理稿檔名，不含 `.md` |
| `date` | `YYYY-MM-DD`；頁面查不到日期就填 `YYYY-MM` |
| `media` | 媒體名稱 |
| `type` | `專訪` |
| `title` | 原文標題 |
| `url` | 原文網址 |
| `summary` | 2～4 句，以珠里依為主 |

## 6. 驗證

`npm run verify` 要通過，沒過就修好重跑。

## 7. 上線與回報

- 只 commit 這次新增的 `content/articles/*.md` 和 `content/articles.json`，不加其他未追蹤檔案。訊息 `報導・訪談：新增〈作品名〉某某專訪整理`。
- 排程跑的：直接 push 到 `origin main`，用 `gh run watch` 確認部署成功。手動加的照 AGENTS.md，先回報再 push。
- 用繁體中文回報：新增哪幾篇（媒體、日期、commit hash）、因人機驗證讀不到而需要使用者貼內文的報導（標題和網址）。略過的新聞稿一行帶過；沒有新報導就一行說「本週沒有新專訪」。
