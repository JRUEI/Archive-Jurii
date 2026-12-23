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
    <div className="max-w-3xl lg:max-w-4xl mx-auto px-4 sm:px-6 lg:px-(--space-200) py-8 sm:py-12">
      <header className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 lg:mb-(--space-600) lg:gap-(--space-400)">
        <div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight mb-2.5 lg:mb-(--space-100) text-zinc-900 dark:text-zinc-50">
            報導・訪談
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-xl lg:max-w-[38em]">
            中文整理為本站自行歸納的重點，完整全文與寫真請見各媒體原文；原文若下架可改開「存檔」。
          </p>
        </div>

        {hasNonJurii && (
          <div
            className="inline-flex self-start sm:self-auto p-1 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs lg:text-sm font-bold shrink-0"
            role="group"
            aria-label="篩選報導範圍"
          >
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3.5 py-1.5 lg:px-4 lg:min-h-11 rounded-full transition-colors cursor-pointer ${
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
              className={`px-3.5 py-1.5 lg:px-4 lg:min-h-11 rounded-full transition-colors cursor-pointer ${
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

      <div className="space-y-10 lg:space-y-0 lg:flex lg:flex-col lg:gap-(--space-800)">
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
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 mb-4 border-b border-zinc-200 dark:border-zinc-800 lg:gap-x-(--space-200) lg:gap-y-(--space-050) lg:pb-0 lg:border-b-0">
                <h2 className="text-lg font-extrabold lg:text-xl lg:font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2.5 lg:gap-(--space-100)">
                  <span className="w-1 h-5 rounded-full bg-brand-yellow shrink-0" />
                  {group.work}
                </h2>
                <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  {group.articles.length} 篇（珠里依出場 {groupJuriiCount} 篇）
                </span>
              </div>

              {/* 方案 C：同作品累積多篇時，頂部顯示跨篇專題總整入口 */}
              {dossier && (
                <div className="relative overflow-hidden rounded-2xl border border-brand-yellow/35 dark:border-brand-yellow/30 bg-brand-yellow/8 dark:bg-brand-yellow/10 p-5 sm:p-6 mb-5 lg:mb-(--space-400)">
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 lg:w-1 bg-gradient-to-b from-brand-yellow to-brand-brown" />
                  <div className="pl-2 lg:pl-0">
                    <div className="flex flex-wrap items-center gap-2 mb-2 lg:mb-(--space-150)">
                      <span className="inline-flex items-center gap-1.5 px-2.5 lg:px-2 py-0.5 rounded-full text-xs font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink">
                        <Layers size={12} />
                        跨篇專題總整
                      </span>
                      <span className="font-mono text-xs tabular-nums text-brand-ochre dark:text-brand-yellow font-bold">
                        {dossier.period}
                      </span>
                    </div>

                    <h3 className="text-lg sm:text-xl lg:text-2xl font-black text-zinc-900 dark:text-zinc-50 leading-snug">
                      <Link
                        href={`/articles/topics/${dossier.slug}`}
                        className="lg:block lg:py-2 lg:-my-2 hover:text-brand-ochre dark:hover:text-brand-yellow transition-colors"
                      >
                        {dossier.title}
                      </Link>
                    </h3>
                    <p className="mt-1.5 lg:mt-(--space-100) lg:max-w-[38em] text-sm leading-relaxed lg:leading-[1.7] text-zinc-600 dark:text-zinc-300">
                      {dossier.subtitle}
                    </p>

                    <div className="mt-4 lg:mt-(--space-300) flex flex-wrap items-center justify-between gap-3 lg:gap-(--space-200)">
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="px-2.5 lg:px-2 py-1 rounded-lg bg-white/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                          {dossier.topics.length} 大主題去重
                        </span>
                        {dossier.matrices && dossier.matrices.length > 0 && (
                          <span className="px-2.5 lg:px-2 py-1 rounded-lg bg-white/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                            {dossier.matrices.length} 組全團同題對照
                          </span>
                        )}
                      </div>
                      <Link
                        href={`/articles/topics/${dossier.slug}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 lg:gap-2 lg:px-5 lg:min-h-11 rounded-full text-xs sm:text-sm font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink hover:opacity-90 transition-opacity"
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
                    // lg 以上每張卡第一眼是標題：媒體、日期、標籤都退成文字，實心按鈕只留給上面的專題總整。
                    // 左側金線改用 inset shadow 畫，不占寬度，有線沒線的卡片文字左緣才會一樣。
                    // 角度那一行在 lg 用 order 移到標題下面
                    <article
                      key={article.url}
                      className={`rounded-2xl p-5 sm:p-6 lg:pb-(--space-150) lg:flex lg:flex-col transition-colors ${
                        featured
                          ? 'bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 border-l-4 border-l-brand-yellow hover:border-brand-yellow/50 shadow-xs dark:shadow-none lg:border-l lg:border-l-zinc-200 dark:lg:border-l-zinc-800 lg:shadow-[inset_4px_0_0_var(--color-brand-yellow)] dark:lg:shadow-[inset_4px_0_0_var(--color-brand-yellow)]'
                          : 'bg-zinc-50/70 dark:bg-zinc-900/40 border border-dashed border-zinc-300 dark:border-zinc-700/80 opacity-85 lg:opacity-100 hover:opacity-100'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 lg:justify-start lg:gap-x-(--space-150) lg:gap-y-(--space-050) lg:mb-(--space-100)">
                        <div className="flex flex-wrap items-center gap-2 lg:contents">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink lg:p-0 lg:text-sm lg:bg-transparent dark:lg:bg-transparent lg:text-zinc-700 dark:lg:text-zinc-200">
                            {article.media}
                          </span>
                          {featured ? (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-yellow/15 text-brand-brown dark:text-brand-yellow border border-brand-yellow/30 lg:order-2 lg:ml-auto lg:px-2 lg:border-0">
                              珠里依受訪
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border border-dashed border-zinc-300 dark:border-zinc-700 lg:order-2 lg:ml-auto lg:p-0 lg:border-0 lg:bg-transparent dark:lg:bg-transparent lg:font-normal">
                              珠里依未出場・僅團體參考
                            </span>
                          )}
                        </div>
                        <time
                          dateTime={article.date}
                          className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400 lg:order-1"
                        >
                          {formatArticleDate(article.date)}
                        </time>
                      </div>

                      {article.angle && (
                        <p className="text-xs font-bold text-brand-ochre dark:text-brand-yellow mb-1.5 lg:order-1 lg:mt-(--space-100) lg:mb-0 lg:text-sm lg:leading-relaxed lg:font-normal">
                          {article.angle}
                        </p>
                      )}

                      <h3
                        className={`text-lg sm:text-[19px] lg:text-xl font-bold leading-snug lg:leading-7 text-zinc-900 dark:text-zinc-100 ${
                          featured ? 'dark:lg:text-zinc-50' : 'lg:font-medium lg:text-zinc-700 dark:lg:text-zinc-300'
                        }`}
                      >
                        {article.slug ? (
                          <Link
                            href={`/articles/${article.slug}`}
                            className="lg:block lg:py-2 lg:-my-2 hover:text-brand-ochre dark:hover:text-brand-yellow transition-colors"
                          >
                            {article.headline || article.title}
                          </Link>
                        ) : (
                          article.headline || article.title
                        )}
                      </h3>

                      {article.headline && (
                        <p className="mt-1.5 text-xs sm:text-[13px] lg:order-2 lg:mt-(--space-050) lg:text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {article.title}
                        </p>
                      )}

                      {article.tags && article.tags.length > 0 ? (
                        <div className="mt-3.5 flex flex-wrap gap-1.5 lg:order-3 lg:mt-(--space-200) lg:gap-x-(--space-150) lg:gap-y-(--space-050)">
                          {article.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 lg:p-0 lg:font-normal lg:bg-transparent dark:lg:bg-transparent lg:text-zinc-600 dark:lg:text-zinc-400"
                            >
                              # {tag}
                            </span>
                          ))}
                        </div>
                      ) : (
                        article.summary && (
                          <p className="mt-2.5 lg:order-3 lg:mt-(--space-200) lg:max-w-[38em] text-sm leading-relaxed lg:leading-[1.7] text-zinc-600 dark:text-zinc-400">
                            {article.summary}
                          </p>
                        )
                      )}

                      {/* lg 三個連結都是 44px 高；負邊距讓第一個連結的字對齊標題左緣、最後一個對齊右緣 */}
                      <div className="mt-4 pt-3.5 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 lg:order-4 lg:mt-(--space-100) lg:pt-0 lg:border-t-0 lg:gap-x-(--space-200) lg:gap-y-0">
                        {article.slug ? (
                          <Link
                            href={`/articles/${article.slug}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink hover:opacity-90 transition-opacity lg:min-h-11 lg:px-2 lg:-ml-2 lg:rounded-lg lg:bg-transparent dark:lg:bg-transparent lg:text-brand-brown dark:lg:text-brand-tan lg:hover:bg-brand-yellow/10 dark:lg:hover:bg-brand-yellow/10 lg:hover:opacity-100 lg:transition-colors"
                          >
                            看中文整理
                            <ArrowRight size={13} className="lg:hidden" />
                            <ArrowRight size={14} className="hidden lg:block" />
                          </Link>
                        ) : (
                          <span className="text-xs text-zinc-400 lg:text-zinc-500 dark:lg:text-zinc-400">僅收錄原文連結</span>
                        )}

                        <div className="flex items-center gap-4 lg:gap-0 lg:-mr-2 text-xs sm:text-sm">
                          <a
                            href={article.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-brand-ochre dark:text-brand-yellow lg:min-h-11 lg:px-2 lg:font-normal lg:text-zinc-600 dark:lg:text-zinc-300 hover:underline underline-offset-4"
                          >
                            讀原文
                            <ExternalLink size={12} />
                          </a>
                          <a
                            href={`https://web.archive.org/web/${article.url}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="lg:inline-flex lg:items-center lg:justify-center lg:min-h-11 lg:min-w-11 lg:px-2 text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:underline underline-offset-4"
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
