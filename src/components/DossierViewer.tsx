'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ExternalLink, Layers } from 'lucide-react';
import type { Article, ArticleDossier } from '@/lib/articles-types';
import { formatArticleDate, isJuriiFeatured } from '@/lib/articles-types';

interface DossierViewerProps {
  dossier: ArticleDossier;
  articleBySlug: Record<string, Article>;
  relatedArticles: Article[];
  hostName: string;
}

export default function DossierViewer({
  dossier,
  articleBySlug,
  relatedArticles,
  hostName,
}: DossierViewerProps) {
  const [activeTopic, setActiveTopic] = useState<string>('all');
  const [activeMatrixId, setActiveMatrixId] = useState<string>(
    dossier.matrices?.[0]?.id || '',
  );

  const juriiArticleCount = relatedArticles.filter((a) => isJuriiFeatured(a)).length;
  const visibleTopics =
    activeTopic === 'all'
      ? dossier.topics
      : dossier.topics.filter((t) => t.id === activeTopic);
  const activeMatrix =
    dossier.matrices?.find((m) => m.id === activeMatrixId) || dossier.matrices?.[0];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <Link
        href="/articles"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-500 dark:text-zinc-400 hover:text-brand-ochre dark:hover:text-brand-yellow transition-colors mb-5"
      >
        <ArrowLeft size={15} />
        報導・訪談
      </Link>

      {/* 專題主標橫幅 */}
      <header className="relative overflow-hidden rounded-2xl bg-zinc-50/90 dark:bg-zinc-900/80 border border-brand-yellow/35 dark:border-brand-yellow/30 p-6 sm:p-7 mb-7">
        <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b from-brand-yellow to-brand-brown" />
        <div className="pl-2">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink">
              <Layers size={12} />
              跨篇專題總整
            </span>
            <span className="font-mono text-xs font-bold text-brand-ochre dark:text-brand-yellow">
              {dossier.period}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-zinc-900 dark:text-zinc-50 leading-snug">
            {dossier.title}
          </h1>
          <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300 max-w-2xl">
            {dossier.subtitle}
          </p>

          <div className="mt-5 flex flex-wrap gap-2.5 text-xs">
            <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300">
              <strong className="font-mono text-zinc-900 dark:text-zinc-50 mr-1">
                {relatedArticles.length}
              </strong>
              家媒體收錄
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300">
              <strong className="font-mono text-zinc-900 dark:text-zinc-50 mr-1">
                {juriiArticleCount}
              </strong>
              篇珠里依受訪
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300">
              <strong className="font-mono text-zinc-900 dark:text-zinc-50 mr-1">
                {dossier.topics.length}
              </strong>
              大主題去重
            </span>
            {dossier.matrices && dossier.matrices.length > 0 && (
              <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300">
                <strong className="font-mono text-zinc-900 dark:text-zinc-50 mr-1">
                  {dossier.matrices.length}
                </strong>
                組全團對照
              </span>
            )}
          </div>
        </div>
      </header>

      {/* 主題篩選列 */}
      <div className="flex flex-wrap gap-2 mb-6" role="group" aria-label="篩選主題">
        <button
          type="button"
          onClick={() => setActiveTopic('all')}
          className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
            activeTopic === 'all'
              ? 'bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink border-transparent'
              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-brand-yellow/40'
          }`}
        >
          全部主題
        </button>
        {dossier.topics.map((topic) => (
          <button
            key={topic.id}
            type="button"
            onClick={() => setActiveTopic(topic.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
              activeTopic === topic.id
                ? 'bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink border-transparent'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-brand-yellow/40'
            }`}
          >
            {topic.label}
          </button>
        ))}
      </div>

      {/* 去重後的珠里依主題卡片群 */}
      <div className="space-y-8">
        {visibleTopics.map((topic) => (
          <section key={topic.id}>
            <h2 className="text-lg sm:text-xl font-black text-zinc-900 dark:text-zinc-50 pb-2.5 mb-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2.5">
              <span className="w-1 h-5 rounded-full bg-brand-yellow shrink-0" />
              {topic.label}
            </h2>

            <div className="grid md:grid-cols-2 gap-4">
              {topic.cards.map((card, cIdx) => (
                <article
                  key={cIdx}
                  className={`rounded-2xl bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col justify-between gap-4 shadow-xs dark:shadow-none ${
                    card.wide ? 'md:col-span-2' : ''
                  }`}
                >
                  <div>
                    <h3 className="text-base sm:text-[17px] font-extrabold text-zinc-900 dark:text-zinc-100 leading-snug mb-2">
                      {card.title}
                    </h3>
                    <p className="text-[15px] leading-[1.8] text-zinc-700 dark:text-zinc-200">
                      {card.body}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center gap-1.5">
                    {card.sources.map((srcSlug) => {
                      const src = articleBySlug[srcSlug];
                      if (!src) return null;
                      return (
                        <Link
                          key={srcSlug}
                          href={`/articles/${srcSlug}`}
                          className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-yellow/12 text-brand-brown dark:text-brand-yellow border border-brand-yellow/30 hover:bg-brand-yellow/25 transition-colors"
                        >
                          出處：{src.media}
                        </Link>
                      );
                    })}
                    {card.merged && (
                      <span className="ml-auto text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                        {card.merged}
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* 全團跨篇同題對照矩陣 */}
      {activeMatrix && dossier.matrices && dossier.matrices.length > 0 && (
        <section className="mt-10 rounded-2xl bg-zinc-50/90 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <h2 className="text-lg sm:text-xl font-black text-zinc-900 dark:text-zinc-50">
                全團跨篇同題對照
              </h2>
              {activeMatrix.note && (
                <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                  {activeMatrix.note}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="切換對照項目">
              {dossier.matrices.map((matrix) => (
                <button
                  key={matrix.id}
                  type="button"
                  role="tab"
                  aria-selected={matrix.id === activeMatrix.id}
                  onClick={() => setActiveMatrixId(matrix.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    matrix.id === activeMatrix.id
                      ? 'bg-brand-yellow/18 text-brand-brown dark:text-brand-yellow border-brand-yellow/40'
                      : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {matrix.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            {activeMatrix.rows.map((row, idx) => {
              const isHost = row.name === hostName || row.name.startsWith(hostName);
              return (
                <div
                  key={`${row.name}-${idx}`}
                  className={`rounded-xl p-4 border ${
                    isHost
                      ? 'bg-brand-yellow/10 border-brand-yellow/35 dark:border-brand-yellow/30'
                      : 'bg-white dark:bg-zinc-950/80 border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`text-sm font-extrabold ${
                        isHost
                          ? 'text-brand-brown dark:text-brand-yellow'
                          : 'text-zinc-900 dark:text-zinc-100'
                      }`}
                    >
                      {row.name}
                    </span>
                    {row.src && (
                      <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {row.src}
                      </span>
                    )}
                  </div>
                  <p className="text-sm leading-[1.75] text-zinc-700 dark:text-zinc-200">
                    {row.text}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 收錄的原始媒體單篇清單 */}
      {relatedArticles.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-extrabold text-zinc-900 dark:text-zinc-100 mb-4 flex items-center gap-2.5">
            <span className="w-1 h-5 rounded-full bg-brand-ochre/60 shrink-0" />
            本期收錄媒體（{relatedArticles.length} 篇）
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {relatedArticles.map((article) => {
              const featured = isJuriiFeatured(article);
              return (
                <div
                  key={article.url}
                  className={`rounded-xl p-4 border flex flex-col justify-between gap-3 ${
                    featured
                      ? 'bg-white dark:bg-zinc-900/70 border-zinc-200 dark:border-zinc-800'
                      : 'bg-zinc-50/70 dark:bg-zinc-900/40 border-dashed border-zinc-300 dark:border-zinc-700/80 opacity-85'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink">
                        {article.media}
                      </span>
                      <time className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                        {formatArticleDate(article.date)}
                      </time>
                    </div>
                    <h3 className="text-sm font-bold leading-snug text-zinc-900 dark:text-zinc-100">
                      {article.slug ? (
                        <Link
                          href={`/articles/${article.slug}`}
                          className="hover:text-brand-ochre dark:hover:text-brand-yellow"
                        >
                          {article.headline || article.title}
                        </Link>
                      ) : (
                        article.headline || article.title
                      )}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-zinc-100 dark:border-zinc-800">
                    {article.slug ? (
                      <Link
                        href={`/articles/${article.slug}`}
                        className="inline-flex items-center gap-1 font-bold text-brand-ochre dark:text-brand-yellow hover:underline underline-offset-4"
                      >
                        看單篇整理
                        <ArrowRight size={12} />
                      </Link>
                    ) : (
                      <span className="text-zinc-400">無單篇整理</span>
                    )}
                    <div className="flex items-center gap-3">
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        原文
                        <ExternalLink size={11} />
                      </a>
                      <a
                        href={`https://web.archive.org/web/${article.url}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                      >
                        存檔
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
