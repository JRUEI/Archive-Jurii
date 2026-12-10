'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Layers,
  MessageSquareQuote,
  Sparkles,
} from 'lucide-react';
import type {
  Article,
  ArticleDossier,
  ParsedArticleContent,
} from '@/lib/articles-types';
import { formatArticleDate, isJuriiFeatured } from '@/lib/articles-types';

interface ArticleDetailClientProps {
  article: Article;
  parsed: ParsedArticleContent;
  dossier: ArticleDossier | null;
  hostName: string;
}

function renderInlineStrong(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={idx} className="font-bold text-zinc-900 dark:text-zinc-50">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}

export default function ArticleDetailClient({
  article,
  parsed,
  dossier,
  hostName,
}: ArticleDetailClientProps) {
  const [juriiOnly, setJuriiOnly] = useState(false);

  const featured = isJuriiFeatured(article);
  const hasJuriiSection = parsed.sections.some((s) => s.isJurii);
  const secondaryCount = parsed.sections.filter((s) => !s.isJurii).length;
  const canToggleJuriiOnly = featured && hasJuriiSection && secondaryCount > 0;

  const visibleSections =
    canToggleJuriiOnly && juriiOnly
      ? parsed.sections.filter((s) => s.isJurii)
      : parsed.sections;

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* 頂部導覽列 */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <Link
          href="/articles"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-500 dark:text-zinc-400 hover:text-brand-ochre dark:hover:text-brand-yellow transition-colors"
        >
          <ArrowLeft size={15} />
          報導・訪談
        </Link>

        {dossier && (
          <Link
            href={`/articles/topics/${dossier.slug}`}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-brand-yellow/15 text-brand-brown dark:text-brand-yellow border border-brand-yellow/30 hover:bg-brand-yellow/25 transition-colors"
          >
            <Layers size={12} />
            看本期跨篇總整
            <ArrowRight size={12} />
          </Link>
        )}
      </div>

      {/* 報導資訊卡（Meta Brief） */}
      <header className="rounded-2xl bg-zinc-50/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink">
              {article.media}
            </span>
            {article.work && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                {article.work}
              </span>
            )}
            {featured ? (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-yellow/15 text-brand-brown dark:text-brand-yellow border border-brand-yellow/30">
                珠里依受訪
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border border-dashed border-zinc-300 dark:border-zinc-700">
                珠里依未出場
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

        <h1 className="text-2xl sm:text-3xl font-black leading-snug text-zinc-900 dark:text-zinc-50">
          {article.headline || article.title}
        </h1>

        {article.headline && (
          <p className="mt-2 text-xs sm:text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            {article.title}
          </p>
        )}

        <dl className="mt-5 pt-4 border-t border-zinc-200/80 dark:border-zinc-800 grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1.5">
              受訪陣容{article.groupNote ? `（${article.groupNote}）` : ''}
            </dt>
            <dd>
              {article.members && article.members.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {article.members.map((member) => {
                    const isHost = member === hostName;
                    return (
                      <span
                        key={member}
                        className={`px-2 py-0.5 rounded-md text-xs ${
                          isHost
                            ? 'bg-brand-yellow/15 text-brand-brown dark:text-brand-yellow border border-brand-yellow/35 font-bold'
                            : 'bg-white dark:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-700/60 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {member}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {renderInlineStrong(parsed.intro)}
                </p>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1.5">
              採訪與原文
            </dt>
            <dd className="space-y-2">
              {article.interviewer && (
                <div className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
                  採訪：{article.interviewer}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <a
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-brand-ochre dark:text-brand-yellow hover:underline underline-offset-4"
                >
                  讀原文
                  <ExternalLink size={13} />
                </a>
                <a
                  href={`https://web.archive.org/web/${article.url}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:underline underline-offset-4"
                >
                  Wayback 存檔
                </a>
              </div>
            </dd>
          </div>
        </dl>
      </header>

      {/* 未出場提醒（僅在非珠里依受訪篇顯示） */}
      {!featured && (
        <div className="mb-6 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-900/50 px-4 py-3 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
          本篇為團體作品參考整理，<strong>{hostName}未出場</strong>；收錄作為同張作品的背景脈絡。
        </div>
      )}

      {/* 30 秒重點速覽（TL;DR） */}
      {article.tldr && article.tldr.length > 0 && (
        <section className="mb-7 rounded-2xl bg-brand-yellow/8 dark:bg-brand-yellow/10 border border-brand-yellow/30 dark:border-brand-yellow/25 p-5">
          <h2 className="text-xs font-black tracking-wider text-brand-brown dark:text-brand-yellow flex items-center gap-1.5 mb-3">
            <Sparkles size={14} />
            30 秒重點速覽
          </h2>
          <ul className="space-y-2.5">
            {article.tldr.map((point, idx) => (
              <li
                key={idx}
                className="relative pl-4 text-[15px] sm:text-[15.5px] leading-[1.75] text-zinc-800 dark:text-zinc-100"
              >
                <span className="absolute left-0 top-[11px] w-1.5 h-1.5 rounded-full bg-brand-yellow" />
                {point}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 只看珠里依 / 完整整理切換列 */}
      {canToggleJuriiOnly && (
        <div className="mb-7 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 px-4 py-3">
          <span className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
            {juriiOnly
              ? `已隱藏 ${secondaryCount} 個其他成員與作品背景章節`
              : `顯示完整整理（共 ${parsed.sections.length} 個章節）`}
          </span>
          <div
            className="inline-flex p-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-bold"
            role="group"
            aria-label="閱讀範圍切換"
          >
            <button
              type="button"
              onClick={() => setJuriiOnly(false)}
              className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                !juriiOnly
                  ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              完整整理
            </button>
            <button
              type="button"
              onClick={() => setJuriiOnly(true)}
              className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                juriiOnly
                  ? 'bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              只看珠里依
            </button>
          </div>
        </div>
      )}

      {/* 各章節內容：左標右文卡片＋成員同題對照列 */}
      <div className="space-y-10">
        {visibleSections.map((section) => (
          <section key={section.id} id={section.id}>
            <h2 className="text-xl font-black text-zinc-900 dark:text-zinc-50 pb-2.5 mb-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2.5">
              <span
                className={`w-1 h-5 rounded-full shrink-0 ${
                  section.isJurii ? 'bg-brand-yellow' : 'bg-brand-ochre/60'
                }`}
              />
              {section.title}
            </h2>

            <div className="space-y-5">
              {section.groups.map((group, gIdx) => (
                <div key={gIdx}>
                  {group.title && (
                    <h3 className="text-xs font-extrabold tracking-widest text-zinc-500 dark:text-zinc-400 mb-3">
                      {group.title}
                    </h3>
                  )}

                  <div className={group.isRoster ? 'space-y-2.5' : 'space-y-3'}>
                    {group.blocks.map((block, bIdx) => {
                      if (block.type === 'paragraph') {
                        return (
                          <p
                            key={bIdx}
                            className="text-[15px] sm:text-base leading-[1.8] text-zinc-600 dark:text-zinc-300"
                          >
                            {renderInlineStrong(block.text)}
                          </p>
                        );
                      }

                      if (block.type === 'bullet') {
                        return (
                          <div
                            key={bIdx}
                            className="rounded-xl bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 px-4 py-3.5 text-[15.5px] sm:text-base leading-[1.8] text-zinc-700 dark:text-zinc-200 flex items-start gap-3"
                          >
                            <span className="mt-[11px] w-1.5 h-1.5 rounded-full bg-brand-yellow shrink-0" />
                            <span>{renderInlineStrong(block.text)}</span>
                          </div>
                        );
                      }

                      // 成員同題對照列（Roster）
                      if (group.isRoster) {
                        return (
                          <div
                            key={bIdx}
                            className={`rounded-xl px-4 py-3.5 border grid sm:grid-cols-[7.5rem_1fr] gap-1 sm:gap-4 items-baseline ${
                              block.isHost
                                ? 'bg-brand-yellow/10 border-brand-yellow/35 dark:border-brand-yellow/30'
                                : 'bg-white dark:bg-zinc-900/70 border-zinc-200 dark:border-zinc-800'
                            }`}
                          >
                            <div
                              className={`text-sm font-extrabold leading-snug ${
                                block.isHost
                                  ? 'text-brand-brown dark:text-brand-yellow'
                                  : 'text-zinc-900 dark:text-zinc-100'
                              }`}
                            >
                              {block.key}
                            </div>
                            <div className="text-[15px] sm:text-[15.5px] leading-[1.78] text-zinc-700 dark:text-zinc-200">
                              {renderInlineStrong(block.value)}
                            </div>
                          </div>
                        );
                      }

                      // 一般主題重點：左標右文卡片（對齊 TextMode.tsx）
                      return (
                        <div
                          key={bIdx}
                          className="rounded-2xl bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 px-5 py-4 grid md:grid-cols-[9.5rem_1fr] gap-1.5 md:gap-6 items-baseline shadow-xs dark:shadow-none"
                        >
                          <div className="text-sm sm:text-[15px] font-bold text-brand-ochre dark:text-brand-yellow leading-snug">
                            {block.key}
                          </div>
                          <div className="text-[15.5px] sm:text-base leading-[1.8] text-zinc-700 dark:text-zinc-200">
                            {renderInlineStrong(block.value)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* 其他成員提到她：獨立引用條 */}
            {section.mentions.length > 0 && (
              <div className="mt-5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/90 border border-brand-yellow/30 border-l-4 border-l-brand-ochre p-4 sm:p-5">
                <div className="text-xs font-extrabold text-brand-ochre dark:text-brand-yellow flex items-center gap-1.5 mb-2.5">
                  <MessageSquareQuote size={14} />
                  其他成員提到珠里依（{section.mentions.length} 則）
                </div>
                <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800">
                  {section.mentions.map((mention, mIdx) => (
                    <p
                      key={mIdx}
                      className="py-2 first:pt-0 last:pb-0 text-[15px] sm:text-[15.5px] leading-[1.8] text-zinc-700 dark:text-zinc-200"
                    >
                      {renderInlineStrong(mention)}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </section>
        ))}
      </div>

      {/* 只看珠里依模式時的底部展開提示 */}
      {canToggleJuriiOnly && juriiOnly && (
        <div className="mt-8 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-center text-sm text-zinc-500 dark:text-zinc-400">
          已隱藏 {secondaryCount} 個他團員與背景章節。
          <button
            type="button"
            onClick={() => setJuriiOnly(false)}
            className="ml-2 font-bold text-brand-ochre dark:text-brand-yellow hover:underline underline-offset-4 cursor-pointer"
          >
            顯示完整整理 →
          </button>
        </div>
      )}

      {/* 頁尾免責與導覽 */}
      <footer className="mt-10 pt-5 border-t border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
          ※ 本頁為本站用中文整理的重點摘要，非全文翻譯；完整訪談內容與照片請閱讀原文。
        </p>
        <div className="flex items-center gap-4 text-xs font-bold shrink-0">
          <Link
            href="/articles"
            className="text-zinc-600 dark:text-zinc-400 hover:text-brand-ochre dark:hover:text-brand-yellow"
          >
            ← 回到列表
          </Link>
          {dossier && (
            <Link
              href={`/articles/topics/${dossier.slug}`}
              className="text-brand-ochre dark:text-brand-yellow hover:underline underline-offset-4"
            >
              本期跨篇總整 →
            </Link>
          )}
        </div>
      </footer>
    </article>
  );
}
