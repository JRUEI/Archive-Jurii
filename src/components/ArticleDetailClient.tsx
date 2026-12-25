'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { Article, ArticleDossier, ParsedArticleBlock, ParsedArticleContent } from '@/lib/articles-types';
import { formatArticleDate, isJuriiFeatured } from '@/lib/articles-types';
import { BackToArticles, DossierCallout } from './ArticleParts';
import { chipClass, MUTED, PROSE, READING_PAGE, RULE, SectionHeading, TAG, TEXT_BUTTON, TINT } from './PageParts';

interface ArticleDetailClientProps {
  article: Article;
  parsed: ParsedArticleContent;
  dossier: ArticleDossier | null;
  hostName: string;
}

/** 一條重點：左邊是誰或哪個話題，右邊是內容，中間用細線分開。珠里依那一列的名字用金色 */
function Point({ block }: { block: ParsedArticleBlock }) {
  if (block.type !== 'kv') {
    return <p className={`border-b py-4 ${RULE} ${PROSE}`}>{renderInlineStrong(block.text)}</p>;
  }
  return (
    <div className={`grid grid-cols-1 gap-x-8 gap-y-1 border-b py-4 md:grid-cols-[11rem_minmax(0,1fr)] md:items-baseline ${RULE}`}>
      <div className={`text-body font-bold ${block.isHost ? TAG : ''}`}>{block.key}</div>
      <div className={PROSE}>{renderInlineStrong(block.value)}</div>
    </div>
  );
}

function renderInlineStrong(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={idx} className="font-bold text-foreground">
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
    <article className={`${READING_PAGE} pt-8 pb-16 md:pt-(--space-500) md:pb-20`}>
      <BackToArticles />
      <h1 className="text-title">{article.headline || article.title}</h1>
      {article.headline && <p className={`mt-2 text-meta ${MUTED}`}>{article.title}</p>}

      <div className={`mt-1 flex flex-wrap items-center gap-x-4 text-meta ${MUTED}`}>
        <span className={`inline-flex min-h-11 items-center font-bold ${TAG}`}>{article.media}</span>
        <time dateTime={article.date} className="font-mono tabular-nums">
          {formatArticleDate(article.date)}
        </time>
        {article.interviewer && <span>採訪：{article.interviewer}</span>}
        <span className="-ml-3 inline-flex whitespace-nowrap">
          <a href={article.url} target="_blank" rel="noopener noreferrer" className={TEXT_BUTTON}>
            讀原文
            <ArrowUpRight size={16} aria-hidden="true" className="shrink-0" />
          </a>
          <a href={`https://web.archive.org/web/${article.url}`} target="_blank" rel="noopener noreferrer" className={`${TEXT_BUTTON} font-normal`}>
            存檔
          </a>
        </span>
      </div>

      {article.members && article.members.length > 0 ? (
        <p className={`mt-1 text-meta leading-reading ${MUTED}`}>
          受訪{article.groupNote ? `（${article.groupNote}）` : ''}　
          {article.members.map((member, index) => (
            // 名字不從中間斷開，頓號跟著前面的名字走
            <span key={member} className="inline-block">
              <span className={member === hostName ? `font-bold ${TAG}` : ''}>{member}</span>
              {index < (article.members?.length ?? 0) - 1 && '、'}
            </span>
          ))}
        </p>
      ) : (
        parsed.intro && <p className={`mt-1 ${PROSE}`}>{renderInlineStrong(parsed.intro)}</p>
      )}

      {!featured && (
        <p className={`mt-4 ${PROSE}`}>
          這一篇<strong className="text-foreground">{hostName}沒有受訪</strong>，收錄作為同張作品的背景脈絡。
        </p>
      )}

      {article.tldr && article.tldr.length > 0 && (
        <section className={`mt-6 p-5 md:px-6 ${TINT}`}>
          <h2 className="text-item">30 秒重點速覽</h2>
          <ul className="mt-2 grid list-disc gap-2 pl-5 marker:text-brand-yellow">
            {article.tldr.map((point) => (
              <li key={point} className={PROSE}>
                {point}
              </li>
            ))}
          </ul>
        </section>
      )}

      {canToggleJuriiOnly && (
        <div className="mt-8 -mb-4 -ml-3.5 flex flex-wrap items-center gap-x-1" role="group" aria-label="閱讀範圍">
          <button type="button" aria-pressed={!juriiOnly} onClick={() => setJuriiOnly(false)} className={chipClass(!juriiOnly)}>
            完整整理
          </button>
          <button type="button" aria-pressed={juriiOnly} onClick={() => setJuriiOnly(true)} className={chipClass(juriiOnly)}>
            只看珠里依
          </button>
          <span role="status" className={`ml-3.5 text-meta ${MUTED}`}>
            {juriiOnly && `先收起 ${secondaryCount} 個其他章節`}
          </span>
        </div>
      )}

      <div className="mt-10 grid grid-cols-1 gap-12 md:gap-14">
        {visibleSections.map((section) => (
          <section key={section.id} id={section.id} className="min-w-0 scroll-mt-[calc(var(--header-h)+var(--space-300))]">
            <SectionHeading>{section.title}</SectionHeading>
            {section.groups.map((group, index) => (
              <div key={index} className={group.title ? 'mt-8' : 'mt-2'}>
                {group.title && <h3 className="text-item">{group.title}</h3>}
                {group.blocks.map((block, blockIndex) => (
                  <Point key={blockIndex} block={block} />
                ))}
              </div>
            ))}
            {section.mentions.length > 0 && (
              <div className={`mt-6 grid gap-3 p-5 md:px-6 ${TINT}`}>
                <h3 className="text-item">其他成員提到她</h3>
                {section.mentions.map((mention) => (
                  <p key={mention} className={PROSE}>
                    {renderInlineStrong(mention)}
                  </p>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>

      {/* 讀到底才發現少了幾章，這裡就能展開，不用捲回最上面 */}
      {canToggleJuriiOnly && juriiOnly && (
        <button type="button" onClick={() => setJuriiOnly(false)} className={`${TEXT_BUTTON} mt-6 -ml-3`}>
          顯示另外 {secondaryCount} 個章節
        </button>
      )}

      <footer className="mt-12 md:mt-14">
        {dossier && <DossierCallout dossier={dossier} note="各家媒體的說法，依主題放在一起看。" />}
        <p className={`mt-6 text-meta leading-reading ${MUTED}`}>
          ※ 本頁為本站用中文整理的重點摘要，非全文翻譯；完整訪談內容與照片請閱讀原文。
        </p>
      </footer>
    </article>
  );
}
