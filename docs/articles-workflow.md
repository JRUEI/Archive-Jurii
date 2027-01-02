# 專訪整理流程

找出還沒收進 `content/articles.json` 的逢田珠里依（≒JOY）專訪，寫成中文整理稿，加進「報導・訪談」頁；若同一作品累積達 2 篇以上，同步維護跨篇專題總整。排程任務 `jurii-articles-watch` 每週照這份做；手動加一篇也照 3～7 的寫法。

## 1. 讀現況

讀 `docs/cast.md`（譯名一律照這份）、`content/articles.json`、一篇現有整理稿（`content/articles/vanitymix-rockstarsama.md`）以及一篇跨篇專題總整範本（`content/dossiers/rockstarsama.json`）。`articles.json` 裡已有的 `url` 都算已收，不重做。

## 2. 搜尋

- 用網路搜尋，日文關鍵字為主，只看最近 30 天：「逢田珠里依 インタビュー」「≒JOY インタビュー」「ニアジョイ インタビュー」，加上當期新歌名（從 `articles.json` 最新一篇的標題推）。
- 常見媒體：音楽ナタリー、USEN encore、VANITYMIX、STREAM（strmweb.jp）、Real Sound、WWSチャンネル、BUBKA、ENTAME next、モデルプレス、BARKS、Pop'n'Roll。
- 只收專訪、對談，而且受訪者包含逢田珠里依，或主題是 ≒JOY 團體作品。珠里依沒出場的要在開頭寫明，並將 `juriiFeatured` 設為 `false`，像 `strm-rockstarsama.md`。
- 新聞稿（MV 公開、銷量、發售資訊）不收。

## 3. 讀原文

讀全文再寫。碰到 403 或人機驗證（例如 natalie.mu）就停，不用其他方式繞過；把標題和網址記下來，回報時請使用者手動貼內文。

## 4. 寫整理稿

每篇一份 `content/articles/<媒體>-<主題>.md`，檔名（slug）用英數小寫加連字號。

- 開頭一段寫媒體、受訪成員、採訪者，最後一句是「以下是本站用中文整理的重點。」
- `## 珠里依說了什麼` 放最前面，其他成員的內容在後面。
  - 若 `## 珠里依說了什麼` 超過 5 點，用 2～3 個 `### 主題分類` 分群（例如 `### 談新曲與表演`、`### MV 與造型`、`### 回顧與目標`），避免長清單黏成文字牆。
  - 其他成員提到珠里依的內容統一放在 `- **其他成員提到她**：`（單則可直接接在冒號後，多則用縮排 `- ` 子條列），前端會自動移到珠里依那張卡片的最後一列。
- 每一點用 `- **小標**：內容` 格式（珠里依那一段會排成左標右文，其他章節是粗體小標接內容）。
- 多位成員回答同一題的區塊（例如歌詞解讀、年度目標、憧憬對象、MV 角色），一律寫成 `- **成員漢字名**：內容`，**不要把多人回答塞進同一段分號散文**；一人一列，逢田珠里依的名字會自動標亮。
- 用自己的話寫摘要，不整段翻譯原文；只引用短的歌詞或關鍵句。
- 只用標題和清單。網站不支援 markdown 表格。

## 5. 加進 `content/articles.json`

| 欄位 | 內容 |
|---|---|
| `slug` | 整理稿檔名，不含 `.md` |
| `date` | `YYYY-MM-DD`；頁面查不到日期就填 `YYYY-MM` |
| `media` | 媒體名稱 |
| `type` | `專訪`（或 `報導`、`對談`） |
| `work` | 所屬作品或企劃名稱，用於列表分組（例如 `6th 單曲《ロックスター様》`）。封面圖自動用《》裡那首歌的 MV，所以歌名（或發行名稱）要跟 `content/songs.json`、`content/releases.json` 一字不差；對不到就改用寫著作品名的底色塊，不會壞 |
| `workSlug` | 作品分組代號，英數小寫加連字號（例如 `rockstarsama`）；同作品所有文章共用同一個 `workSlug` |
| `juriiFeatured` | 布林值；珠里依有受訪填 `true`，沒出場填 `false` |
| `groupNote` | 簡短受訪分組說明，畫面只顯示「｜」後面那段（例如 `後半組 6 人受訪`、`前半組 6 人受訪｜珠里依未出場`） |
| `members` | 受訪成員漢字名陣列（字串陣列），珠里依放第一個或照原分組列皆可 |
| `interviewer` | 採訪者或編輯部名稱 |
| `headline` | 中文導讀主標（20～35 字，一眼看出這篇重點；原文標題會自動退居副標） |
| `angle` | 一句話說明本篇與同作品其他專訪的差異切角，畫面只顯示「｜」後面那段 |
| `tags` | 3～4 個短關鍵字膠囊（字串陣列） |
| `tldr` | 2～3 句「30 秒重點速覽」（字串陣列，優先寫珠里依重點） |
| `title` | 原文標題 |
| `url` | 原文網址 |
| `summary` | 2～4 句中文摘要，供 meta description 與相容備援使用 |

## 6. 更新跨篇專題總整（`content/dossiers/<workSlug>.json`）

同一 `workSlug` 在 `content/articles.json` 累積達到 **2 篇以上**時，建立或更新 `content/dossiers/<workSlug>.json`（僅有 1 篇的獨立專訪不用建檔）：

- 欄位格式比照 `content/dossiers/rockstarsama.json`：`slug`（須與檔名和 `workSlug` 一致）、`work`、`title`、`period`、`subtitle`、`topics`、`matrices`。
- `topics`：將該作品所有文章裡**珠里依相關發言**依主題歸類並去重合併（例如新曲唱跳、MV 幕後、B 面曲與互動、目標回顧）；每張卡片必須在 `sources` 列出所有出處文章的 `slug`，並填寫 `merged`（例如 `去重合併 2 篇`、`整合 2 篇專訪`、`單篇獨家`；只留作紀錄，畫面直接列出處）。跨篇的「其他成員提到珠里依」集中收成一張卡片（寬度由版面自動排，不用再填 `wide`）。
- `matrices`：將跨篇可橫向比較的題目（例如各人歌詞解讀、年度夢想舞台、憧憬對象、MV 角色）各整理成一張對照表，全部列在頁面上，逢田珠里依會自動排第一；成員名寫完整漢字，照片才對得到。

## 7. 驗證

`npm run verify` 要通過（會同時檢查 `articles.json`、`articles/*.md`、`dossiers/*.json` 的所有 `sources` 對應，並在 `npm run build` 後執行 `npm run check:site`／`python3 scripts/check_site.py` 部署前檢查），沒過就修好重跑；也可在 build 後單獨跑 `npm run check:site`。

## 8. 上線與回報

- 只 commit 這次新增或更新的 `content/articles/*.md`、`content/articles.json`，以及同步更新的 `content/dossiers/*.json`，不加其他未追蹤檔案。訊息 `報導・訪談：新增〈作品名〉某某專訪整理`（若有同步更新總整可加 `並更新跨篇總整`）。
- 排程跑的：直接 push 到 `origin main`，用 `gh run watch` 確認部署成功。手動加的照 AGENTS.md，先回報再 push。
- 用繁體中文回報：新增哪幾篇（媒體、日期、commit hash）、是否同步更新哪份跨篇專題總整、因人機驗證讀不到而需要使用者貼內文的報導（標題和網址）。略過的新聞稿一行帶過；沒有新報導就一行說「本週沒有新專訪」。
