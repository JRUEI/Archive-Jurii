import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const episodesDirectory = path.join(projectRoot, "content", "episodes");
const glossaryPath = path.join(projectRoot, "content", "glossary.json");
const articlesPath = path.join(projectRoot, "content", "articles.json");
const articlesDirectory = path.join(projectRoot, "content", "articles");
const dossiersDirectory = path.join(projectRoot, "content", "dossiers");
const membersPath = path.join(projectRoot, "content", "members.json");
const thumbsDirectory = path.join(projectRoot, "public", "episode-thumbs");
const contentDirectory = path.join(projectRoot, "content");
const songAnalysisDirectory = path.join(projectRoot, "content", "song-analysis");
const strict = process.argv.includes("--strict");
const EPISODE_ID_RE = /^\d{6}(?:-[2-9]\d*)?$/;
// 逐字稿單列口語字數上限（不含 [音效] 標記），斷句規則見 docs/episode-workflow.md
const maxSpokenChars = 60;
// 一段「」引述最多橫跨幾列、幾秒，超過多半是漏了」
const maxQuoteRows = 8;
const maxQuoteSeconds = 40;
// 首頁標題（headline，選填）放得下的長度，自備畫面的檔案大小上限
const maxHeadlineChars = 20;
const maxThumbBytes = 300 * 1024;
/** /songs 底下已經有的頁面，歌曲的 slug 不能跟它們一樣 */
const RESERVED_SONG_SLUGS = ["videos", "shorts", "history"];
const errors = [];
const warnings = [];

function report(collection, file, message) {
  collection.push(`${file}: ${message}`);
}

function timestampToSeconds(timestamp) {
  const parts = timestamp.split(":").map(Number);
  if (parts.some(Number.isNaN)) return null;

  const [hours, minutes, seconds] =
    parts.length === 3 ? parts : [0, parts[0], parts[1]];

  if (minutes >= 60 && parts.length === 3) return null;
  if (seconds >= 60) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

/** 自備的首頁畫面：檔名要對得上集數，不然放了也不會出現 */
function validateEpisodeThumbs() {
  if (!fs.existsSync(thumbsDirectory)) return;
  const ids = new Set(episodeFiles.map((fileName) => fileName.replace(/\.md$/, "")));
  for (const name of fs.readdirSync(thumbsDirectory)) {
    if (name.startsWith(".")) continue;
    const relativePath = path.join("public", "episode-thumbs", name);
    const match = /^(.+)\.(webp|avif|jpg|jpeg|png)$/.exec(name);
    if (!match) report(warnings, relativePath, "只認小寫副檔名 webp、avif、jpg、jpeg、png，這個檔不會被用到");
    else if (!ids.has(match[1])) report(warnings, relativePath, `找不到集數 ${match[1]}，檔名要跟 content/episodes 的集數檔一樣`);
    const { size } = fs.statSync(path.join(thumbsDirectory, name));
    if (size > maxThumbBytes) report(warnings, relativePath, `${Math.round(size / 1024)} KB，建議壓到 300 KB 以下`);
  }
}

function validateEpisode(fileName) {
  const relativePath = path.join("content", "episodes", fileName);
  const fullPath = path.join(episodesDirectory, fileName);
  const raw = fs.readFileSync(fullPath, "utf8");
  const parsed = matter(raw);
  const id = fileName.replace(/\.md$/, "");

  if (!parsed.data.title || typeof parsed.data.title !== "string") {
    report(errors, relativePath, "front matter 缺少 title");
  }

  const date =
    parsed.data.date instanceof Date
      ? parsed.data.date.toISOString().slice(0, 10)
      : parsed.data.date;
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    report(errors, relativePath, "front matter 的 date 必須是 YYYY-MM-DD");
  }

  // 檔名即時間碼（YYMMDD，同日多場為 YYMMDD-2），前 6 碼必須與 front matter 的 date 一致
  if (!EPISODE_ID_RE.test(id)) {
    report(errors, relativePath, "檔名必須是 YYMMDD 或同日多場 YYMMDD-2 形式的時間碼");
  } else if (typeof date === "string" && id.slice(0, 6) !== date.slice(2).replace(/-/g, "")) {
    report(errors, relativePath, `檔名時間碼與 date（${date}）不符`);
  }
  if (parsed.data.id !== undefined && String(parsed.data.id) !== id) {
    report(errors, relativePath, `front matter 的 id（${parsed.data.id}）與檔名（${id}）不符`);
  }

  if (!Number.isInteger(parsed.data.episode) || parsed.data.episode < 1) {
    report(errors, relativePath, "front matter 的 episode 必須是正整數");
  }

  // 首頁標題，選填：沒寫就從段落標題自動挑（規則見 src/lib/topics.ts 的 pickHeadline）
  const headline = parsed.data.headline;
  if (headline !== undefined) {
    if (typeof headline !== "string" || !headline.trim()) {
      report(errors, relativePath, "headline 必須是文字；不指定標題就整行拿掉");
    } else if ([...headline.trim()].length > maxHeadlineChars) {
      report(warnings, relativePath, `headline 有 ${[...headline.trim()].length} 字，超過 ${maxHeadlineChars} 字在首頁會折成三行`);
    }
  }

  // 首頁卡片的「簡述」那一面讀 abstract，是另外寫的條列，不會退回去撈【精簡總結】
  const abstract = parsed.data.abstract;
  if (!Array.isArray(abstract) || abstract.length === 0) {
    report(errors, relativePath, "front matter 缺少 abstract（卡片簡述用的條列）");
  } else if (abstract.length < 3 || abstract.length > 6) {
    report(errors, relativePath, `abstract 有 ${abstract.length} 點，應落在 3～6 點之間`);
  } else {
    abstract.forEach((point, index) => {
      if (typeof point !== "string" || point.trim() === "") {
        report(errors, relativePath, `abstract 第 ${index + 1} 點是空的`);
      } else if (point.length < 15 || point.length > 60) {
        report(errors, relativePath, `abstract 第 ${index + 1} 點長度 ${point.length} 字，應落在 15～60 之間`);
      }
    });
  }

  for (const section of ["精簡總結", "無損還原", "完整逐字稿"]) {
    if (!new RegExp(`^##\\s*【${section}】\\s*$`, "m").test(parsed.content)) {
      report(errors, relativePath, `缺少 ## 【${section}】`);
    }
  }

  const lines = parsed.content.split(/\r?\n/);
  // parsed.content 已去掉 front matter，回報行號時加回去才是檔案裡看到的那一行
  const lineOffset = raw.split(/\r?\n/).length - lines.length;
  const fileLine = (index) => index + 1 + lineOffset;

  // 每一段【無損還原】的標題底下、條列之前要有一段白話簡述，首頁卡片點開目錄那一面顯示的就是它
  const losslessHeading = lines.findIndex((line) =>
    /^##\s*【無損還原】\s*$/.test(line),
  );
  const sectionStarts = [];
  if (losslessHeading !== -1) {
    for (let index = losslessHeading + 1; index < lines.length; index += 1) {
      if (/^##\s/.test(lines[index])) break;
      if (!/^###\s/.test(lines[index])) continue;

      const heading = lines[index].replace(/^###\s*/, "").trim();

      // 段落照播出順序切，標題開頭記這一段開始的時間碼（切段規則見 docs/episode-workflow.md）
      const start = /^\[(\d{1,3}:\d{2}(?::\d{2})?)\]/.exec(heading);
      const seconds = start && timestampToSeconds(start[1]);
      if (seconds === null) {
        report(errors, relativePath, `段落「${heading}」缺少開始時間碼，標題要寫成 ### [mm:ss] [標籤] 標題`);
      } else if (sectionStarts.length && seconds <= sectionStarts.at(-1).seconds) {
        report(errors, relativePath, `段落「${heading}」的時間碼沒有比上一段晚：段落照播出順序切，不跨時間合併`);
      } else {
        sectionStarts.push({ heading, seconds });
      }

      let cursor = index + 1;
      while (cursor < lines.length && lines[cursor].trim() === "") cursor += 1;
      const brief = cursor < lines.length ? lines[cursor].trim() : "";

      if (!brief || /^[*\->#]/.test(brief)) {
        report(
          errors,
          relativePath,
          `段落「${heading}」缺少簡述（標題底下、條列之前的那一段白話）`,
        );
      } else if (brief.length < 30 || brief.length > 80) {
        report(
          errors,
          relativePath,
          `段落「${heading}」的簡述長度 ${brief.length} 字，應落在 30～80 之間`,
        );
      }
    }
  }
  const transcriptHeading = lines.findIndex((line) =>
    /^##\s*【完整逐字稿】\s*$/.test(line),
  );
  if (transcriptHeading === -1) return 0;

  // [mm:ss] 或 [mm:ss.d]：整秒用來對段落起點與判斷同一秒，小數（只准一位 = 0.1 秒）用來排先後
  const transcriptPattern =
    /^\[(\d{1,3}:\d{2}(?::\d{2})?)(?:\.(\d))?\]\s*\[([^\]]+)\]\s*(.*)$/;
  const speakerlessPattern = /^\[(\d{1,3}:\d{2}(?::\d{2})?)(?:\.(\d))?\]\s*(.+)$/;
  const seen = new Set();
  const lineSeconds = new Set();
  const suspiciousSpeakers = new Set();
  let previousSeconds = -1;
  let previousExact = -1;
  let parsedLines = 0;
  let decimalLines = 0;
  let speakerlessLines = 0;
  let emptyTextLines = 0;
  let duplicateLines = 0;
  let backwardsTimestamps = 0;
  let sameSecondLines = 0;
  let longLines = 0;
  let hasHost = false;
  // 「」跨列時網站在顯示端逐列補成對，檔案裡的括號本身要對，否則補出來的括號會一路錯下去
  let openQuote = null;
  const strayCloses = [];
  const doubleOpens = [];
  const longQuotes = [];

  for (let index = transcriptHeading + 1; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!line) continue;

    const match = line.match(transcriptPattern);
    const speakerlessMatch = line.match(speakerlessPattern);
    if (!match && !speakerlessMatch) {
      report(errors, relativePath, `第 ${fileLine(index)} 行不是可解析的逐字稿列`);
      continue;
    }

    const [, timestamp, tenth] = match || speakerlessMatch;
    const seconds = timestampToSeconds(timestamp);
    let exact = previousExact;
    if (seconds === null) {
      report(errors, relativePath, `第 ${fileLine(index)} 行的時間碼無效：${timestamp}`);
    } else {
      exact = seconds + (tenth ? Number(tenth) / 10 : 0);
      if (exact < previousExact) backwardsTimestamps += 1;
      if (seconds === previousSeconds) sameSecondLines += 1;
      if (tenth !== undefined) decimalLines += 1;
      previousSeconds = seconds;
      previousExact = exact;
      lineSeconds.add(seconds);
    }

    if (!match) {
      speakerlessLines += 1;
      continue;
    }

    parsedLines += 1;
    const [, , , speaker, text] = match;
    if (!text.trim()) {
      emptyTextLines += 1;
    }
    for (const char of text) {
      if (char === "「") {
        if (openQuote) doubleOpens.push(fileLine(index));
        openQuote = { line: fileLine(index), row: parsedLines, exact };
      } else if (char === "」") {
        if (!openQuote) {
          strayCloses.push(fileLine(index));
        } else if (
          parsedLines - openQuote.row + 1 > maxQuoteRows ||
          exact - openQuote.exact > maxQuoteSeconds
        ) {
          longQuotes.push(openQuote.line);
        }
        openQuote = null;
      }
    }
    if (text.replace(/\[[^\]]*\]|\s/g, "").length > maxSpokenChars) longLines += 1;
    if (speaker === "逢田珠里依") hasHost = true;
    if (
      speaker.includes("？") ||
      (speaker.startsWith("逢田珠里依") &&
        speaker !== "逢田珠里依" &&
        !/[＆&、/]/.test(speaker))
    ) {
      suspiciousSpeakers.add(speaker);
    }

    if (seen.has(line)) duplicateLines += 1;
    seen.add(line);
  }

  if (parsedLines === 0) {
    report(errors, relativePath, "完整逐字稿沒有任何可解析字幕");
  }
  if (!hasHost) {
    report(warnings, relativePath, "逐字稿找不到精確的主持人標籤 [逢田珠里依]");
  }
  if (speakerlessLines) {
    report(
      warnings,
      relativePath,
      `${speakerlessLines} 列沒有 speaker，目前網站不會顯示這些列`,
    );
  }
  if (emptyTextLines) {
    report(
      warnings,
      relativePath,
      `${emptyTextLines} 列只有 speaker／音效標籤，沒有額外文字`,
    );
  }
  if (duplicateLines) {
    report(warnings, relativePath, `${duplicateLines} 列逐字稿完全重複`);
  }
  if (backwardsTimestamps) {
    report(warnings, relativePath, `${backwardsTimestamps} 次時間倒退`);
  }
  if (sameSecondLines) {
    report(warnings, relativePath, `${sameSecondLines} 列和上一列同一秒，同一秒的句子要併成一列`);
  }
  if (longLines) {
    report(warnings, relativePath, `${longLines} 列超過 ${maxSpokenChars} 字，太長的要在逗號處切開`);
  }
  if (suspiciousSpeakers.size) {
    report(
      warnings,
      relativePath,
      `可疑 speaker：${[...suspiciousSpeakers].join("、")}`,
    );
  }
  if (parsedLines && decimalLines === 0) {
    report(
      warnings,
      relativePath,
      `逐字稿時間碼都是整秒，字幕疊層會比開口早出現最多近 1 秒；補上 0.1 秒：node scripts/stamp-times.mjs ${id}`,
    );
  }
  const lineList = (numbers) =>
    numbers.slice(0, 5).join("、") + (numbers.length > 5 ? "…" : "");
  if (strayCloses.length) {
    report(warnings, relativePath, `第 ${lineList(strayCloses)} 行有落單的」，前面沒有對應的「`);
  }
  if (doubleOpens.length) {
    report(warnings, relativePath, `第 ${lineList(doubleOpens)} 行又出現「，但前一個「還沒關`);
  }
  if (longQuotes.length) {
    report(
      warnings,
      relativePath,
      `第 ${lineList(longQuotes)} 行開頭的引述撐了超過 ${maxQuoteRows} 列或 ${maxQuoteSeconds} 秒才關，字幕上會一直掛著括號，確認是不是漏了」`,
    );
  }
  if (openQuote) {
    report(warnings, relativePath, `第 ${openQuote.line} 行的「到整集結束都沒有關`);
  }

  sectionStarts.forEach(({ heading, seconds }, index) => {
    if (!lineSeconds.has(seconds)) {
      report(errors, relativePath, `段落「${heading}」的時間碼對不到逐字稿任何一列`);
    }
    // 開場、結尾不受 60 秒限制；最後一段也量不到結束時間
    const next = sectionStarts[index + 1];
    if (next && next.seconds - seconds < 60 && !/\[(開場|結尾)\]/.test(heading)) {
      report(
        warnings,
        relativePath,
        `段落「${heading}」只有 ${next.seconds - seconds} 秒，不到 60 秒的話題不自成一段`,
      );
    }
  });

  return parsedLines;
}

function validateGlossary() {
  let glossary;
  try {
    glossary = JSON.parse(fs.readFileSync(glossaryPath, "utf8"));
  } catch (error) {
    report(errors, "content/glossary.json", `JSON 無法解析：${error.message}`);
    return;
  }

  if (!glossary.global || typeof glossary.global !== "object") {
    report(errors, "content/glossary.json", "缺少 global 規則物件");
    return;
  }
  if (!glossary.episodes || typeof glossary.episodes !== "object") {
    report(errors, "content/glossary.json", "缺少 episodes 規則物件");
    return;
  }

  let noOpRules = 0;
  const groups = [
    ["global", glossary.global],
    ...Object.entries(glossary.episodes).map(([episode, rules]) => [
      `episodes.${episode}`,
      rules,
    ]),
  ];

  for (const [groupName, rules] of groups) {
    if (!rules || typeof rules !== "object" || Array.isArray(rules)) {
      report(errors, "content/glossary.json", `${groupName} 必須是物件`);
      continue;
    }
    for (const [source, replacement] of Object.entries(rules)) {
      if (!source) {
        report(errors, "content/glossary.json", `${groupName} 含空白來源詞`);
      }
      if (typeof replacement !== "string" || !replacement) {
        report(
          errors,
          "content/glossary.json",
          `${groupName}.${source} 的替換值必須是非空字串`,
        );
      }
      if (source === replacement) noOpRules += 1;
    }
  }

  if (noOpRules) {
    report(
      warnings,
      "content/glossary.json",
      `${noOpRules} 條規則不會改變文字，dry-run 會略過`,
    );
  }
}

function validateArticles() {
  if (!fs.existsSync(articlesPath)) return 0;
  let articles;
  try {
    articles = JSON.parse(fs.readFileSync(articlesPath, "utf8"));
  } catch (error) {
    report(errors, "content/articles.json", `JSON 無法解析：${error.message}`);
    return 0;
  }
  if (!Array.isArray(articles)) {
    report(errors, "content/articles.json", "根層必須是陣列");
    return 0;
  }

  const seenUrls = new Set();
  const seenSlugs = new Set();
  const workCounts = new Map();
  articles.forEach((article, index) => {
    const label = `content/articles.json[${index}]`;
    if (!article || typeof article !== "object" || Array.isArray(article)) {
      report(errors, label, "每筆報導必須是物件");
      return;
    }
    if (typeof article.date !== "string" || !/^\d{4}-\d{2}(?:-\d{2})?$/.test(article.date)) {
      report(errors, label, "date 必須是 YYYY-MM-DD 或 YYYY-MM");
    }
    for (const field of ["media", "type", "title", "url", "summary"]) {
      if (typeof article[field] !== "string" || !article[field].trim()) {
        report(errors, label, `缺少非空字串欄位 ${field}`);
      }
    }
    if (article.juriiFeatured !== undefined && typeof article.juriiFeatured !== "boolean") {
      report(errors, label, "juriiFeatured 必須是布林值");
    }
    if (article.workSlug !== undefined) {
      if (typeof article.workSlug !== "string" || !/^[a-z0-9-]+$/.test(article.workSlug)) {
        report(errors, label, `workSlug 格式不符（須為英數小寫加連字號）：${article.workSlug}`);
      } else {
        workCounts.set(article.workSlug, (workCounts.get(article.workSlug) || 0) + 1);
      }
    }
    for (const arrField of ["members", "tags", "tldr"]) {
      if (article[arrField] !== undefined) {
        if (
          !Array.isArray(article[arrField]) ||
          article[arrField].some((item) => typeof item !== "string" || !item.trim())
        ) {
          report(errors, label, `${arrField} 必須是非空字串陣列`);
        }
      }
    }
    if (typeof article.url === "string" && article.url.trim()) {
      if (seenUrls.has(article.url)) {
        report(errors, label, `url 重複：${article.url}`);
      }
      seenUrls.add(article.url);
    }
    if (article.slug !== undefined) {
      if (typeof article.slug !== "string" || !/^[a-z0-9-]+$/.test(article.slug)) {
        report(errors, label, `slug 格式不符（須為英數小寫加連字號）：${article.slug}`);
      } else {
        if (seenSlugs.has(article.slug)) {
          report(errors, label, `slug 重複：${article.slug}`);
        }
        seenSlugs.add(article.slug);
        const mdPath = path.join(articlesDirectory, `${article.slug}.md`);
        if (!fs.existsSync(mdPath)) {
          report(errors, label, `找不到對應整理稿 content/articles/${article.slug}.md`);
        } else {
          const body = fs.readFileSync(mdPath, "utf8");
          if (!body.trim()) {
            report(errors, `content/articles/${article.slug}.md`, "整理稿內容為空");
          }
          if (/^\s*\|?\s*:?-{3,}:?\s*\|/m.test(body)) {
            report(warnings, `content/articles/${article.slug}.md`, "偵測到 Markdown 表格，網站不支援表格排版");
          }
        }
      }
    }
  });

  if (fs.existsSync(articlesDirectory)) {
    const mdFiles = fs.readdirSync(articlesDirectory).filter((f) => f.endsWith(".md"));
    for (const file of mdFiles) {
      const slug = file.replace(/\.md$/, "");
      if (!seenSlugs.has(slug)) {
        report(warnings, `content/articles/${file}`, "未登錄於 content/articles.json 的孤立整理稿");
      }
    }
  }

  // 驗證跨篇專題總整（content/dossiers/*.json）
  const dossierSlugs = new Set();
  if (fs.existsSync(dossiersDirectory)) {
    const dossierFiles = fs.readdirSync(dossiersDirectory).filter((f) => f.endsWith(".json"));
    for (const file of dossierFiles) {
      const relativePath = `content/dossiers/${file}`;
      const expectedSlug = file.replace(/\.json$/, "");
      let dossier;
      try {
        dossier = JSON.parse(fs.readFileSync(path.join(dossiersDirectory, file), "utf8"));
      } catch (error) {
        report(errors, relativePath, `JSON 無法解析：${error.message}`);
        continue;
      }
      if (!dossier || typeof dossier !== "object" || Array.isArray(dossier)) {
        report(errors, relativePath, "根層必須是物件");
        continue;
      }
      if (dossier.slug !== expectedSlug) {
        report(errors, relativePath, `slug（${dossier.slug}）與檔名（${expectedSlug}）不符`);
      }
      dossierSlugs.add(expectedSlug);
      for (const field of ["work", "title", "period", "subtitle"]) {
        if (typeof dossier[field] !== "string" || !dossier[field].trim()) {
          report(errors, relativePath, `缺少非空字串欄位 ${field}`);
        }
      }
      if (!Array.isArray(dossier.topics) || dossier.topics.length === 0) {
        report(errors, relativePath, "必須包含至少一個 topics 主題");
      } else {
        dossier.topics.forEach((topic, tIdx) => {
          const tLabel = `${relativePath} topics[${tIdx}]`;
          if (!topic || typeof topic.id !== "string" || typeof topic.label !== "string" || !Array.isArray(topic.cards)) {
            report(errors, tLabel, "主題缺少 id、label 或 cards");
            return;
          }
          topic.cards.forEach((card, cIdx) => {
            const cLabel = `${tLabel}.cards[${cIdx}]`;
            if (!card || typeof card.title !== "string" || typeof card.body !== "string") {
              report(errors, cLabel, "卡片缺少 title 或 body");
              return;
            }
            if (!Array.isArray(card.sources) || card.sources.length === 0) {
              report(errors, cLabel, "卡片缺少 sources 出處 slug 陣列");
            } else {
              for (const srcSlug of card.sources) {
                if (!seenSlugs.has(srcSlug)) {
                  report(errors, cLabel, `出處 slug「${srcSlug}」不在 content/articles.json 中`);
                }
              }
            }
          });
        });
      }
      if (dossier.matrices !== undefined) {
        if (!Array.isArray(dossier.matrices)) {
          report(errors, relativePath, "matrices 必須是陣列");
        } else {
          dossier.matrices.forEach((matrix, mIdx) => {
            const mLabel = `${relativePath} matrices[${mIdx}]`;
            if (!matrix || typeof matrix.id !== "string" || typeof matrix.label !== "string" || !Array.isArray(matrix.rows)) {
              report(errors, mLabel, "對照表缺少 id、label 或 rows");
              return;
            }
            matrix.rows.forEach((row, rIdx) => {
              if (!row || typeof row.name !== "string" || typeof row.text !== "string") {
                report(errors, `${mLabel}.rows[${rIdx}]`, "列缺少 name 或 text");
              }
            });
          });
        }
      }
    }
  }

  for (const [workSlug, count] of workCounts.entries()) {
    if (count >= 2 && !dossierSlugs.has(workSlug)) {
      report(
        warnings,
        "content/dossiers",
        `作品「${workSlug}」已有 ${count} 篇報導但尚未建立 content/dossiers/${workSlug}.json 跨篇總整`,
      );
    }
  }

  return articles.length;
}

function validateMembers() {
  if (!fs.existsSync(membersPath)) return 0;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(membersPath, "utf8"));
  } catch (error) {
    report(errors, "content/members.json", `JSON 無法解析：${error.message}`);
    return 0;
  }
  if (!data || typeof data !== "object" || !data.group || !Array.isArray(data.members) || data.members.length === 0) {
    report(errors, "content/members.json", "必須包含 group 與非空 members 陣列");
    return 0;
  }
  let hostCount = 0;
  data.members.forEach((member, index) => {
    const label = `content/members.json[${index}]`;
    for (const field of ["name", "kana", "zh"]) {
      if (typeof member?.[field] !== "string" || !member[field].trim()) {
        report(errors, label, `缺少非空字串欄位 ${field}`);
      }
    }
    if (typeof member?.birthday !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(member.birthday)) {
      report(errors, label, "birthday 必須是 YYYY-MM-DD");
    }
    if (member?.isHost === true) hostCount += 1;
  });
  if (hostCount !== 1) {
    report(errors, "content/members.json", `isHost 必須恰好有 1 位，目前為 ${hostCount} 位`);
  }
  return data.members.length;
}

function readJson(name) {
  const file = `content/${name}.json`;
  try {
    return JSON.parse(fs.readFileSync(path.join(contentDirectory, `${name}.json`), "utf8"));
  } catch (error) {
    report(errors, file, `無法讀取：${error.message}`);
    return null;
  }
}

const isText = (value) => typeof value === "string" && value.trim() !== "";
const isWebUrl = (value) => typeof value === "string" && /^https:\/\/\S+$/.test(value);
const isDate = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
  new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

/** 沒看過的欄位多半是打錯字，寫錯的資料會默默不顯示，所以直接擋 */
function checkFields(label, item, allowed) {
  for (const key of Object.keys(item)) {
    if (!allowed.includes(key)) report(errors, label, `未知欄位 ${key}`);
  }
}

function checkUnique(seen, value, label, name) {
  if (seen.has(value)) report(errors, label, `${name}重複：${value}（${seen.get(value)}）`);
  else seen.set(value, label);
}

/** 「歌曲・影片」的四份資料：分類、發行、歌曲、影片，彼此要對得上。新增流程見 docs/songs-workflow.md */
function validateSongsAndVideos() {
  const categories = readJson("songs-videos-categories");
  const releases = readJson("releases");
  const songs = readJson("songs");
  const videos = readJson("videos");
  const members = readJson("members")?.members;
  if (!categories || !Array.isArray(members)) return { songs: 0, releases: 0, videos: 0 };
  for (const [name, list] of Object.entries({ songs, releases, videos })) {
    if (list && !Array.isArray(list)) report(errors, `content/${name}.json`, "根層必須是陣列");
  }
  const listOf = (value) => (Array.isArray(value) ? value : []);
  const objects = (list, name) =>
    listOf(list).flatMap((item, index) => {
      if (item && typeof item === "object" && !Array.isArray(item)) return [[item, `content/${name}.json[${index}]`]];
      report(errors, `content/${name}.json[${index}]`, "每筆必須是物件");
      return [];
    });

  const memberNames = new Set(members.map((member) => member.name));
  const hostName = members.find((member) => member.isHost)?.name;
  const checkMembers = (label, field, value) => {
    if (!Array.isArray(value)) {
      report(errors, label, `${field} 必須是陣列`);
      return;
    }
    if (new Set(value).size !== value.length) report(errors, label, `${field} 有重複的名字`);
    for (const name of value) {
      if (!memberNames.has(name)) report(errors, label, `${field} 的「${name}」不在 content/members.json`);
    }
  };

  // 分類定義
  const categoriesFile = "content/songs-videos-categories.json";
  const songValues = {};
  const facetFields = ["role", "lineup", "jurii", "year", "centers"];
  for (const facet of listOf(categories.songs)) {
    if (!facetFields.includes(facet?.field) || !isText(facet.label)) {
      report(errors, categoriesFile, `歌曲分類的 field 或 label 不對：${JSON.stringify(facet?.field)}`);
      continue;
    }
    if (Array.isArray(facet.options)) {
      songValues[facet.field] = new Set(facet.options.flatMap((option) => option.match ?? [option.id]));
      const seenOptions = new Map();
      for (const option of facet.options) {
        checkUnique(seenOptions, option.id, `${categoriesFile} ${facet.field}`, "選項 ");
        if (!isText(option.label)) report(errors, `${categoriesFile} ${facet.field}`, `選項 ${option.id} 缺少 label`);
      }
    }
  }
  for (const field of facetFields) {
    if (!listOf(categories.songs).some((facet) => facet?.field === field)) report(errors, categoriesFile, `缺少歌曲分類 ${field}`);
  }
  const subUse = new Map();
  const seenTypes = new Map();
  const typeIds = new Set();
  for (const type of listOf(categories.videos)) {
    const label = `${categoriesFile} ${type?.id}`;
    if (!isText(type?.id) || !isText(type.label) || !listOf(type.subs).length) {
      report(errors, label, "影片大類要有 id、label 和至少一個 subs");
      continue;
    }
    checkUnique(seenTypes, type.id, label, "大類 ");
    typeIds.add(type.id);
    for (const sub of type.subs) {
      if (!isText(sub?.id) || !isText(sub.label)) report(errors, label, "小類要有 id 和 label");
      else if (subUse.has(`${type.id}/${sub.id}`)) report(errors, label, `小類重複：${sub.id}`);
      else subUse.set(`${type.id}/${sub.id}`, 0);
    }
  }

  // 發行
  const seenReleases = new Map();
  const seenEditions = new Map();
  const discSlugs = new Set();
  for (const [release, label] of objects(releases, "releases")) {
    checkFields(label, release, ["slug", "kind", "label", "title", "date", "editions", "url", "note"]);
    if (!isText(release.slug) || !/^[a-z0-9-]+$/.test(release.slug)) report(errors, label, `slug 須為英數小寫加連字號：${release.slug}`);
    else checkUnique(seenReleases, release.slug, label, "slug ");
    if (!["single", "album", "video"].includes(release.kind)) report(errors, label, `未知的 kind：${release.kind}`);
    if (release.kind === "single" || release.kind === "album") discSlugs.add(release.slug);
    for (const field of ["label", "title"]) if (!isText(release[field])) report(errors, label, `缺少 ${field}`);
    if (!isDate(release.date)) report(errors, label, `date 必須是存在的 YYYY-MM-DD：${release.date}`);
    if (!isWebUrl(release.url)) report(errors, label, "缺來源：url 必須是 https 網址");
    if (!listOf(release.editions).length) report(errors, label, "editions 至少要有一個版本");
    listOf(release.editions).forEach((edition, index) => {
      const editionLabel = `${label}.editions[${index}]`;
      checkFields(editionLabel, edition, ["type", "label", "format", "catalogNo", "priceTaxIn", "bonus", "date", "url"]);
      for (const field of ["label", "format", "catalogNo"]) if (!isText(edition[field])) report(errors, editionLabel, `缺少 ${field}`);
      if (isText(edition.catalogNo)) checkUnique(seenEditions, edition.catalogNo, editionLabel, "品番");
      if (!Number.isInteger(edition.priceTaxIn) || edition.priceTaxIn <= 0) report(errors, editionLabel, "priceTaxIn 必須是正整數");
      if (edition.bonus !== undefined && (!Array.isArray(edition.bonus) || !edition.bonus.length || !edition.bonus.every(isText))) report(errors, editionLabel, "bonus 必須是非空字串陣列，沒有特典就不要寫");
      if (!isWebUrl(edition.url)) report(errors, editionLabel, "缺來源：url 必須是 https 網址");
    });
  }

  // 影片
  const seenVideos = new Map();
  const videoById = new Map();
  const videoSongs = [];
  for (const [video, label] of objects(videos, "videos")) {
    checkFields(label, video, ["id", "type", "sub", "title", "date", "seconds", "short", "version", "songSlug", "member", "jurii", "note", "url"]);
    if (!/^[\w-]{11}$/.test(video.id ?? "")) report(errors, label, `id 不是 YouTube 影片代碼：${video.id}`);
    else {
      checkUnique(seenVideos, video.id, label, "影片 id ");
      videoById.set(video.id, video);
    }
    const key = `${video.type}/${video.sub}`;
    if (!typeIds.has(video.type)) report(errors, label, `未知分類 type：${video.type}`);
    else if (!subUse.has(key)) report(errors, label, `未知分類 sub：${key}`);
    else subUse.set(key, subUse.get(key) + 1);
    if (!isText(video.title)) report(errors, label, "缺少 title");
    if (!isDate(video.date)) report(errors, label, `date 必須是存在的 YYYY-MM-DD：${video.date}`);
    if (!Number.isInteger(video.seconds) || video.seconds <= 0) report(errors, label, "seconds 必須是正整數");
    if (video.short !== undefined && video.short !== true) report(errors, label, "short 只能是 true，長片就不要寫");
    if (video.member !== undefined && !memberNames.has(video.member)) report(errors, label, `member「${video.member}」不在 content/members.json`);
    if (video.jurii !== undefined && !["title", "description"].includes(video.jurii)) report(errors, label, `jurii 只能是 title 或 description：${video.jurii}`);
    if (video.songSlug !== undefined) videoSongs.push([video.songSlug, label]);
    const expectedUrl = video.short ? `https://www.youtube.com/shorts/${video.id}` : `https://www.youtube.com/watch?v=${video.id}`;
    if (video.url !== expectedUrl) report(errors, label, `缺來源或跟 id 對不上：url 應為 ${expectedUrl}`);
  }
  for (const [key, count] of subUse) {
    if (!count) report(warnings, categoriesFile, `小類 ${key} 沒有任何影片，頁面不會顯示`);
  }

  // 歌曲
  const seenSongs = new Map();
  const seenTitles = new Map();
  const seenTracks = new Map();
  const releaseRoles = new Map();
  for (const [song, label] of objects(songs, "songs")) {
    checkFields(label, song, ["slug", "title", "role", "date", "year", "release", "track", "firstRelease", "lineup", "members", "centers", "centerStatus", "jurii", "credits", "mv", "mvAbsence", "sources", "note"]);
    if (!isText(song.slug) || !/^[a-z0-9-]+$/.test(song.slug)) report(errors, label, `slug 須為英數小寫加連字號：${song.slug}`);
    else if (RESERVED_SONG_SLUGS.includes(song.slug)) report(errors, label, `slug「${song.slug}」跟 /songs/${song.slug} 這一頁撞名，換一個`);
    else checkUnique(seenSongs, song.slug, label, "slug ");
    if (!isText(song.title)) report(errors, label, "缺少 title");
    else checkUnique(seenTitles, song.title, label, "歌名");
    for (const field of ["role", "lineup", "jurii"]) {
      if (songValues[field] && !songValues[field].has(song[field])) report(errors, label, `未知分類 ${field}：${song[field]}`);
    }
    if (song.date !== null && !isDate(song.date)) report(errors, label, `date 必須是存在的 YYYY-MM-DD，查不到寫 null：${song.date}`);
    if (!Number.isInteger(song.year) || (isDate(song.date) && song.year !== Number(song.date.slice(0, 4)))) report(errors, label, `year（${song.year}）跟 date（${song.date}）對不上`);

    if (song.release !== undefined) {
      if (!discSlugs.has(song.release)) report(errors, label, `release「${song.release}」不是 content/releases.json 裡的單曲或專輯`);
      if (!Number.isInteger(song.track) || song.track <= 0) report(errors, label, "有 release 就要有 track（曲序）");
      else checkUnique(seenTracks, `${song.release} 第 ${song.track} 首`, label, "曲序");
      if (song.role === "digital") report(errors, label, "收進單曲或專輯的歌，role 不能是 digital");
      releaseRoles.set(song.release, [...(releaseRoles.get(song.release) ?? []), song.role]);
    } else if (song.role !== "digital") {
      report(errors, label, `role 是 ${song.role} 卻沒有 release，這首歌會被當成配信單曲`);
    }

    checkMembers(label, "centers", song.centers);
    if (listOf(song.centers).length === 0 && song.centerStatus !== "unverified") report(errors, label, "沒有 center 時要寫 centerStatus: \"unverified\"（畫面標待查）");
    if (listOf(song.centers).length > 0 && song.centerStatus !== undefined) report(errors, label, "已經有 center，centerStatus 要拿掉");
    if (song.members !== undefined) checkMembers(label, "members", song.members);
    if ((song.lineup === "unit" || song.lineup === "solo") && !listOf(song.members).length) report(errors, label, "小隊與個人曲要列 members");
    if (Array.isArray(song.members)) {
      for (const name of listOf(song.centers)) if (!song.members.includes(name)) report(errors, label, `center「${name}」不在 members 裡`);
      if (song.members.includes(hostName) !== (song.jurii !== "none")) report(errors, label, `jurii（${song.jurii}）跟 members 對不上`);
    }
    if (listOf(song.centers).includes(hostName) !== (song.jurii === "center")) report(errors, label, `jurii（${song.jurii}）跟 centers 對不上`);

    if (!song.credits || typeof song.credits !== "object") report(errors, label, "缺少 credits，查不到寫空物件");
    if (song.firstRelease !== undefined && (!isText(song.firstRelease?.title) || !isWebUrl(song.firstRelease?.url))) report(errors, label, "firstRelease 要有 title 和 https 網址");
    if (!listOf(song.sources).length || !song.sources.every(isWebUrl)) report(errors, label, "缺來源：sources 至少一個 https 網址");
    if (song.mv !== null) {
      const id = typeof song.mv === "string" ? song.mv.match(/^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/)?.[1] : undefined;
      if (!id) report(errors, label, `mv 必須是 https://www.youtube.com/watch?v=…，沒有 MV 寫 null：${song.mv}`);
      else if (videoById.has(id) && videoById.get(id).songSlug !== song.slug) report(errors, label, `mv 指到的影片 ${id}，在 videos.json 記的是另一首歌（${videoById.get(id).songSlug}）`);
      else if (Array.isArray(videos) && !videoById.has(id) && song.lineup !== "joint") report(warnings, label, `mv ${id} 還沒收進 content/videos.json`);
    }
  }
  if (Array.isArray(songs)) {
    for (const [slug, label] of videoSongs) {
      if (!seenSongs.has(slug)) report(errors, label, `對不到歌曲：songSlug「${slug}」不在 content/songs.json`);
    }
    for (const slug of discSlugs) {
      const roles = releaseRoles.get(slug) ?? [];
      if (!roles.length) report(warnings, "content/releases.json", `「${slug}」還沒有任何歌曲，頁面不會顯示`);
      else if (roles.filter((role) => role === "title" || role === "lead").length !== 1) report(errors, "content/releases.json", `「${slug}」要剛好有一首 title 或 lead 當主圖`);
    }
  }
  return { songs: listOf(songs).length, releases: listOf(releases).length, videos: listOf(videos).length };
}

// 「」裡的話要能在逐字稿找到：只比字，標點、空白、書名號都不算
const quoteText = (value) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}≒≠=]/gu, "");
const quotesIn = (value) => [...value.matchAll(/「([^「」]+)」/g)].map((match) => match[1]);

// 一集的段落（時間 → 那一段的逐字稿文字），歌曲介紹的直播段落用它核對
function readEpisodeSections(id) {
  const file = path.join(episodesDirectory, `${id}.md`);
  if (!EPISODE_ID_RE.test(id) || !fs.existsSync(file)) return null;
  const [summary, transcript = ""] = fs.readFileSync(file, "utf8").split("## 【完整逐字稿】");
  const starts = [...summary.matchAll(/^### \[([\d:]+)\]/gm)].map((match) => match[1]);
  const rows = [...transcript.matchAll(/^\[([\d:.]+)\] (?:\[[^\]]+\] )?(.+)$/gm)].map((match) => [Math.floor(timestampToSeconds(match[1])), match[2]]);
  return new Map(
    starts.map((at, index) => {
      const from = timestampToSeconds(at);
      const to = index + 1 < starts.length ? timestampToSeconds(starts[index + 1]) : Infinity;
      return [at, quoteText(rows.filter(([time]) => time >= from && time < to).map((row) => row[1]).join(""))];
    }),
  );
}

// 歌曲介紹、演唱會歌單、團體大事：格式見 docs/songs-workflow.md
function validateSongIntros() {
  const listOf = (value) => (Array.isArray(value) ? value : []);
  const load = (name) => {
    const list = readJson(name);
    if (list && !Array.isArray(list)) report(errors, `content/${name}.json`, "根層必須是陣列");
    return listOf(list).flatMap((item, index) => {
      const label = `content/${name}.json[${item?.slug ?? item?.title ?? index}]`;
      if (item && typeof item === "object" && !Array.isArray(item)) return [[item, label]];
      report(errors, label, "每筆必須是物件");
      return [];
    });
  };
  const songs = new Set(listOf(readJson("songs")).map((song) => song?.slug));
  const videoReleases = new Set(listOf(readJson("releases")).filter((release) => release?.kind === "video").map((release) => release.slug));
  const articles = new Set(listOf(readJson("articles")).map((article) => article?.slug));
  const videoSong = new Map(listOf(readJson("videos")).map((video) => [video?.id, video?.songSlug]));
  const checkText = (label, item, fields) => {
    for (const field of fields) if (!isText(item[field])) report(errors, label, `缺少 ${field}`);
  };
  const sections = new Map();
  const seenIntros = new Map();
  let events = 0;
  let talks = 0;

  for (const [intro, label] of load("song-intros")) {
    checkFields(label, intro, ["slug", "line", "intro", "introSources", "events", "articles", "talks"]);
    if (!songs.has(intro.slug)) report(errors, label, `slug「${intro.slug}」不在 content/songs.json`);
    checkUnique(seenIntros, intro.slug, label, "slug ");
    if (intro.line !== null && !isText(intro.line)) report(errors, label, "line 是一句話，查不到寫 null");
    for (const field of ["intro", "introSources", "events", "articles", "talks"]) {
      if (!Array.isArray(intro[field])) report(errors, label, `${field} 必須是陣列，沒有就寫 []`);
    }
    if (!listOf(intro.intro).every(isText)) report(errors, label, "intro 每段都要有文字");
    if (!listOf(intro.introSources).every(isWebUrl)) report(errors, label, "introSources 必須是 https 網址");
    if ((intro.line !== null || listOf(intro.intro).length) && !listOf(intro.introSources).length) report(errors, label, "有介紹就要有 introSources");

    const seenEvents = new Map();
    for (const [index, event] of listOf(intro.events).entries()) {
      const at = `${label}.events[${index}]`;
      checkFields(at, event, ["date", "kind", "text", "url", "video"]);
      checkText(at, event, ["text"]);
      if (!isDate(event.date)) report(errors, at, `date 必須是存在的 YYYY-MM-DD：${event.date}`);
      if (!["stage", "digital", "tv"].includes(event.kind)) report(errors, at, `未知的 kind：${event.kind}`);
      if (!isWebUrl(event.url)) report(errors, at, "缺來源：url 必須是 https 網址");
      if (event.video !== undefined && videoSong.get(event.video) !== intro.slug) report(errors, at, `video「${event.video}」不在 content/videos.json，或記的是另一首歌`);
      checkUnique(seenEvents, `${event.date} ${event.kind}`, at, "事件");
      events += 1;
    }
    if (new Set(listOf(intro.articles)).size !== listOf(intro.articles).length) report(errors, label, "articles 有重複");
    for (const slug of listOf(intro.articles)) if (!articles.has(slug)) report(errors, label, `專訪「${slug}」不在 content/articles.json`);

    const seenTalks = new Map();
    for (const [index, talk] of listOf(intro.talks).entries()) {
      const at = `${label}.talks[${index}]`;
      checkFields(at, talk, ["episode", "at", "about", "title", "text"]);
      checkText(at, talk, ["title", "text"]);
      if (!["song", "mv", "stage", "sing", "look"].includes(talk.about)) report(errors, at, `未知的 about：${talk.about}`);
      checkUnique(seenTalks, `${talk.episode} ${talk.at}`, at, "段落");
      talks += 1;
      if (!sections.has(talk.episode)) sections.set(talk.episode, readEpisodeSections(String(talk.episode)));
      const spoken = sections.get(talk.episode)?.get(talk.at);
      if (spoken === undefined) {
        report(errors, at, `找不到 ${talk.episode} 的 [${talk.at}]，at 要跟集數檔的段落時間一字不差`);
        continue;
      }
      for (const quote of quotesIn(`${talk.title ?? ""}${talk.text ?? ""}`)) {
        if (!spoken.includes(quoteText(quote))) report(errors, at, `「${quote}」不在 ${talk.episode} [${talk.at}] 的逐字稿裡`);
      }
    }
  }
  for (const slug of songs) if (!seenIntros.has(slug)) report(errors, "content/song-intros.json", `少了「${slug}」，每首歌都要有一筆`);

  for (const [setlist, label] of load("setlists")) {
    checkFields(label, setlist, ["release", "date", "title", "total", "songs"]);
    checkText(label, setlist, ["title"]);
    if (!videoReleases.has(setlist.release)) report(errors, label, `release「${setlist.release}」不是 content/releases.json 裡的演唱會 DVD／BD`);
    if (setlist.date !== null && !isDate(setlist.date)) report(errors, label, `date 必須是存在的 YYYY-MM-DD，不確定是哪一天寫 null：${setlist.date}`);
    if (!Number.isInteger(setlist.total) || setlist.total <= 0) report(errors, label, "total 必須是正整數（整場幾首）");
    if (!listOf(setlist.songs).length) report(errors, label, "songs 至少要有一首");
    const seenOrders = new Map();
    for (const [index, song] of listOf(setlist.songs).entries()) {
      const at = `${label}.songs[${index}]`;
      checkFields(at, song, ["slug", "order"]);
      if (!songs.has(song.slug)) report(errors, at, `slug「${song.slug}」不在 content/songs.json`);
      if (!Number.isInteger(song.order) || song.order < 1 || song.order > setlist.total) report(errors, at, `order 要在 1～${setlist.total} 之間`);
      checkUnique(seenOrders, song.order, at, "曲序");
    }
  }

  for (const [event, label] of load("group-events")) {
    checkFields(label, event, ["date", "label", "title", "text", "place", "url"]);
    checkText(label, event, ["label", "title", "text"]);
    if (!isDate(event.date)) report(errors, label, `date 必須是存在的 YYYY-MM-DD：${event.date}`);
    if (event.place !== null && !isText(event.place)) report(errors, label, "place 沒有就寫 null");
    if (!isWebUrl(event.url)) report(errors, label, "缺來源：url 必須是 https 網址");
  }
  return { intros: seenIntros.size, events, talks };
}

/** 公開單曲賞析檔（content/song-analysis/*.json）：禁止任何歌詞或翻譯欄位，並驗證時間軸、來源與能量雜湊 */
const FORBIDDEN_LYRIC_KEYS = new Set([
  "lyrics",
  "lyric",
  "privateLyrics",
  "translation",
  "translations",
  "subtitles",
  "lines",
  "ja",
  "jp",
  "zh",
  "zhHant",
  "jaSource",
  "zhSource",
]);
const ANALYSIS_BASIS = new Set(["measured", "source", "estimated"]);
const ANALYSIS_SOURCE_KINDS = new Set(["official", "chart", "ai-analysis", "audio-analysis", "user"]);

function computeEnergyPointsHash(points) {
  const text = points.map((p) => `${Math.floor(p[0] * 100 + 0.5)},${Math.floor(p[1] * 10 + 0.5)}`).join(";");
  let x = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    x = Math.imul(x ^ text.charCodeAt(i), 0x01000193) >>> 0;
  }
  return x.toString(16).padStart(8, "0");
}

function findForbiddenKeys(value, prefix = "", hits = []) {
  if (!value || typeof value !== "object") return hits;
  if (Array.isArray(value)) {
    value.forEach((item, index) => findForbiddenKeys(item, `${prefix}[${index}]`, hits));
    return hits;
  }
  for (const [key, nested] of Object.entries(value)) {
    const at = prefix ? `${prefix}.${key}` : key;
    if (FORBIDDEN_LYRIC_KEYS.has(key)) hits.push(at);
    findForbiddenKeys(nested, at, hits);
  }
  return hits;
}

function checkAnalysisSource(label, src) {
  if (!src || typeof src !== "object" || Array.isArray(src)) {
    report(errors, label, "缺少 source 來源物件");
    return;
  }
  if (!ANALYSIS_SOURCE_KINDS.has(src.kind)) {
    report(errors, label, `source.kind 不合法：${src.kind}`);
  }
  if (!isText(src.label)) {
    report(errors, label, "source.label 不能是空的");
  }
  if (["official", "chart", "ai-analysis"].includes(src.kind) && !isWebUrl(src.url)) {
    report(errors, label, `source.kind 為 ${src.kind} 時必須附 https 網址（source.url）`);
  }
}

function validateSongAnalysis() {
  if (!fs.existsSync(songAnalysisDirectory)) return 0;
  const files = fs.readdirSync(songAnalysisDirectory).filter((f) => f.endsWith(".json")).sort();
  if (!files.length) return 0;

  const songsList = Array.isArray(readJson("songs")) ? readJson("songs") : [];
  const songBySlug = new Map(songsList.map((s) => [s?.slug, s]));
  const videosList = Array.isArray(readJson("videos")) ? readJson("videos") : [];
  const videoById = new Map(videosList.map((v) => [v?.id, v]));

  for (const file of files) {
    const relativePath = `content/song-analysis/${file}`;
    const expectedSlug = file.replace(/\.json$/, "");
    let doc;
    try {
      doc = JSON.parse(fs.readFileSync(path.join(songAnalysisDirectory, file), "utf8"));
    } catch (error) {
      report(errors, relativePath, `JSON 無法解析：${error.message}`);
      continue;
    }
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
      report(errors, relativePath, "根層必須是物件");
      continue;
    }

    // 1. 嚴格禁止任何歌詞／翻譯欄位出現在公開賞析檔
    const forbidden = findForbiddenKeys(doc);
    if (forbidden.length) {
      report(errors, relativePath, `公開賞析檔禁止包含歌詞或翻譯欄位：${forbidden.join("、")}`);
    }

    checkFields(relativePath, doc, ["slug", "videoId", "durationSec", "offsetSec", "analysis", "sections", "chords"]);
    if (doc.slug !== expectedSlug) {
      report(errors, relativePath, `slug（${doc.slug}）與檔名（${expectedSlug}）不符`);
    }
    const song = songBySlug.get(doc.slug);
    if (!song) {
      report(errors, relativePath, `slug「${doc.slug}」不在 content/songs.json`);
    } else {
      const mvId = typeof song.mv === "string" ? song.mv.match(/^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/)?.[1] : undefined;
      if (!mvId) {
        report(errors, relativePath, `歌曲「${doc.slug}」沒有純 MV，不可綁定賞析資料`);
      } else if (doc.videoId !== mvId) {
        report(errors, relativePath, `videoId（${doc.videoId}）與歌曲純 MV（${mvId}）不符`);
      }
      const video = videoById.get(doc.videoId);
      if (video && (video.short || video.type === "live")) {
        report(errors, relativePath, `videoId（${doc.videoId}）不是純 MV，不可混用 live 或 Shorts`);
      }
    }

    if (typeof doc.durationSec !== "number" || !Number.isFinite(doc.durationSec) || doc.durationSec <= 0) {
      report(errors, relativePath, "durationSec 必須是正數");
    }
    if (typeof doc.offsetSec !== "number" || !Number.isFinite(doc.offsetSec)) {
      report(errors, relativePath, "offsetSec 必須是數字");
    }

    // 2. 段落驗證
    if (doc.sections !== undefined) {
      const sLabel = `${relativePath}.sections`;
      if (!doc.sections || typeof doc.sections !== "object") {
        report(errors, sLabel, "sections 必須是物件");
      } else {
        if (!ANALYSIS_BASIS.has(doc.sections.basis)) {
          report(errors, sLabel, `basis 必須是 measured、source 或 estimated：${doc.sections.basis}`);
        }
        checkAnalysisSource(sLabel, doc.sections.source);
        if (!Array.isArray(doc.sections.items) || !doc.sections.items.length) {
          report(errors, sLabel, "sections.items 不可為空");
        } else {
          doc.sections.items.forEach((sec, idx) => {
            const at = `${sLabel}.items[${idx}]`;
            if (!isText(sec?.label)) report(errors, at, "缺少 label");
            if (typeof sec?.start !== "number" || typeof sec?.end !== "number" || !Number.isFinite(sec.start) || !Number.isFinite(sec.end)) {
              report(errors, at, "start 與 end 必須是數字");
            } else {
              if (sec.start < 0 || sec.end <= sec.start) report(errors, at, `時間範圍無效：${sec.start}–${sec.end}`);
              if (typeof doc.durationSec === "number" && sec.end > doc.durationSec + 1) {
                report(errors, at, `end（${sec.end}）超出 durationSec（${doc.durationSec}）`);
              }
              if (idx > 0 && sec.start < doc.sections.items[idx - 1].end - 0.02) {
                report(errors, at, `與前一段重疊（${sec.start} < ${doc.sections.items[idx - 1].end}）`);
              }
            }
          });
        }
      }
    }

    // 3. 和弦驗證
    if (doc.chords !== undefined && doc.chords !== null) {
      const cLabel = `${relativePath}.chords`;
      const c = doc.chords;
      if (typeof c !== "object" || Array.isArray(c)) {
        report(errors, cLabel, "chords 必須是物件");
      } else {
        if (c.tool !== "build_chords.py") report(errors, cLabel, "和弦資料必須由 build_chords.py 產出（tool: \"build_chords.py\"）");
        if (typeof c.bpm !== "number" || c.bpm < 30 || c.bpm > 300) report(errors, cLabel, `bpm 不合理：${c.bpm}`);
        if (!ANALYSIS_BASIS.has(c.bpmBasis)) report(errors, cLabel, `bpmBasis 不合法：${c.bpmBasis}`);
        if (!Number.isInteger(c.beatsPerBar) || c.beatsPerBar < 1 || c.beatsPerBar > 12) report(errors, cLabel, `beatsPerBar 不合法：${c.beatsPerBar}`);
        if (typeof c.pickupSec !== "number" || !Number.isFinite(c.pickupSec)) report(errors, cLabel, "pickupSec 必須是數字");
        checkAnalysisSource(cLabel, c.source);
        if (!Array.isArray(c.items) || !c.items.length) {
          report(errors, cLabel, "chords.items 不可為空");
        } else {
          let prevStart = -1;
          c.items.forEach((item, idx) => {
            const at = `${cLabel}.items[${idx}]`;
            if (!isText(item?.chord) || typeof item.start !== "number" || typeof item.end !== "number") {
              report(errors, at, "缺少 chord、start 或 end");
              return;
            }
            if (item.start < 0 || item.end <= item.start || item.start <= prevStart) {
              report(errors, at, `和弦時間順序或範圍無效：${item.start}–${item.end}`);
            }
            if (typeof doc.durationSec === "number" && item.start > doc.durationSec) {
              report(errors, at, `start（${item.start}）超出 durationSec（${doc.durationSec}）`);
            }
            prevStart = item.start;
          });
        }
      }
    }

    // 4. 能量曲線驗證（有能量曲線時必須通過 analyze_audio.py 來源與 pointsHash 檢核）
    if (doc.analysis?.energy) {
      const eLabel = `${relativePath}.analysis.energy`;
      const e = doc.analysis.energy;
      const s = e?.source;
      if (!s || s.tool !== "analyze_audio.py" || s.coverage !== "full" || !isText(s.file) || !(s.durationSec > 0) || !isText(s.method) || !isText(s.normalization)) {
        report(errors, eLabel, "能量曲線缺少完整的 analyze_audio.py 實測來源（必須為完整音檔 coverage: \"full\"）");
      } else if (!Array.isArray(e.points) || e.points.length < 2 || !e.points.every((p) => Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number")) {
        report(errors, eLabel, "energy.points 格式不完整");
      } else if (computeEnergyPointsHash(e.points) !== s.pointsHash) {
        report(errors, eLabel, "energy.points 與 source.pointsHash 不符，請重新以 analyze_audio.py 量測");
      }
    }
  }

  return files.length;
}

let episodeFiles = [];
if (!fs.existsSync(episodesDirectory)) {
  report(errors, "content/episodes", "資料夾不存在");
} else {
  episodeFiles = fs
    .readdirSync(episodesDirectory)
    .filter((fileName) => fileName.endsWith(".md"))
    .sort();
}

if (!episodeFiles.length) {
  report(errors, "content/episodes", "找不到 Markdown 集數");
}

let transcriptLines = 0;
const seenEpisodeNumbers = new Map();
const seenYoutubeUrls = new Map();
for (const fileName of episodeFiles) {
  try {
    transcriptLines += validateEpisode(fileName);
    const meta = matter(fs.readFileSync(path.join(episodesDirectory, fileName), "utf8")).data;
    if (Number.isInteger(meta.episode)) {
      if (seenEpisodeNumbers.has(meta.episode)) {
        report(errors, path.join("content", "episodes", fileName), `episode 編號 ${meta.episode} 與 ${seenEpisodeNumbers.get(meta.episode)} 重複`);
      } else {
        seenEpisodeNumbers.set(meta.episode, fileName);
      }
    }
    if (typeof meta.youtube === "string" && meta.youtube.trim()) {
      if (seenYoutubeUrls.has(meta.youtube)) {
        report(errors, path.join("content", "episodes", fileName), `youtube 網址與 ${seenYoutubeUrls.get(meta.youtube)} 重複`);
      } else {
        seenYoutubeUrls.set(meta.youtube, fileName);
      }
    }
  } catch (error) {
    report(errors, path.join("content", "episodes", fileName), error.message);
  }
}
validateEpisodeThumbs();
validateGlossary();
const articleCount = validateArticles();
const memberCount = validateMembers();
const media = validateSongsAndVideos();
const intros = validateSongIntros();
const analysisCount = validateSongAnalysis();

for (const warning of warnings) console.warn(`WARN  ${warning}`);
for (const error of errors) console.error(`ERROR ${error}`);

const failed = errors.length > 0 || (strict && warnings.length > 0);
const result = failed ? "failed" : "passed";
console.log(
  `Content validation ${result}: ${episodeFiles.length} episodes, ${transcriptLines} transcript lines, ${articleCount} articles, ${memberCount} members, ${media.songs} songs, ${media.releases} releases, ${media.videos} videos, ${intros.intros} song intros (${intros.events} events, ${intros.talks} talks), ${analysisCount} song analysis, ${errors.length} errors, ${warnings.length} warnings.`,
);
if (strict && warnings.length) {
  console.error("Strict mode treats warnings as errors.");
}
process.exitCode = failed ? 1 : 0;
