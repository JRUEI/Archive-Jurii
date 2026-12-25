import 'server-only';

import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { timeToSeconds } from './format';
import { breakable, pickHeadline, pickSideTopics, pickTopics, type SideTopic } from './topics';

const episodesDirectory = path.join(process.cwd(), 'content', 'episodes');
/** 自備的首頁畫面：public/episode-thumbs/<集數編號>.jpg，放進來就會用，見 docs/episode-workflow.md */
const thumbsDirectory = path.join(process.cwd(), 'public', 'episode-thumbs');
const THUMB_EXTENSIONS = ['webp', 'avif', 'jpg', 'jpeg', 'png'];

export type EpisodeSummary = string[];

export interface EpisodeCard {
  tag: string;
  title: string;
  /** 這一段開始的時間碼，mm:ss；超過一小時分鐘繼續往上數（[62:00]） */
  time?: string;
  /** 標題底下、條列之前的那一段白話，卡片上點開這一段時就顯示它 */
  brief?: string;
  content: string[];
}

export interface TranscriptLine {
  /** 列表上顯示的時間，整秒（mm:ss），不帶小數 */
  time: string;
  /** 這一列第一個字開口的精確時間（秒）。檔案寫到 0.1 秒（[13:32.4]），沒寫小數就是整秒 */
  seconds: number;
  speaker: string;
  text: string;
}

export interface EpisodeData {
  id: string;
  title: string;
  date: string;
  episodeNumber: number;
  episodeLabel?: string;
  durationMinutes?: number;
  abstract?: string[];
  summary: EpisodeSummary;
  cards: EpisodeCard[];
  transcript?: TranscriptLine[];
  youtubeUrl?: string;
  guest?: string;
  /** 首頁標題，集數檔選填；沒寫就自動挑 */
  headline?: string;
}

/** 首頁列表用的段落目錄，只留標籤與標題 */
export interface EpisodeSection {
  tag: string;
  title: string;
  brief?: string;
  time?: string;
  /** 這一段從講話密度的第幾格開始 */
  bar?: number;
}

/** 首頁預覽卡上講話密度的格數：整場等分，不管播多久都是這麼多根 */
const WAVE_BARS = 96;

/** 單集頁頁首：標題跟首頁列表用同一套規則挑 */
export interface EpisodeHead {
  /** 切好詞的標題，沒有段落就是空的 */
  headline: string[];
  /** 標題以外的重點話題 */
  subtitles: string[][];
  /** 重點話題是第幾段（從 0 起算），段落紀錄裡放大 */
  mainSections: number[];
  /** 整場幾秒，取逐字稿最後一句 */
  endSeconds: number;
  /** 自備畫面的檔名 */
  thumbFile?: string;
}

export interface EpisodeListItem {
  id: string;
  title: string;
  date: string;
  episodeNumber: number;
  episodeLabel?: string;
  durationMinutes?: number;
  sections: EpisodeSection[];
  /** 列表上的標題，切成一個個詞（規則見 topics.ts 的 pickHeadline）。沒有段落就是空的 */
  headline: string[];
  /** 標題以外的重點話題，一樣切好詞 */
  subtitles: string[][];
  /** 標題左右（手機在下方）列出的其他段落 */
  sideTopics: SideTopic[];
  /** 這個月最新的一集，列表上放大 */
  isLead: boolean;
  /** 整場幾秒，取逐字稿最後一句 */
  endSeconds: number;
  /** 自備畫面的檔名 */
  thumbFile?: string;
  guest?: string;
  youtubeUrl?: string;
  /** 講話密度：每格逐字稿的字數，換成 0–9 一個字元，沒有逐字稿就沒有 */
  wave?: string;
}

function getEpisodeFileNames() {
  if (!fs.existsSync(episodesDirectory)) return [];
  return fs.readdirSync(episodesDirectory).filter((fileName) => fileName.endsWith('.md'));
}

export function getAllEpisodeIds() {
  return getEpisodeFileNames().map((fileName) => {
    return {
      params: {
        id: fileName.replace(/\.md$/, ''),
      },
    };
  });
}

export function getEpisodeData(id: string): EpisodeData | null {
  const fullPath = path.join(episodesDirectory, `${id}.md`);
  if (!fs.existsSync(fullPath)) return null;
  const fileContents = fs.readFileSync(fullPath, 'utf8');

  // Use gray-matter to parse the post metadata section
  const matterResult = matter(fileContents);
  
  // Parse Content
  const content = matterResult.content;
  
  // Extract Summary
  const summaryMatch = content.match(/##\s*【精簡總結】([\s\S]*?)(?=\n##\s*【|$)/);
  if (!summaryMatch) {
    console.warn(`[markdown] Episode "${id}": Could not find 【精簡總結】 section. Check Markdown formatting.`);
  }
  const summaryText = summaryMatch ? summaryMatch[1] : '';
  const summary = summaryText
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => line.replace(/^[\*\-]\s*/, '').trim());

  // Extract Cards (無損還原 or 段落紀錄)
  const cardsMatch = content.match(/##\s*【(?:無損還原|段落紀錄)】([\s\S]*?)(?=\n##\s*【|$)/);
  if (!cardsMatch) {
    console.warn(`[markdown] Episode "${id}": Could not find 【無損還原 / 段落紀錄】 section. Check Markdown formatting.`);
  }
  const cardsText = cardsMatch ? cardsMatch[1] : '';
  
  const cardSections = cardsText.split('### ').map(s => s.trim()).filter(Boolean);
  const cards: EpisodeCard[] = cardSections.map(section => {
    const lines = section.split('\n');
    // 標題開頭的 [mm:ss] 是這一段在逐字稿裡開始的位置
    const timeMatch = lines[0].trim().match(/^\[(\d{1,3}:\d{2}(?::\d{2})?)\]\s*/);
    const headerLine = lines[0].trim().slice(timeMatch?.[0].length ?? 0);
    // Parse tag and title from "一般話題 1人的廣播，不一樣的節奏"
    // Assuming format is "[Tag] Title" separated by space
    const firstSpaceIndex = headerLine.indexOf(' ');
    let tag = '';
    let title = headerLine;
    
    if (headerLine.startsWith('[')) {
      const closingBracketIndex = headerLine.indexOf(']');
      if (closingBracketIndex !== -1) {
        tag = headerLine.substring(1, closingBracketIndex).trim();
        title = headerLine.substring(closingBracketIndex + 1).trim();
      }
    } else if (firstSpaceIndex !== -1) {
      tag = headerLine.substring(0, firstSpaceIndex).trim();
      title = headerLine.substring(firstSpaceIndex + 1).trim();
    }

    const bodyContent: string[] = [];
    let brief: string | undefined;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // 條列還沒開始前的那一段白話就是這一段的簡述，不進條列
      if (brief === undefined && bodyContent.length === 0 && !/^[*\->]/.test(line)) {
        brief = line;
        continue;
      }

      if (line.startsWith('>')) {
        const quoteText = line.replace(/^>\s*/, '').replace(/^「/, '').replace(/」$/, '').trim();
        bodyContent.push(`QUOTE:${quoteText}`);
      } else {
        bodyContent.push(line);
      }
    }

    return { tag, title, time: timeMatch?.[1], brief, content: bodyContent };
  });

  // Extract Transcript
  const transcriptMatch = content.match(/##\s*【完整逐字稿】([\s\S]*)$/);
  const transcript: TranscriptLine[] = [];
    if (transcriptMatch) {
      const transcriptText = transcriptMatch[1];
      const lines = transcriptText.split('\n');
      // [mm:ss] 或 [mm:ss.d]；時間碼後面的小數只影響 seconds，time 一律是整秒
      const lineRegex = /^\[(\d{1,3}:\d{2}(?::\d{2})?)(?:\.(\d+))?\]\s*\[(.*?)\]\s*(.*)$/;

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const match = trimmed.match(lineRegex);
        if (match) {
          const whole = match[1].split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
          transcript.push({
            time: match[1],
            seconds: whole + (match[2] ? Number(`0.${match[2]}`) : 0),
            speaker: match[3],
            text: match[4]
          });
        }
      }
    }

  // 直播長度＝逐字稿最後一筆時間碼，不另外在 front matter 維護
  const lastTime = transcript.length ? transcript[transcript.length - 1].time : '';
  const durationMinutes = lastTime
    ? (() => {
        const parts = lastTime.split(':').map(Number);
        const [h, m, sec] = parts.length === 3 ? parts : [0, parts[0], parts[1]];
        return Math.round((h * 3600 + m * 60 + sec) / 60);
      })()
    : undefined;

  return {
    id,
    title: matterResult.data.title || '',
    date: typeof matterResult.data.date === 'string' 
      ? matterResult.data.date 
      : matterResult.data.date instanceof Date 
        ? matterResult.data.date.toISOString().split('T')[0]
        : '',
    episodeNumber: matterResult.data.episode || 0,
    episodeLabel: matterResult.data.episodeLabel || undefined,
    durationMinutes,
    abstract: Array.isArray(matterResult.data.abstract) ? matterResult.data.abstract : undefined,
    summary,
    cards,
    transcript,
    youtubeUrl: matterResult.data.youtube || undefined,
    guest: matterResult.data.guest || undefined,
    headline: typeof matterResult.data.headline === 'string' ? matterResult.data.headline : undefined,
  };
}

export function getAllEpisodes(): EpisodeData[] {
  const allEpisodes = getEpisodeFileNames().map((fileName) => {
    const id = fileName.replace(/\.md$/, '');
    return getEpisodeData(id);
  }).filter(Boolean) as EpisodeData[];

  // Sort by broadcast date descending (ids are date-based, so earlier
  // episodes can be added later without renumbering anything)
  return allEpisodes.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return b.episodeNumber - a.episodeNumber;
  });
}

/** 自備畫面：集數編號 → 檔名。同一集放了兩種格式時，取 THUMB_EXTENSIONS 排前面的 */
function readThumbFiles() {
  const files = new Map<string, string>();
  if (!fs.existsSync(thumbsDirectory)) return files;
  const names = fs.readdirSync(thumbsDirectory);
  for (const extension of [...THUMB_EXTENSIONS].reverse()) {
    for (const name of names) {
      if (name.endsWith(`.${extension}`)) files.set(name.slice(0, -extension.length - 1), name);
    }
  }
  return files;
}

/** 首頁列表和單集頁共用：標題、其他重點話題、整場長度 */
function describeEpisode(episode: EpisodeData) {
  const endSeconds = Math.floor(episode.transcript?.at(-1)?.seconds ?? 0);
  const timed = episode.cards.map(({ tag, title, time }) => ({ tag, title, time, start: timeToSeconds(time ?? '') }));
  const topics = pickTopics(episode.cards);
  const headline = pickHeadline(timed, topics, endSeconds, episode.headline);
  return { endSeconds, timed, topics, headline, subtitles: topics.filter((title) => title !== headline).map(breakable) };
}

export function getEpisodeHead(episode: EpisodeData): EpisodeHead {
  const { endSeconds, topics, headline, subtitles } = describeEpisode(episode);
  return {
    headline: breakable(headline),
    subtitles,
    mainSections: episode.cards.flatMap((card, index) => (topics.includes(card.title) ? [index] : [])),
    endSeconds,
    thumbFile: readThumbFiles().get(episode.id),
  };
}

export function getAllEpisodeListItems(): EpisodeListItem[] {
  const thumbs = readThumbFiles();
  return getAllEpisodes().map((episode, position, all) => {
    const transcript = episode.transcript ?? [];
    // 每句記在它開口的那一格；整場長度取最後一句的時間碼，跟 durationMinutes 同一個來源
    const span = (transcript.at(-1)?.seconds ?? 0) / WAVE_BARS;
    const barOf = (seconds: number) => Math.min(WAVE_BARS - 1, Math.floor(seconds / span));
    let wave: string | undefined;
    if (span > 0) {
      const sums = new Array<number>(WAVE_BARS).fill(0);
      for (const line of transcript) sums[barOf(line.seconds)] += line.text.replace(/\s/g, '').length;
      const max = Math.max(...sums, 1);
      wave = sums.map((sum) => Math.round((sum / max) * 9)).join('');
    }

    const { endSeconds, timed, topics, headline, subtitles } = describeEpisode(episode);
    // 已依日期新到舊排好，跟前一筆不同月就是這個月最新的
    const isLead = all[position - 1]?.date.slice(0, 7) !== episode.date.slice(0, 7);

    return {
      id: episode.id,
      title: episode.title,
      date: episode.date,
      episodeNumber: episode.episodeNumber,
      episodeLabel: episode.episodeLabel,
      durationMinutes: episode.durationMinutes,
      sections: episode.cards.map(({ tag, title, brief, time }) => ({
        tag,
        title,
        brief,
        time,
        bar: wave && time ? barOf(timeToSeconds(time)) : undefined,
      })),
      headline: breakable(headline),
      subtitles,
      sideTopics: pickSideTopics(timed, { topics, headline, end: endSeconds, lead: isLead }),
      isLead,
      endSeconds,
      thumbFile: thumbs.get(episode.id),
      guest: episode.guest,
      youtubeUrl: episode.youtubeUrl,
      wave,
    };
  });
}
