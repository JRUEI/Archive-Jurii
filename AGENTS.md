<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

製作、修改或重切 `content/episodes/` 的集數檔之前，先讀 `docs/episode-workflow.md`（段落格式、切段規則、標籤用字）。

# 逢田珠里依 SHOWROOM 非公式紀錄站（Archive-Jurii）

## 指令
- 本機預覽：`npm run dev`（預設 port 3000，要用 3100 就跑 `npm run dev -- -p 3100`）。主工作區的 `dev_jurii.bat` 是 Windows 用的，這台 Mac 跑不了，也沒進版控。網址一定要帶 `/Archive-Jurii`，開根目錄會 404。
- 改內容：`npm run validate:content`。error 會擋部署，warning 不擋。
- 改程式：`npm run verify`（lint + typecheck + `test:subtitle` + build + `check:site`）。
- 部署前本機檢查：build 後可單獨跑 `npm run check:site`（`python3 scripts/check_site.py`），GitHub Actions 部署前也會強制執行。

## 部署與 push
- push 到 `main` 就會由 GitHub Actions 靜態匯出、發佈到 GitHub Pages（不走 Vercel）。
- 靜態匯出不支援 `headers()`、route handler、server action。
- 新增集數：驗證過就直接 commit + push，只加該集的 `.md` 和 `.ja.vtt`。
- 排程 `jurii-articles-watch` 新增的專訪整理稿：`npm run verify` 過就直接 commit + push。
- 其他改動：commit 後先回報，等我說再 push。

## 容易誤會
- `.agents/AGENTS.md` 跟這份衝突時以這份為準。
- 兩個排程任務會自動改這個 repo：`jurii-daily-episode` 每天找新集數，照 `docs/daily-episode.md`；`jurii-articles-watch` 每週找新專訪，照 `docs/articles-workflow.md`。要改流程就改這兩份，排程的 `SKILL.md` 只負責指過來。
- 日文自動字幕的人名幾乎都聽錯，譯名一律照 `docs/cast.md`，不要音譯。
- 八月那批舊集（0805–0829）有「單列超過 60 字」的 warning，是舊斷法留下的，沒叫你修就別動。
- 已存在的集數檔要整份重寫前先問我。

## 設計與測試
- 品牌色只用 `globals.css` 的 `--color-brand-*` token，不寫死色碼，也不要自己改色值。唯一例外是 `CardMode.tsx` 的圖卡匯出（`html-to-image` 讀不到 class），那份色表要跟 token 同源。
- 我用 iPhone 的 Edge（以 App 開啟）看正式站測手機版，橫拿時瀏海在左邊。手勢類功能要避開螢幕邊緣的系統返回手勢。
- 要我選方案時，做成 `docs/demos/` 底下的 HTML 給我看。不要放進 `public/`，會被公開。

## 姊妹站
- `/Users/jonathan_mac_mini/Documents/AI_Project/My_Archive`（Archive-MA）和 Archive-HRMTP 架構相近，功能常互相移植。沒說就不要動它們。

## commit 訊息
- 中文，「區域：改了什麼」，例如「字幕工具列：字幕與字幕群開關整併成一顆」。
