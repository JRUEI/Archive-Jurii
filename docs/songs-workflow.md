# 歌曲・影片新增流程

「歌曲・影片」（`/songs`）的內容全部來自 `content/` 的 JSON。新增東西只要加一筆資料，不用改程式，也不用存縮圖（直接用 YouTube 的）。陣列裡放哪個位置都可以，頁面會自己照日期排。

| 要新增 | 改哪個檔 | 出現在 |
|---|---|---|
| 一首歌 | `content/songs.json` | 歌曲 |
| 一張單曲、專輯、演唱會 DVD／BD | `content/releases.json` | 歌曲 |
| 一支影片或 Shorts | `content/videos.json` | 影片、Shorts |
| 一種新的影片分類 | `content/songs-videos-categories.json` | 篩選鈕 |

最省事的做法是複製同類的上一筆來改。改完跑 `npm run validate:content`：重複、對不到的歌曲、沒看過的分類、缺來源都會報 error，error 會擋部署。

## 查資料

- 發行、品番、價格、特典：官網 discography（nearly-equal-joy.jp）。
- 詞曲、center、收錄曲：Sony Music Labels 在 PR TIMES 的新聞稿，或 MV 的 YouTube 說明欄。
- 查不到或互相矛盾就留空，不要用粉絲站補。成員名字用 `content/members.json` 的漢字寫法。

## 一首歌（songs.json）

- `slug`：英數小寫加連字號，不能重複。影片用它對應歌曲。
- `role`：`title` 表題曲、`lead` 專輯主打、`cw`、`album` 專輯收錄曲、`digital` 配信單曲。
- 收在單曲或專輯裡：填 `release`（發行的 slug）和 `track`。配信單曲兩個都不寫，它自己就是一次發行，不用再加到 `releases.json`。
- `date` 是第一次發行的日子，查不到寫 `null`；`year` 一定要填。
- `lineup`：`all`、`unit`、`solo`、`joint`（三團合同）。小隊和個人曲要列 `members`。
- `centers`：官方沒寫就 `[]` 加 `"centerStatus": "unverified"`，畫面會標「待查」。
- `jurii`：`center`、`member`、`none`。
- `mv`：`https://www.youtube.com/watch?v=…`，沒有寫 `null`，頁面會改放現場版。
- `sources`：至少一個網址，第一個會放在頁面上當「資料來源」。

## 一次發行（releases.json）

- `kind`：`single`、`album`、`video`（演唱會 DVD／BD）。
- 每個版本一筆 `editions`：`type`（Type A～E，沒有就省略）、`label`、`format`、`catalogNo`、`priceTaxIn`、`url`；有特典影像才寫 `bonus`。
- 單曲和專輯要剛好有一首 `title` 或 `lead`，用它的 MV 當主圖。

## 一支影片（videos.json）

- `id` 是 YouTube 影片代碼。`url` 長片寫 `https://www.youtube.com/watch?v=<id>`，Shorts 寫 `https://www.youtube.com/shorts/<id>` 並加 `"short": true`。
- `type`、`sub`：照 `songs-videos-categories.json` 的 id。
- `seconds` 是片長（秒），`date` 用日本時間。
- 有對應歌曲填 `songSlug`；單一成員的 Shorts 填 `member`；Shorts 的版本名（例如 `Light Lip`）填 `version`，沒有對應歌曲時卡片標題會用它。
- 卡片標題不用另外寫：有 `songSlug` 就顯示歌名，分類和日期寫在下面；現場演出、沒有對應歌曲、同一首歌同一分類有好幾支（前編、後編）的，才用整理過的原標題。
- 每一類最新的那支會自動放大，新影片加進來不用排版。
- 成員頁、篩選視窗和專訪總整的成員照片，用的是最新一組 12 人到齊的「歌唱衣裝 半身」Shorts（`costume-half`，要填 `songSlug` 和 `member`）。新的一組到齊就會自己換上。
- 標題或說明欄有寫到珠里依，填 `"jurii": "title"` 或 `"description"`。

## 新的分類

在 `songs-videos-categories.json` 對應大類的 `subs` 加一筆 `id` 和 `label`。順序就是畫面順序，沒有影片的分類不會顯示。
