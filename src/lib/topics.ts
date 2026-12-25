import { timeToSeconds } from './format';

/** 挑話題只需要段落標題列上的這三樣 */
interface TopicSection {
  tag: string;
  title: string;
  time?: string;
}

/** 每集都有的節目結構，不算話題；湊不滿時也不拿來補 */
const STRUCTURAL_TAGS = new Set(['開場', '結尾', '感謝']);

/** 標籤本身就偏例行或太籠統，同樣條件下讓給別的段落 */
const TAG_PENALTY: Record<string, number> = {
  互動: 2,
  問答: 2,
  告知: 1.5,
  雜談: 1,
  粉絲: 1,
  心聲: 0.5,
  日常: 0.5,
  LINK: 0.5,
};

/** 單看標題不知道在講什麼（唱第二首、再挑下一首、問大家…），或只是直播當下的流程 */
const VAGUE =
  /第\s*[一二三四五六七八九十\d]+\s*[首題]|公開照[一二三四五六七八九十]|[一這那][首套段]|最後一|下一首|結束後|來的人|發售|頁碼|說明|挑歌|選歌|選不出|的歌$|大家|留言|收播|直播|TOWER|排名|報名|截止|抽選|受理|受付|提醒|晚安|剛剛|^(說|問|再|又)/;

/** 沉重的內容不放在列表上當招牌 */
const HEAVY = /過世|去世|自卑|痛苦|道歉|對不起/;

/** 有具體名稱：作品名、引號裡的說法、日文或英文專有名詞（天天出現的平台名不算） */
const NAMED =
  /[〈《「][^〉》」]+[〉》」]|[ァ-ヴー]{3,}|(?!\b(?:LINK|TikTok|SHOWROOM|YouTube|Release|live|MORE)\b)\b[A-Za-z]{4,}/;

const MAX_TOPICS = 3;
/** 三個話題加起來的字寬上限（全形 1、半形 0.5），桌機一列放得下 */
const MAX_TOTAL_WIDTH = 46;

/** 標題裡的片假名名稱，用來避免三個話題都在講同一個作品 */
function namesIn(title: string) {
  return title.match(/[ァ-ヴー]{4,}/g) ?? [];
}

function widthOf(text: string) {
  return [...text].reduce((sum, char) => sum + (char.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);
}

function scoreOf(section: TopicSection, minutes: number) {
  const width = widthOf(section.title);
  let score = Math.min(minutes, 5) * 0.4; // 聊得久的比較像當集重點，超過五分鐘不再加
  score -= TAG_PENALTY[section.tag] ?? 0;
  if (NAMED.test(section.title)) score += 1;
  if (VAGUE.test(section.title)) score -= 3;
  if (HEAVY.test(section.title)) score -= 6;
  if (width < 6) score -= 1.5; // 「腮紅」「咖啡」這種只剩名詞
  if (width > 16) score -= (width - 16) * 0.4;
  return score;
}

/**
 * 從一集的段落標題挑 2～3 個話題給首頁列表用，原文照用、不改寫。
 * 只看這一集自己的段落，所以新增集數不會讓舊集的話題跟著變。
 * 規則：去掉開場／結尾／感謝 → 依長度、具體程度、標籤計分 → 同標籤、同作品名只取一個 → 照播出順序排。
 */
export function pickTopics(sections: TopicSection[]): string[] {
  const ranked = sections
    .map((section, index) => {
      const start = timeToSeconds(section.time ?? '');
      const end = timeToSeconds(sections[index + 1]?.time ?? '');
      return { ...section, index, score: scoreOf(section, Math.max(0, end - start) / 60) };
    })
    .filter((section) => section.title && !STRUCTURAL_TAGS.has(section.tag))
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const picked: typeof ranked = [];
  let total = 0;
  // 第一輪同標籤只取一個；段落太少湊不到兩個時，第二輪才放寬
  for (const uniqueTag of [true, false]) {
    for (const section of ranked) {
      if (picked.length >= (uniqueTag ? MAX_TOPICS : 2)) break;
      if (picked.includes(section)) continue;
      if (uniqueTag && picked.some((other) => other.tag === section.tag)) continue;
      if (picked.some((other) => namesIn(section.title).some((name) => other.title.includes(name)))) continue;
      const width = widthOf(section.title);
      if (picked.length > 0 && total + width > MAX_TOTAL_WIDTH) continue;
      // 第三個是加分，不像樣就寧可只放兩個
      if (picked.length === 2 && section.score < 0) continue;
      picked.push(section);
      total += width;
    }
  }

  return picked.sort((a, b) => a.index - b.index).map((section) => section.title);
}

/* ===== 首頁「全部紀錄」每一集的標題與左右話題 ===== */

export interface HeadlineSection extends TopicSection {
  /** 這一段從第幾秒開始 */
  start: number;
}

/** 這一段聊多久：到下一段開始為止，最後一段到整場結束 */
function lengthOf(sections: HeadlineSection[], index: number, end: number) {
  return Math.max(0, (sections[index + 1]?.start ?? end) - sections[index].start);
}

/**
 * 首頁每一集用哪個話題當標題。集數檔寫了 headline 就照寫的；
 * 沒寫就從 pickTopics 挑出來的 2～3 個話題裡，取聊得最久的那一個（一樣久取先播的）。
 */
export function pickHeadline(sections: HeadlineSection[], topics: string[], end: number, custom?: string): string {
  if (custom?.trim()) return custom.trim();
  const longest = (candidates: number[]) =>
    candidates.sort((a, b) => lengthOf(sections, b, end) - lengthOf(sections, a, end) || a - b)[0];
  const picked = topics.map((title) => sections.findIndex((section) => section.title === title)).filter((index) => index >= 0);
  // 整集只有開場、結尾這類段落時挑不出話題，退回全部段落裡最長的
  const best = longest(picked.length ? picked : sections.map((_, index) => index));
  return sections[best]?.title ?? '';
}

/** 首頁一集旁邊要列的一段。index 是第幾段（從 0 起算） */
export interface SideTopic {
  index: number;
  /** 前半場或後半場 */
  half: 'first' | 'second';
  /** both 桌機手機都有；wide 只在桌機；narrow 只在手機 */
  show: 'both' | 'wide' | 'narrow';
}

/** 桌機左右兩欄一行放得下的寬度（全形字數）。超過一小時的集數時間碼較長，再扣一點 */
const SIDE_WIDTH = { lead: 13, normal: 13.3 };
const LONG_TIME_WIDTH = 1.2;
const SIDE_ROWS = { lead: 6, normal: 3 };
const NARROW_ROWS = 2;

/**
 * 標題以外還聊了什麼：照播出時間分到前半、後半，每邊取幾段。
 * 一行放得下的優先，再來是 pickTopics 挑中的，再來是聊得久的；最後照時間排。
 * 每月主打（lead）的副標已經列出 pickTopics 挑中的話題，左右就不重複。
 */
export function pickSideTopics(
  sections: HeadlineSection[],
  { topics, headline, end, lead }: { topics: string[]; headline: string; end: number; lead: boolean },
): SideTopic[] {
  const limit = (lead ? SIDE_WIDTH.lead : SIDE_WIDTH.normal) - (end >= 3600 ? LONG_TIME_WIDTH : 0);
  const rest = sections
    .map((section, index) => ({
      index,
      first: section.start < end / 2,
      picked: topics.includes(section.title),
      fits: widthOf(section.title) <= limit,
      length: lengthOf(sections, index, end),
      usable: !STRUCTURAL_TAGS.has(section.tag) && section.title !== headline,
    }))
    .filter((section) => section.usable);

  const wide = new Set(
    [true, false].flatMap((first) =>
      rest
        .filter((section) => section.first === first && !(lead && section.picked))
        .sort((a, b) => Number(b.fits) - Number(a.fits) || Number(b.picked) - Number(a.picked) || b.length - a.length)
        .slice(0, lead ? SIDE_ROWS.lead : SIDE_ROWS.normal)
        .map((section) => section.index),
    ),
  );
  const narrow = new Set(
    [...rest]
      .sort((a, b) => Number(b.picked) - Number(a.picked) || b.length - a.length)
      .slice(0, NARROW_ROWS)
      .map((section) => section.index),
  );

  return rest
    .filter(({ index }) => wide.has(index) || narrow.has(index))
    .map(({ index, first }) => ({
      index,
      half: first ? 'first' : 'second',
      show: wide.has(index) ? (narrow.has(index) ? 'both' : 'wide') : 'narrow',
    }));
}

const segmenter = new Intl.Segmenter('zh-Hant', { granularity: 'word' });

/** 標題切成一個個詞，畫面上只在詞與詞之間換行。只在建置時跑：瀏覽器各家切法不同，會跟伺服器端對不起來 */
export function breakable(text: string): string[] {
  const parts: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    const last = parts.at(-1);
    const glued =
      last !== undefined &&
      ((/珠里$/.test(last) && segment === '依') ||
        /^[的了是著過與和，、。；：！？）」》〉…～ー・／\s]/.test(segment) ||
        /[「《〈（]$/.test(last) ||
        (/[ァ-ヶー]$/.test(last) && /^[ァ-ヶー様]/.test(segment)) ||
        (/[0-9A-Za-z]$/.test(last) && /^[0-9A-Za-z.'-]/.test(segment)));
    if (glued) parts[parts.length - 1] += segment;
    else parts.push(segment);
  }
  return parts;
}
