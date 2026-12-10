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
const strict = process.argv.includes("--strict");
const EPISODE_ID_RE = /^\d{6}(?:-[2-9]\d*)?$/;
// 逐字稿單列口語字數上限（不含 [音效] 標記），斷句規則見 docs/episode-workflow.md
const maxSpokenChars = 60;
// 一段「」引述最多橫跨幾列、幾秒，超過多半是漏了」
const maxQuoteRows = 8;
const maxQuoteSeconds = 40;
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
validateGlossary();
const articleCount = validateArticles();
const memberCount = validateMembers();

for (const warning of warnings) console.warn(`WARN  ${warning}`);
for (const error of errors) console.error(`ERROR ${error}`);

const failed = errors.length > 0 || (strict && warnings.length > 0);
const result = failed ? "failed" : "passed";
console.log(
  `Content validation ${result}: ${episodeFiles.length} episodes, ${transcriptLines} transcript lines, ${articleCount} articles, ${memberCount} members, ${errors.length} errors, ${warnings.length} warnings.`,
);
if (strict && warnings.length) {
  console.error("Strict mode treats warnings as errors.");
}
process.exitCode = failed ? 1 : 0;
