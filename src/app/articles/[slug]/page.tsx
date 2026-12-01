import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import { getArticle, getArticles } from '@/lib/articles';

export const dynamicParams = false;

export function generateStaticParams() {
  return getArticles().flatMap((a) => (a.slug ? [{ slug: a.slug }] : []));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const article = getArticle((await params).slug);
  if (!article) return {};
  return { title: `${article.title} — 逢田珠里依｜SHOWROOM`, description: article.summary };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const article = getArticle((await params).slug);
  if (!article) notFound();

  return (
    <article className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <Link href="/articles" className="text-sm text-zinc-500 dark:text-zinc-400 hover:text-brand-ochre dark:hover:text-brand-yellow">
        ← 報導・訪談
      </Link>
      <header className="mt-4 mb-8">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <time dateTime={article.date} className="text-zinc-500 dark:text-zinc-400 tabular-nums">
            {article.date.replaceAll('-', '.')}
          </time>
          {article.type && (
            <span className="px-2 py-0.5 rounded-full font-bold bg-brand-cream text-brand-ink">{article.type}</span>
          )}
          <span className="px-2 py-0.5 rounded-full font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink">
            {article.media}
          </span>
        </div>
        <h1 className="mt-3 text-2xl sm:text-3xl font-black leading-snug">{article.title}</h1>
        <div className="mt-3 flex gap-4 text-sm">
          <a href={article.url} target="_blank" rel="noopener noreferrer" className="font-bold text-brand-yellow hover:underline underline-offset-4">
            讀原文 ↗
          </a>
          <a
            href={`https://web.archive.org/web/${article.url}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-zinc-500 dark:text-zinc-400 hover:underline underline-offset-4"
          >
            存檔
          </a>
        </div>
      </header>

      <div className="text-[15px] leading-loose text-zinc-700 dark:text-zinc-300 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-zinc-900 dark:[&_h2]:text-zinc-100 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-2 [&_strong]:text-brand-ochre dark:[&_strong]:text-brand-yellow">
        <ReactMarkdown>{article.body}</ReactMarkdown>
      </div>
    </article>
  );
}
