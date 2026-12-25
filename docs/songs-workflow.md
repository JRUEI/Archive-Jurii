# 歌曲・影片新增流程

「歌曲・影片」（`/songs`）的內容全部來自 `content/` 的 JSON。新增東西只要加一筆資料，不用改程式，也不用存縮圖（直接用 YouTube 的）。陣列裡放哪個位置都可以，頁面會自己照日期排。

| 要新增 | 改哪個檔 | 出現在 |
|---|---|---|
| 一首歌 | `content/songs.json` | 歌曲 |
| 一張單曲、專輯、演唱會 DVD／BD | `content/releases.json` | 歌曲 |
| 一支影片或 Shorts | `content/videos.json` | 影片、Shorts |
| 一種新的影片分類 | `content/songs-videos-categories.json` | 篩選鈕 |
| 一首歌的介紹、她在直播聊到這首歌 | `content/song-intros.json` | 單曲頁 |
| 演唱會光碟的歌單 | `content/setlists.json` | 單曲頁 |
| 團體大事（出道、巡演、大場地） | `content/group-events.json` | 歷程 |

## 新增一首歌要補哪些檔

單曲頁（`/songs/<slug>`）和「歷程」（`/songs/history`）都是從資料自動長出來的，不用加頁面。照這個順序補：

1. `releases.json`：收在新的單曲或專輯裡才要，先加這一張。配信單曲跳過。
2. `songs.json`：一筆，必要。center 統計、長卷上的位置、前後一首都看它。
3. `videos.json`：MV 一筆，必要（沒有 MV 就放現場版）。大圖、縮圖、「MV 公開」的日期都看它。
4. `song-intros.json`：一筆，必要；查不到的欄位留空。先行配信、首次演出查到再補。
5. `articles.json`：有專訪聊到這首歌，把專訪的 `slug` 加進第 4 步的 `articles`。
6. `setlists.json`：之後出了演唱會光碟再補。

歌曲列表裡的歌名、歷程的縮圖都會自動連到單曲頁，也不用另外設定。

單曲頁哪一塊看哪個檔（沒資料的整塊不出現）：

| 單曲頁上的區塊 | 資料 |
|---|---|
| 大圖、標題、詞曲 | `songs.json` |
| 介紹與出處 | `song-intros.json` 的 `intro`、`introSources` |
| MV 與發行 | `videos.json` 的 MV 日期、`song-intros.json` 的 `events`、`songs.json` 的 `firstRelease`、`releases.json` |
| 她在直播聊到這首歌 | `song-intros.json` 的 `talks`。5 段以內一段一張卡，6 段起改用時間軸 |
| 收在哪一張 | `releases.json` |
| 演唱會光碟裡的位置 | `setlists.json` |
| 專訪裡提到 | `song-intros.json` 的 `articles` |

最省事的做法是複製同類的上一筆來改。改完跑 `npm run validate:content`：重複、對不到的歌曲、沒看過的分類、缺來源都會報 error，error 會擋部署。

## 查資料

- 發行、品番、價格、特典：官網 discography（nearly-equal-joy.jp）。
- 詞曲、center、收錄曲：Sony Music Labels 在 PR TIMES 的新聞稿，或 MV 的 YouTube 說明欄。
- 查不到或互相矛盾就留空，不要用粉絲站補。成員名字用 `content/members.json` 的漢字寫法。

## 一首歌（songs.json）

- `slug`：英數小寫加連字號，不能重複。影片用它對應歌曲，也是單曲頁的網址，上線後不要改。`videos`、`shorts`、`history` 是別的頁面，不能用。
- `role`：`title` 表題曲、`lead` 專輯主打、`cw`、`album` 專輯收錄曲、`digital` 配信單曲。
- 收在單曲或專輯裡：填 `release`（發行的 slug）和 `track`。配信單曲兩個都不寫，它自己就是一次發行，不用再加到 `releases.json`。
- `date` 是第一次發行的日子，查不到寫 `null`（長卷和單曲頁會改用 MV 公開的月份）；`year` 一定要填。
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

## 歌曲介紹（song-intros.json）

每首歌剛好一筆，順序照 `songs.json`。少一首、多一首都會報 error。查不到的欄位留空（`null` 或 `[]`），畫面上那一塊就不出現。

- `line`：一句話，用在單曲頁的網頁描述（分享連結時看到的那句）。官方沒說這首歌在唱什麼就寫 `null`。
- `intro`：一到兩段介紹。先講歌，再講 MV。用自己的話寫，不放歌詞，也不翻譯歌詞。
- `introSources`：介紹的出處。優先用 Sony Music Labels 在 PR TIMES 的新聞稿，沒有才用 MV 的 YouTube 說明欄。粉絲站和維基百科不算。
- `events`：`date`、`kind`、`text`、`url`；官方頻道有那一場的影片，再加 `video`（`videos.json` 裡的 `id`），沒有就不寫，畫面會改放文字底圖。`kind` 有 `stage`（首次演出）、`tv`（電視）、`digital`（先行配信）。MV 公開、發行、收進專輯、光碟歌單**不要寫**，其他檔已經有了。
- `articles`：有聊到這首歌的專訪，填 `articles.json` 的 `slug`。
- `talks`：她在直播聊到這首歌的段落，格式見下。

### 直播段落（talks）

```json
{"episode": "261118", "at": "15:06", "about": "song", "title": "有人說聽了會想哭", "text": "她說「你們這樣說我好開心」。"}
```

- `episode` 是集數檔名，`at` 是那一段在【無損還原】裡的時間，要一字不差。同一首歌同一段只收一筆；一段聊到兩首歌，就在兩首各寫一筆。
- `about`：`song` 歌本身（編舞、歌詞、銷量）、`mv` MV 和影片、`stage` 站在台上（演唱會、節目、舞步猜謎）、`sing` 自己拿來唱（卡拉OK）、`look` 服裝和髮型。
- `title` 和 `text` 裡的「」只放她說的話，而且要在那一段的逐字稿找得到，驗證會比對。歌名用〈〉，影片和節目名用原文。
- 只收真的在講這首歌、或整段在唱這首歌的段落。順口提到歌名、念觀眾留言的不收。

### 新歌

1. 照上面加好 `songs.json`、`videos.json`，再到 `song-intros.json` 補一筆，先把 `line`、`intro`、`introSources` 寫好。沒有新聞稿就先留空。
2. 首次演出、先行配信的日期有官方來源再補 `events`。
3. 回頭找發行前的集數：她常在公開前就聊到新歌。

### 新集數

1. 在新集數的 `.md` 找歌名和 〈〉，再到 `.ja.vtt` 找一次日文歌名。中文稿常把歌名寫成別的，只找中文會漏。
2. 有唱歌的段落，中文稿只寫［唱歌］，要看日文字幕才知道是哪首。拿一小句到歌詞網站確認歌名，歌詞本身不要存進來。
3. 對到以後，中文稿和日文字幕都讀過那一段，再寫進 `talks`。

重切舊集數或改逐字稿時，段落時間和引文一變，這裡就會報 error，要一起改。

日文自動字幕常聽錯的歌名：

| 字幕寫的 | 其實是 |
|---|---|
| ロックスターさん、ロックス、ブックスター様、ラックスター様 | ロックスター様 |
| 無亡人、無人 | 無謀人 |
| ネバぎ場、今こいネバぎ場 | ネバギバ！生きろ |
| ノーフィクション、ノクション、ノフィクション | ノンフィクション |
| 私注意法、私意放 | わたし注意報 |
| 雨神 | アマガミガール |
| 月道 | いま、月は満ちる |
| 温度 | ニアジョイ音頭 |
| ニアリーコールジョイ | ≒JOY |
| 夏じり、夏つわ | 夏はジュエリー |
| ハが痛かった | 愛が痛かった |
| シンゼレラ、シンデラ | 初恋シンデレラ |

「灰姑娘」「三個月」「獅子」多半不是歌名：她常把十二點下播比喻成灰姑娘。

## 演唱會歌單（setlists.json）

出了演唱會 DVD／BD，先加 `releases.json`，再照官網 discography 的 SET LIST 加一筆。一天有兩場就分兩筆。

- `release`：光碟的 `slug`。`date`：收錄的是哪一天，官網沒寫就 `null`。`total`：整場幾首，Overture 不算。
- `songs`：只列 ≒JOY 的歌，`order` 是在整場的第幾首。同一首唱兩次就寫兩筆；翻唱不列。

## 團體大事（group-events.json）

歷程長卷上，歌跟歌之間的節點：出道、第一次巡演、第一次站上某個大場地。`label` 是長卷上的短標，`title` 是活動名稱，`url` 一定要是官方來源。一般公演、發售活動不收。

## 單曲 MV 同步賞析與私密歌詞隔離

單曲頁支援可選的第二分頁「MV 同步賞析」（網址 hash `#analysis`）。沒有賞析資料的歌曲完全不顯示第二分頁，維持原介紹頁不變。

### 檔案分層與版權隔離

| 位置 | 內容 | 是否進版控 | 公開站（GitHub Pages） | 本機／私人版（`ENABLE_PRIVATE_LYRICS=1`） |
|---|---|---|---|---|
| `content/song-analysis/<slug>.json` | 曲式段落、和弦時間軸、BPM／調性、實測能量曲線與來源 | 進版控 | 載入 | 載入 |
| `content/private-lyrics/<slug>.json` | 逐句日文歌詞與中文翻譯時間軸 | **`.gitignore` 排除，嚴禁進版控** | **完全不讀取，零外洩** | 載入並顯示同步歌詞欄 |

### 規則與驗證

- **只綁定純 MV**：`videoId` 必須對應 `content/songs.json` 的純 MV，不混用現場版或 Shorts。
- **不是真的就不放**：能量曲線只能由完整音檔經 `song-analysis` 的 `analyze_audio.py` 實測產出（且須通過 `pointsHash` 雜湊核對）；沒有完整音檔時 `energy` 填 `null` 並在 `energyOmittedBecause` 說明，前端不畫曲線。和弦必須經 `build_chords.py` 換算並附來源與免責註記（如 ChordTube AI 分析非官方樂譜）。
- **公開檔禁詞檢核**：`npm run validate:content` 會遞迴檢查 `content/song-analysis/*.json`，只要出現任何歌詞或翻譯欄位（`lyrics`、`translation`、`lines`、`ja`、`zh` 等）就會直接報 error 擋下建置。

### 本機與建置指令

- 公開模式預覽／建置（與 GitHub Actions 相同，保證 `out/` 零歌詞）：
  - `npm run dev`
  - `npm run build`
- 本機／私人完整版（載入被 `.gitignore` 忽略的 `content/private-lyrics/<slug>.json`）：
  - `npm run dev:private`
  - `npm run build:private`（等同 `ENABLE_PRIVATE_LYRICS=1 npm run build`）

