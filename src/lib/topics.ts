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
