'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ExternalLink, Layers } from 'lucide-react';
import type { ArticleGroup } from '@/lib/articles-types';
import { formatArticleDate, isJuriiFeatured } from '@/lib/articles-types';

type FilterMode = 'all' | 'jurii';

export default function ArticlesIndexClient({ groups }: { groups: ArticleGroup[] }) {
  const [filter, setFilter] = useState<FilterMode>('all');

  const allArticles = groups.flatMap((g) => g.articles);
  const juriiCount = allArticles.filter((a) => isJuriiFeatured(a)).length;
  const hasNonJurii = juriiCount < allArticles.length;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <header className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight mb-2.5 text-zinc-900 dark:text-zinc-50">
            報導・訪談
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-xl">
            中文整理為本站自行歸納的重點，完整全文與寫真請見各媒體原文；原文若下架可改開「存檔」。
          </p>
        </div>

        {hasNonJurii && (
          <div
            className="inline-flex self-start sm:self-auto p-1 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold shrink-0"
            role="group"
            aria-label="篩選報導範圍"
          >
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3.5 py-1.5 rounded-full transition-colors cursor-pointer ${
                filter === 'all'
                  ? 'bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              全部 ({allArticles.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('jurii')}
              className={`px-3.5 py-1.5 rounded-full transition-colors cursor-pointer ${
                filter === 'jurii'
                  ? 'bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              僅珠里依受訪 ({juriiCount})
            </button>
          </div>
        )}
      </header>

      <div className="space-y-10">
        {groups.map((group) => {
          const visibleArticles =
            filter === 'jurii'
              ? group.articles.filter((a) => isJuriiFeatured(a))
              : group.articles;

          if (visibleArticles.length === 0) return null;

          const groupJuriiCount = group.articles.filter((a) => isJuriiFeatured(a)).length;
          const dossier = group.dossier;

          return (
            <section key={group.key} aria-label={group.work}>
              {/* 作品期別分組標頭 */}
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 mb-4 border-b border-zinc-200 dark:border-zinc-800">
                <h2 className="text-lg font-extrabold text-zinc-900 dark:text-zinc-100 flex items-center gap-2.5">
                  <span className="w-1 h-5 rounded-full bg-brand-yellow shrink-0" />
                  {group.work}
                </h2>
                <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  {group.articles.length} 篇（珠里依出場 {groupJuriiCount} 篇）
                </span>
              </div>

              {/* 方案 C：同作品累積多篇時，頂部顯示跨篇專題總整入口 */}
              {dossier && (
                <div className="relative overflow-hidden rounded-2xl border border-brand-yellow/35 dark:border-brand-yellow/30 bg-brand-yellow/8 dark:bg-brand-yellow/10 p-5 sm:p-6 mb-5">
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b from-brand-yellow to-brand-brown" />
                  <div className="pl-2">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink">
                        <Layers size={12} />
                        跨篇專題總整
                      </span>
                      <span className="font-mono text-xs tabular-nums text-brand-ochre dark:text-brand-yellow font-bold">
                        {dossier.period}
                      </span>
                    </div>

                    <h3 className="text-lg sm:text-xl font-black text-zinc-900 dark:text-zinc-50 leading-snug">
                      <Link
                        href={`/articles/topics/${dossier.slug}`}
                        className="hover:text-brand-ochre dark:hover:text-brand-yellow transition-colors"
                      >
                        {dossier.title}
                      </Link>
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                      {dossier.subtitle}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                          {dossier.topics.length} 大主題去重
                        </span>
                        {dossier.matrices && dossier.matrices.length > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                            {dossier.matrices.length} 組全團同題對照
                          </span>
                        )}
                      </div>
                      <Link
                        href={`/articles/topics/${dossier.slug}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink hover:opacity-90 transition-opacity"
                      >
                        進入本期專題總整
                        <ArrowRight size={14} />
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              {/* 方案 A：各媒體單篇結構化卡片 */}
              <div className="space-y-4">
                {visibleArticles.map((article) => {
                  const featured = isJuriiFeatured(article);
                  return (
                    <article
                      key={article.url}
                      className={`rounded-2xl p-5 sm:p-6 transition-colors ${
                        featured
                          ? 'bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 border-l-4 border-l-brand-yellow hover:border-brand-yellow/50 shadow-xs dark:shadow-none'
                          : 'bg-zinc-50/70 dark:bg-zinc-900/40 border border-dashed border-zinc-300 dark:border-zinc-700/80 opacity-85 hover:opacity-100'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink">
                            {article.media}
                          </span>
                          {featured ? (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-yellow/15 text-brand-brown dark:text-brand-yellow border border-brand-yellow/30">
                              珠里依受訪
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border border-dashed border-zinc-300 dark:border-zinc-700">
                              珠里依未出場・僅團體參考
                            </span>
                          )}
                        </div>
                        <time
                          dateTime={article.date}
                          className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400"
                        >
                          {formatArticleDate(article.date)}
                        </time>
                      </div>

                      {article.angle && (
                        <p className="text-xs font-bold text-brand-ochre dark:text-brand-yellow mb-1.5">
                          {article.angle}
                        </p>
                      )}

                      <h3 className="text-lg sm:text-[19px] font-bold leading-snug text-zinc-900 dark:text-zinc-100">
                        {article.slug ? (
                          <Link
                            href={`/articles/${article.slug}`}
                            className="hover:text-brand-ochre dark:hover:text-brand-yellow transition-colors"
                          >
                            {article.headline || article.title}
                          </Link>
                        ) : (
                          article.headline || article.title
                        )}
                      </h3>

                      {article.headline && (
                        <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {article.title}
                        </p>
                      )}

                      {article.tags && article.tags.length > 0 ? (
                        <div className="mt-3.5 flex flex-wrap gap-1.5">
                          {article.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300"
                            >
                              # {tag}
                            </span>
                          ))}
                        </div>
                      ) : (
                        article.summary && (
                          <p className="mt-2.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                            {article.summary}
                          </p>
                        )
                      )}

                      <div className="mt-4 pt-3.5 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                        {article.slug ? (
                          <Link
                            href={`/articles/${article.slug}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink hover:opacity-90 transition-opacity"
                          >
                            看中文整理
                            <ArrowRight size={13} />
                          </Link>
                        ) : (
                          <span className="text-xs text-zinc-400">僅收錄原文連結</span>
                        )}

                        <div className="flex items-center gap-4 text-xs sm:text-sm">
                          <a
                            href={article.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-brand-ochre dark:text-brand-yellow hover:underline underline-offset-4"
                          >
                            讀原文
                            <ExternalLink size={12} />
                          </a>
                          <a
                            href={`https://web.archive.org/web/${article.url}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:underline underline-offset-4"
                          >
                            存檔
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
