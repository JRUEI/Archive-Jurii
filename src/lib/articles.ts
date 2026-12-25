import 'server-only';

import fs from 'fs';
import path from 'path';
import { getMembersData } from '@/lib/members';
import { getPortraits, getSongs } from '@/lib/songs';
import { breakable } from '@/lib/topics';
import type {
  Article,
  ArticleDossier,
  ArticleGroup,
  ParsedArticleBlock,
  ParsedArticleContent,
  ParsedArticleGroup,
  ParsedArticleSection,
} from '@/lib/articles-types';

export type {
  Article,
  ArticleDossier,
  ArticleGroup,
  DossierCard,
  DossierMatrix,
  DossierMatrixRow,
  DossierTopic,
  ParsedArticleBlock,
  ParsedArticleContent,
  ParsedArticleGroup,
  ParsedArticleSection,
} from '@/lib/articles-types';

const articlesPath = path.join(process.cwd(), 'content', 'articles.json');
const bodiesDir = path.join(process.cwd(), 'content', 'articles');
const dossiersDir = path.join(process.cwd(), 'content', 'dossiers');

const MENTION_ITEM_RE = /^\*\*其他成員提到她\*\*[：:]?\s*(.*)$/;
const KV_ITEM_RE = /^\*\*(.+?)\*\*([（(][^）)]+[）)])?[：:]\s*(.+)$/;

/** 作品的封面：從「6th 單曲《歌名》」取出歌名，用那首歌（或那張發行主打歌）的 MV。對不到就沒有封面 */
function coverOf(work?: string): string | undefined {
  const title = work?.match(/《(.+?)》/)?.[1];
  if (!title) return undefined;
  const { songs, releases } = getSongs();
  const release = releases.find((item) => item.title === title)?.slug;
  const song =
    songs.find((item) => item.title === title) ??
    songs.find((item) => release && item.release === release && (item.role === 'title' || item.role === 'lead'));
  return song?.video?.id;
}

export function getArticles(): Article[] {
  const articles: Omit<Article, 'titleParts' | 'coverId'>[] = JSON.parse(fs.readFileSync(articlesPath, 'utf8'));
  for (const a of articles) {
    if (!a.date || !a.media || !a.title || !a.url) {
      throw new Error(`content/articles.json 有一筆缺欄位：${JSON.stringify(a)}`);
    }
    if (a.slug && !fs.existsSync(path.join(bodiesDir, `${a.slug}.md`))) {
      throw new Error(`content/articles.json 的 slug「${a.slug}」找不到 content/articles/${a.slug}.md`);
    }
  }
  return articles
    .map((article) => ({ ...article, titleParts: breakable(article.headline || article.title), coverId: coverOf(article.work) }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function getDossiers(): ArticleDossier[] {
  if (!fs.existsSync(dossiersDir)) return [];
  const files = fs
    .readdirSync(dossiersDir)
    .filter((f) => f.endsWith('.json'))
    .sort();
  return files.flatMap((file) => getDossier(file.replace(/\.json$/, '')) ?? []);
}

export function getDossier(slug: string): ArticleDossier | null {
  const fullPath = path.join(dossiersDir, `${slug}.json`);
  if (!fs.existsSync(fullPath)) return null;
  const dossier = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as ArticleDossier;
  return {
    ...dossier,
    titleParts: breakable(dossier.title),
    coverId: coverOf(dossier.work),
    topics: dossier.topics.map((topic) => ({
      ...topic,
      cards: topic.cards.map((card) => ({ ...card, titleParts: breakable(card.title) })),
    })),
  };
}

export function getArticleGroups(): ArticleGroup[] {
  const articles = getArticles();
  const groupMap = new Map<string, ArticleGroup>();

  for (const article of articles) {
    const key = article.workSlug || article.work || 'other';
    let group = groupMap.get(key);
    if (!group) {
      group = {
        key,
        work: article.work || '其他報導・訪談',
        workSlug: article.workSlug,
        articles: [],
        dossier: article.workSlug ? getDossier(article.workSlug) : null,
      };
      groupMap.set(key, group);
    }
    group.articles.push(article);
  }

  return [...groupMap.values()];
}

export function parseArticleBody(
  body: string,
  memberNames: string[],
  hostName: string,
): ParsedArticleContent {
  const lines = body.split(/\r?\n/);
  const introLines: string[] = [];
  const sections: ParsedArticleSection[] = [];

  let currentSection: ParsedArticleSection | null = null;
  let currentGroup: ParsedArticleGroup | null = null;
  let inMentionBlock = false;

  const ensureGroup = (): ParsedArticleGroup => {
    if (!currentSection) {
      currentSection = {
        id: 'section-1',
        title: '整理重點',
        isJurii: false,
        groups: [],
        mentions: [],
      };
      sections.push(currentSection);
    }
    if (!currentGroup) {
      currentGroup = { isRoster: false, blocks: [] };
      currentSection.groups.push(currentGroup);
    }
    return currentGroup;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      inMentionBlock = false;
      continue;
    }

    // 二級標題：新章節
    if (/^##\s+/.test(trimmed)) {
      inMentionBlock = false;
      const title = trimmed.replace(/^##\s+/, '').trim();
      currentSection = {
        id: `section-${sections.length + 1}`,
        title,
        isJurii: /珠里依/.test(title),
        groups: [],
        mentions: [],
      };
      sections.push(currentSection);
      currentGroup = null;
      continue;
    }

    // 尚未進入任何 ## 前都算導言段落
    if (!currentSection) {
      introLines.push(trimmed);
      continue;
    }

    // 三級標題：章節內主題分群
    if (/^###\s+/.test(trimmed)) {
      inMentionBlock = false;
      const title = trimmed.replace(/^###\s+/, '').trim();
      currentGroup = { title, isRoster: false, blocks: [] };
      currentSection.groups.push(currentGroup);
      continue;
    }

    // 縮排子條列（例如「其他成員提到她」底下的多位成員發言）
    const subBulletMatch = rawLine.match(/^\s{2,}[-*]\s+(.+)$/);
    if (subBulletMatch) {
      const text = subBulletMatch[1].trim();
      if (inMentionBlock) {
        currentSection.mentions.push(text);
      } else {
        ensureGroup().blocks.push({ type: 'bullet', text });
      }
      continue;
    }

    // 頂層條列
    const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (bulletMatch) {
      const content = bulletMatch[1].trim();
      const mentionMatch = content.match(MENTION_ITEM_RE);
      if (mentionMatch) {
        inMentionBlock = true;
        if (mentionMatch[1].trim()) {
          currentSection.mentions.push(mentionMatch[1].trim());
        }
        continue;
      }

      inMentionBlock = false;
      const kvMatch = content.match(KV_ITEM_RE);
      if (kvMatch) {
        const rawKeyName = kvMatch[1].trim();
        const suffix = kvMatch[2] ? kvMatch[2].trim() : '';
        const key = `${rawKeyName}${suffix}`;
        const value = kvMatch[3].trim();
        const isMember = memberNames.some(
          (name) => rawKeyName === name || rawKeyName.startsWith(name),
        );
        const isHost = rawKeyName === hostName || rawKeyName.startsWith(hostName);
        ensureGroup().blocks.push({ type: 'kv', key, value, isMember, isHost });
      } else {
        ensureGroup().blocks.push({ type: 'bullet', text: content });
      }
      continue;
    }

    // 一般段落
    inMentionBlock = false;
    ensureGroup().blocks.push({ type: 'paragraph', text: trimmed });
  }

  // 自動判定哪個群組是「成員同題對照（roster）」：含 ≥2 條 kv 且每條鍵都是團員名
  for (const section of sections) {
    section.groups = section.groups.filter((g) => g.blocks.length > 0);
    for (const group of section.groups) {
      const kvBlocks = group.blocks.filter(
        (b): b is Extract<ParsedArticleBlock, { type: 'kv' }> => b.type === 'kv',
      );
      group.isRoster = kvBlocks.length >= 2 && kvBlocks.every((b) => b.isMember);
    }
  }

  return {
    intro: introLines.join('\n'),
    sections: sections.filter((s) => s.groups.length > 0 || s.mentions.length > 0),
  };
}

export function getArticle(slug: string) {
  const article = getArticles().find((a) => a.slug === slug);
  if (!article) return null;

  const body = fs.readFileSync(path.join(bodiesDir, `${slug}.md`), 'utf8');
  const { members } = getMembersData();
  const memberNames = members.map((m) => m.name);
  const hostName = members.find((m) => m.isHost)?.name || '逢田珠里依';
  const parsed = parseArticleBody(body, memberNames, hostName);
  const dossier = article.workSlug ? getDossier(article.workSlug) : null;

  return { ...article, body, parsed, dossier, hostName };
}

export function getDossierWithSources(slug: string) {
  const dossier = getDossier(slug);
  if (!dossier) return null;

  const articles = getArticles();
  const articleBySlug = Object.fromEntries(
    articles.filter((a): a is Article & { slug: string } => Boolean(a.slug)).map((a) => [a.slug, a]),
  );
  const relatedArticles = articles.filter((a) => a.workSlug === slug);
  const hostName = getMembersData().members.find((m) => m.isHost)?.name || '逢田珠里依';

  return { dossier, articleBySlug, relatedArticles, hostName, portraits: getPortraits() };
}
