import 'server-only';

import fs from 'fs';
import path from 'path';

const articlesPath = path.join(process.cwd(), 'content', 'articles.json');
const bodiesDir = path.join(process.cwd(), 'content', 'articles');

export interface Article {
  date: string; // YYYY-MM-DD
  media: string;
  type: string; // 專訪、報導、雜誌…
  title: string;
  url: string;
  summary: string; // 自己寫的摘要，不貼原文
  slug?: string; // 有的話，content/articles/<slug>.md 是本站的中文整理稿
}

export function getArticles(): Article[] {
  const articles: Article[] = JSON.parse(fs.readFileSync(articlesPath, 'utf8'));
  for (const a of articles) {
    if (!a.date || !a.media || !a.title || !a.url) {
      throw new Error(`content/articles.json 有一筆缺欄位：${JSON.stringify(a)}`);
    }
    if (a.slug && !fs.existsSync(path.join(bodiesDir, `${a.slug}.md`))) {
      throw new Error(`content/articles.json 的 slug「${a.slug}」找不到 content/articles/${a.slug}.md`);
    }
  }
  return articles.sort((a, b) => b.date.localeCompare(a.date));
}

export function getArticle(slug: string) {
  const article = getArticles().find((a) => a.slug === slug);
  if (!article) return null;
  return { ...article, body: fs.readFileSync(path.join(bodiesDir, `${slug}.md`), 'utf8') };
}
