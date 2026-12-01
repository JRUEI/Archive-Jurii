import type { Metadata } from 'next';
import Link from 'next/link';
import { getArticles } from '@/lib/articles';

export const metadata: Metadata = {
  title: '報導・訪談 — 逢田珠里依｜SHOWROOM',
  description: '逢田珠里依與 ≒JOY 的媒體報導、訪談索引：標題、日期、重點摘要與原文連結。',
};

export default function ArticlesPage() {
  const articles = getArticles();

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <header className="mb-8">
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight mb-3">報導・訪談</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
          摘要為本站自行整理，全文與照片請看原文。原文下架的話，可以試試「存檔」連結（Internet Archive）。
        </p>
      </header>

      <ol className="border-l-2 border-zinc-200 dark:border-zinc-800 ml-1.5">
        {articles.map((a) => (
          <li key={a.url} className="relative pl-5 pb-8 last:pb-0">
            <span className="absolute -left-[7px] top-1 w-3 h-3 rounded-full bg-brand-yellow ring-2 ring-white dark:ring-zinc-950" />
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <time dateTime={a.date} className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                {a.date.replaceAll('-', '.')}
              </time>
              {a.type && (
                <span className="px-2 py-0.5 rounded-full font-bold bg-brand-cream text-brand-ink">{a.type}</span>
              )}
              <span className="px-2 py-0.5 rounded-full font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink">
                {a.media}
              </span>
            </div>
            <h2 className="mt-2 font-bold leading-relaxed">
              {a.slug ? (
                <Link href={`/articles/${a.slug}`} className="hover:text-brand-ochre dark:hover:text-brand-yellow">
                  {a.title}
                </Link>
              ) : (
                a.title
              )}
            </h2>
            {a.summary && (
              <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">{a.summary}</p>
            )}
            <div className="mt-2 flex gap-4 text-sm">
              {a.slug && (
                <Link href={`/articles/${a.slug}`} className="font-bold text-brand-yellow hover:underline underline-offset-4">
                  中文整理
                </Link>
              )}
              <a href={a.url} target="_blank" rel="noopener noreferrer" className="font-bold text-brand-yellow hover:underline underline-offset-4">
                讀原文 ↗
              </a>
              <a
                href={`https://web.archive.org/web/${a.url}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-zinc-500 dark:text-zinc-400 hover:underline underline-offset-4"
              >
                存檔
              </a>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
