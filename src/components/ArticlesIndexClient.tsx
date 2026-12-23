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
    <div className="max-w-4xl mx-auto px-(--space-200) py-(--space-400) sm:py-(--space-600)">
      <header className="mb-(--space-600) flex flex-col sm:flex-row sm:items-end sm:justify-between gap-(--space-200) sm:gap-(--space-400)">
        <div>
          <h1 className="text-[32px] sm:text-4xl font-black tracking-tight mb-(--space-100) text-zinc-900 dark:text-zinc-50">
            報導・訪談
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-[38em]">
            中文整理為本站自行歸納的重點，完整全文與寫真請見各媒體原文；原文若下架可改開「存檔」。
          </p>
        </div>

        {hasNonJurii && (
          <div
            className="inline-flex self-start sm:self-auto p-1 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-bold shrink-0"
            role="group"
            aria-label="篩選報導範圍"
          >
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`min-h-11 px-4 rounded-full transition-colors cursor-pointer ${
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
              className={`min-h-11 px-4 rounded-full transition-colors cursor-pointer ${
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

      <div className="flex flex-col gap-(--space-800)">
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
              <div className="flex flex-wrap items-baseline justify-between gap-x-(--space-200) gap-y-(--space-050) mb-(--space-200)">
                <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-(--space-100)">
                  <span className="w-1 h-5 rounded-full bg-brand-yellow shrink-0" />
                  {group.work}
                </h2>
                <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  {group.articles.length} 篇（珠里依出場 {groupJuriiCount} 篇）
                </span>
              </div>

              {/* 方案 C：同作品累積多篇時，頂部顯示跨篇專題總整入口 */}
              {dossier && (
                <div className="relative overflow-hidden rounded-2xl border border-brand-yellow/35 dark:border-brand-yellow/30 bg-brand-yellow/8 dark:bg-brand-yellow/10 p-(--space-200) sm:p-(--space-300) mb-(--space-400)">
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-brand-yellow to-brand-brown" />
                  <div>
                    <div className="flex flex-wrap items-center gap-(--space-100) mb-(--space-150)">
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink">
                        <Layers size={12} />
                        跨篇專題總整
                      </span>
                      <span className="font-mono text-xs tabular-nums text-brand-ochre dark:text-brand-yellow font-bold">
                        {dossier.period}
                      </span>
                    </div>

                    <h3 className="[text-wrap-style:pretty] text-xl sm:text-2xl font-black text-zinc-900 dark:text-zinc-50 leading-snug">
                      <Link
                        href={`/articles/topics/${dossier.slug}`}
                        className="block py-2 -my-2 hover:text-brand-ochre dark:hover:text-brand-yellow transition-colors"
                      >
                        {dossier.title}
                      </Link>
                    </h3>
                    <p className="mt-(--space-100) max-w-[38em] text-sm leading-[1.7] text-zinc-600 dark:text-zinc-300">
                      {dossier.subtitle}
                    </p>

                    <div className="mt-(--space-300) flex flex-wrap items-center justify-between gap-(--space-200)">
                      <div className="flex flex-wrap gap-(--space-100) text-xs">
                        <span className="px-2 py-1 rounded-lg bg-white/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                          {dossier.topics.length} 大主題去重
                        </span>
                        {dossier.matrices && dossier.matrices.length > 0 && (
                          <span className="px-2 py-1 rounded-lg bg-white/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                            {dossier.matrices.length} 組全團同題對照
                          </span>
                        )}
                      </div>
                      <Link
                        href={`/articles/topics/${dossier.slug}`}
                        className="inline-flex items-center gap-2 min-h-11 px-5 rounded-full text-sm font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink hover:opacity-90 transition-opacity"
                      >
                        進入本期專題總整
                        <ArrowRight size={14} />
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              {/* 方案 A：各媒體單篇結構化卡片 */}
              <div className="flex flex-col gap-(--space-200)">
                {visibleArticles.map((article) => {
                  const featured = isJuriiFeatured(article);
                  return (
                    // 每張卡第一眼是標題：媒體、日期、標籤都退成文字，實心按鈕只留給上面的專題總整。
                    // 左側金線用 inset shadow 畫，不占寬度，有線沒線的卡片文字左緣才會一樣
                    <article
                      key={article.url}
                      className={`rounded-2xl p-(--space-200) sm:p-(--space-300) pb-(--space-100) sm:pb-(--space-150) transition-colors border ${
                        featured
                          ? 'bg-white dark:bg-zinc-900/80 border-zinc-200 dark:border-zinc-800 shadow-[inset_4px_0_0_var(--color-brand-yellow)] hover:border-brand-yellow/50'
                          : 'bg-zinc-50/70 dark:bg-zinc-900/40 border-dashed border-zinc-300 dark:border-zinc-700/80'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-x-(--space-150) gap-y-(--space-050) mb-(--space-100) text-xs">
                        <span className="text-sm font-bold text-zinc-700 dark:text-zinc-200">{article.media}</span>
                        <time dateTime={article.date} className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {formatArticleDate(article.date)}
                        </time>
                        {featured ? (
                          <span className="sm:ml-auto px-2 py-0.5 rounded-full font-bold bg-brand-yellow/15 text-brand-brown dark:text-brand-yellow">
                            珠里依受訪
                          </span>
                        ) : (
                          <span className="sm:ml-auto text-zinc-500 dark:text-zinc-400">珠里依未出場・僅團體參考</span>
                        )}
                      </div>

                      <h3
                        className={`text-xl leading-7 ${
                          featured
                            ? 'font-bold text-zinc-900 dark:text-zinc-50'
                            : 'font-medium text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {article.slug ? (
                          <Link
                            href={`/articles/${article.slug}`}
                            className="block py-2 -my-2 hover:text-brand-ochre dark:hover:text-brand-yellow transition-colors"
                          >
                            {article.headline || article.title}
                          </Link>
                        ) : (
                          article.headline || article.title
                        )}
                      </h3>

                      {article.angle && (
                        <p className="mt-(--space-100) text-sm leading-relaxed text-brand-ochre dark:text-brand-yellow">
                          {article.angle}
                        </p>
                      )}

                      {article.headline && (
                        <p className="mt-(--space-050) text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {article.title}
                        </p>
                      )}

                      {article.tags && article.tags.length > 0 ? (
                        <div className="mt-(--space-200) flex flex-wrap gap-x-(--space-150) gap-y-(--space-050) text-xs text-zinc-600 dark:text-zinc-400">
                          {article.tags.map((tag) => (
                            <span key={tag}># {tag}</span>
                          ))}
                        </div>
                      ) : (
                        article.summary && (
                          <p className="mt-(--space-200) max-w-[38em] text-sm leading-[1.7] text-zinc-600 dark:text-zinc-400">
                            {article.summary}
                          </p>
                        )
                      )}

                      {/* 三個連結都是 44px 高；負邊距讓第一個連結的字對齊標題左緣、最後一個對齊右緣 */}
                      <div className="mt-(--space-100) flex flex-wrap items-center justify-between gap-x-(--space-200) text-sm">
                        {article.slug ? (
                          <Link
                            href={`/articles/${article.slug}`}
                            className="inline-flex items-center gap-1.5 min-h-11 px-2 -ml-2 rounded-lg font-bold text-brand-brown dark:text-brand-tan hover:bg-brand-yellow/10 transition-colors"
                          >
                            看中文整理
                            <ArrowRight size={14} />
                          </Link>
                        ) : (
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">僅收錄原文連結</span>
                        )}

                        <div className="flex items-center -mr-2">
                          <a
                            href={article.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 min-h-11 px-2 text-zinc-600 dark:text-zinc-300 hover:underline underline-offset-4"
                          >
                            讀原文
                            <ExternalLink size={12} />
                          </a>
                          <a
                            href={`https://web.archive.org/web/${article.url}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center min-h-11 min-w-11 px-2 text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:underline underline-offset-4"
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
