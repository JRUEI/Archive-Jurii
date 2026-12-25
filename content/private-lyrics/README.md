# 本機私密歌詞與翻譯（不進公開版控）

這個資料夾存放**僅供本機／私人網址使用**的逐句時間軸歌詞與翻譯檔（`<slug>.json`）。

## 版權隔離規則

- `content/private-lyrics/*.json` 已列入 `.gitignore`，**嚴禁** `git add -f` 或推送到公開 repo。
- 預設的 `npm run dev` 與 `npm run build`（含 GitHub Actions 部署到 GitHub Pages）完全不會讀取這個資料夾，靜態產物 `out/` 保證不含任何歌詞或翻譯內容。
- 只有在本機明確設定 `ENABLE_PRIVATE_LYRICS=1`（`npm run dev:private` 或 `npm run build:private`）時，建置才會載入對應曲目的私密歌詞檔。

## 檔案格式（`<slug>.json`）

```json
{
  "slug": "natsuwa-jewelry",
  "videoId": "kIm4dcF6XDY",
  "jaSource": {
    "kind": "official",
    "label": "≒JOY 官方 YouTube MV 日文字幕",
    "url": "https://www.youtube.com/watch?v=kIm4dcF6XDY",
    "note": "官方發布之字幕時間軸，僅供本機私人閱讀同步使用。"
  },
  "zhSource": {
    "kind": "official",
    "label": "≒JOY 官方 YouTube MV 繁體中文字幕",
    "url": "https://www.youtube.com/watch?v=kIm4dcF6XDY",
    "note": "若為自行翻譯則改填 kind: \"user\" 並標明非官方翻譯。"
  },
  "lines": [
    {
      "sec": "開頭副歌",
      "start": 5.8,
      "end": 9.16,
      "ja": "（官方日文句）",
      "zh": "（繁體中文對應句）"
    }
  ]
}
```
