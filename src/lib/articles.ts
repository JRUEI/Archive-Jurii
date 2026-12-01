import 'server-only';

import fs from 'fs';
import path from 'path';

const articlesPath = path.join(process.cwd(), 'content', 'articles.json');

export interface Article {
  date: string; // YYYY-MM-DD
  media: string;
  type: string; // 專訪、報導、雜誌…
  title: string;
  url: string;
  summary: string; // 自己寫的摘要，不貼原文
}

export function getArticles(): Article[] {
  const articles: Article[] = JSON.parse(fs.readFileSync(articlesPath, 'utf8'));
  for (const a of articles) {
    if (!a.date || !a.media || !a.title || !a.url) {
      throw new Error(`content/articles.json 有一筆缺欄位：${JSON.stringify(a)}`);
    }
  }
  return articles.sort((a, b) => b.date.localeCompare(a.date));
}
