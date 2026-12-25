export interface Article {
  date: string; // YYYY-MM-DD 或 YYYY-MM
  media: string;
  type: string; // 專訪、報導、雜誌…
  title: string;
  url: string;
  summary: string; // 自己寫的摘要，不貼原文
  slug?: string; // 有的話，content/articles/<slug>.md 是本站的中文整理稿
  work?: string; // 所屬作品／企劃分組，例如「6th 單曲《ロックスター様》」
  workSlug?: string; // 對應 content/dossiers/<workSlug>.json
  juriiFeatured?: boolean; // 珠里依是否有受訪；未填預設為 true
  groupNote?: string; // 受訪分組／出場說明
  members?: string[]; // 受訪成員名單
  interviewer?: string; // 採訪者／編輯部
  headline?: string; // 中文導讀主標（原文標題放副標）
  angle?: string; // 一句話標出本篇與其他媒體的差異切角
  tags?: string[]; // 3～4 個關鍵主題膠囊
  tldr?: string[]; // 單篇頂部的 30 秒重點速覽
  /** 切好詞的標題（headline 或 title），讀檔時算好 */
  titleParts: string[];
  /** 作品 MV 的影片編號，當封面用；找不到就沒有 */
  coverId?: string;
}

export interface DossierCard {
  title: string;
  titleParts: string[];
  body: string;
  sources: string[]; // 對應 articles.json 的 slug
  merged?: string;
  wide?: boolean;
}

export interface DossierTopic {
  id: string;
  label: string;
  cards: DossierCard[];
}

export interface DossierMatrixRow {
  name: string;
  src: string;
  text: string;
}

export interface DossierMatrix {
  id: string;
  label: string;
  note?: string;
  rows: DossierMatrixRow[];
}

export interface ArticleDossier {
  slug: string;
  work: string;
  title: string;
  period: string;
  subtitle: string;
  titleParts: string[];
  coverId?: string;
  topics: DossierTopic[];
  matrices?: DossierMatrix[];
}

export type ParsedArticleBlock =
  | { type: 'kv'; key: string; value: string; isMember?: boolean; isHost?: boolean }
  | { type: 'bullet'; text: string }
  | { type: 'paragraph'; text: string };

export interface ParsedArticleGroup {
  title?: string;
  isRoster: boolean;
  blocks: ParsedArticleBlock[];
}

export interface ParsedArticleSection {
  id: string;
  title: string;
  isJurii: boolean;
  groups: ParsedArticleGroup[];
  mentions: string[];
}

export interface ParsedArticleContent {
  intro: string;
  sections: ParsedArticleSection[];
}

export interface ArticleGroup {
  key: string;
  work: string;
  workSlug?: string;
  articles: Article[];
  dossier: ArticleDossier | null;
}

export function formatArticleDate(date: string): string {
  return date.replaceAll('-', '.');
}

export function isJuriiFeatured(article: Pick<Article, 'juriiFeatured'>): boolean {
  return article.juriiFeatured !== false;
}
