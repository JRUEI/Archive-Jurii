'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { Article, ArticleDossier, ParsedArticleBlock, ParsedArticleContent, ParsedArticleSection } from '@/lib/articles-types';
import { formatArticleDate, isJuriiFeatured } from '@/lib/articles-types';
import { archiveUrl, DossierCallout, WorkCover } from './ArticleParts';
import { BackLink, BrowsePage, CARD, chipClass, MUTED, OUTLINE_BUTTON, PageTop, PROSE, RULE, SectionHeading, TAG, TEXT_BUTTON, Words } from './PageParts';
import PageToc, { TOC_LAYOUT, TOC_TARGET } from './PageToc';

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
      <strong key={idx} className="font-bold text-foreground">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}

/** 珠里依卡片裡的一列：左邊話題，右邊內容。沒有話題的就整列都是內容 */
function CardRow({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className={`gap-x-6 border-b py-3.5 last:border-b-0 ${label ? 'min-[68.75rem]:grid min-[68.75rem]:grid-cols-[200px_minmax(0,1fr)]' : ''} ${RULE}`}>
      {label && <h4 className="text-body leading-reading font-bold">{label}</h4>}
      <div className={`grid gap-1.5 ${PROSE}`}>{children}</div>
    </div>
  );
}

/** 珠里依說了什麼，全頁最重要的一段，放進卡片 */
function JuriiSection({ section }: { section: ParsedArticleSection }) {
  return (
    <div className={`mt-3 px-4 pt-1 pb-2 md:px-7 md:pb-3 ${CARD}`}>
      {section.groups.map((group, index) => (
        <div key={index}>
          {group.title && <h3 className="pt-5 text-item">{group.title}</h3>}
          {group.blocks.map((block, blockIndex) => (
            <CardRow key={blockIndex} label={block.type === 'kv' ? block.key : undefined}>
              <p>{renderInlineStrong(block.type === 'kv' ? block.value : block.text)}</p>
            </CardRow>
          ))}
        </div>
      ))}
      {section.mentions.length > 0 && (
        <div className={`border-t ${RULE}`}>
          <CardRow label="其他成員提到她">
            {section.mentions.map((mention) => (
              <p key={mention}>{renderInlineStrong(mention)}</p>
            ))}
          </CardRow>
        </div>
      )}
    </div>
  );
}

/** 其他章節：一條一列，名字或話題用粗體接在內容前面 */
function Item({ block }: { block: ParsedArticleBlock }) {
  if (block.type === 'paragraph') return <p className={`mt-2 ${PROSE}`}>{renderInlineStrong(block.text)}</p>;
  return (
    <p className={`border-b py-3.5 ${RULE} ${PROSE}`}>
      {block.type === 'kv' ? (
        <>
          <b className={block.isHost ? TAG : 'text-foreground'}>{block.key}</b>：{renderInlineStrong(block.value)}
        </>
      ) : (
        renderInlineStrong(block.text)
      )}
    </p>
  );
}

/** 誰採訪、誰受訪。桌機在目錄底下，手機接在重點後面 */
function Facts({ article, hostName }: { article: Article; hostName: string }) {
  const members = article.members ?? [];
  const note = article.groupNote?.split('｜').at(-1);
  return (
    <dl className="mt-3.5 text-meta">
      {article.interviewer && (
        <>
          <dt className={MUTED}>採訪</dt>
          <dd className="mb-3.5">{article.interviewer}</dd>
        </>
      )}
      {members.length > 0 && (
        <>
          <dt className={MUTED}>受訪</dt>
          <dd>
            {members.map((member, index) => (
              // 名字不從中間斷開，頓號跟著前面的名字走
              <span key={member} className="inline-block">
                <span className={member === hostName ? `font-bold ${TAG}` : ''}>{member}</span>
                {index < members.length - 1 && '、'}
              </span>
            ))}
          </dd>
          {note && <dd className={MUTED}>{note}</dd>}
        </>
      )}
    </dl>
  );
}

export default function ArticleDetailClient({ article, parsed, dossier, hostName }: ArticleDetailClientProps) {
  const [juriiOnly, setJuriiOnly] = useState(false);

  const featured = isJuriiFeatured(article);
  const hasJuriiSection = parsed.sections.some((s) => s.isJurii);
  const secondaryCount = parsed.sections.filter((s) => !s.isJurii).length;
  const canToggleJuriiOnly = featured && hasJuriiSection && secondaryCount > 0;
  const visibleSections = canToggleJuriiOnly && juriiOnly ? parsed.sections.filter((s) => s.isJurii) : parsed.sections;
  const facts = <Facts article={article} hostName={hostName} />;

  return (
    <BrowsePage>
      <article>
        <BackLink href="/articles">報導・訪談</BackLink>
        <PageTop image={<WorkCover id={article.coverId} work={article.work} frame="size-full" />}>
          <p className={`flex flex-wrap items-center gap-x-3 text-meta ${MUTED}`}>
            <span className={`font-bold ${TAG}`}>{article.media}</span>
            <time dateTime={article.date} className="font-mono tracking-tight tabular-nums">
              {formatArticleDate(article.date)}
            </time>
            <span>{article.type}</span>
          </p>
          <h1 className="mt-0.5 text-title">
            <Words parts={article.titleParts} />
          </h1>
          {article.headline && (
            <p lang="ja" className={`mt-1.5 text-meta ${MUTED}`}>
              {article.title}
            </p>
          )}
          <p className="mt-3 flex flex-wrap gap-2">
            <a href={article.url} target="_blank" rel="noopener noreferrer" className={OUTLINE_BUTTON}>
              讀原文
              <ArrowUpRight size={14} aria-hidden="true" className="shrink-0" />
            </a>
            <a href={archiveUrl(article)} target="_blank" rel="noopener noreferrer" className={OUTLINE_BUTTON}>
              存檔
            </a>
          </p>
        </PageTop>

        <div className={TOC_LAYOUT}>
          <PageToc label="這一篇的內容" items={visibleSections.map(({ id, title }) => ({ id, label: title }))}>
            {facts}
          </PageToc>

          <div className="min-w-0">
            {!article.members?.length && parsed.intro && <p className={`mb-4 ${PROSE}`}>{renderInlineStrong(parsed.intro)}</p>}
            {!featured && (
              <p className={`mb-4 ${PROSE}`}>
                這一篇<strong className="text-foreground">{hostName}沒有受訪</strong>，收錄作為同張作品的背景脈絡。
              </p>
            )}

            {article.tldr && article.tldr.length > 0 && (
              <section className={`p-4 md:px-7 md:pt-5 md:pb-6 ${CARD}`}>
                <h2 className="text-item">30 秒重點</h2>
                <ul className="mt-3 grid grid-cols-1 gap-3 min-[68.75rem]:auto-cols-fr min-[68.75rem]:grid-flow-col min-[68.75rem]:grid-cols-none min-[68.75rem]:gap-7">
                  {article.tldr.map((point) => (
                    <li
                      key={point}
                      className={"border-l-[3px] border-brand-yellow pl-3 text-body leading-reading min-[68.75rem]:border-l min-[68.75rem]:border-zinc-200 min-[68.75rem]:pl-7 min-[68.75rem]:first:border-l-0 min-[68.75rem]:first:pl-0 dark:min-[68.75rem]:border-zinc-800"}
                    >
                      {point}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div className="md:hidden">{facts}</div>

            {canToggleJuriiOnly && (
              <div className="mt-5 -ml-3.5 flex flex-wrap items-center gap-x-0.5" role="group" aria-label="閱讀範圍">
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

            {visibleSections.map((section, order) => (
              <section key={section.id} id={section.id} tabIndex={-1} className={`min-w-0 ${order === 0 && canToggleJuriiOnly ? 'mt-3' : 'mt-8 md:mt-10'} ${TOC_TARGET}`}>
                <SectionHeading>{section.title}</SectionHeading>
                {section.isJurii ? (
                  <JuriiSection section={section} />
                ) : (
                  section.groups.map((group, index) => (
                    <div key={index}>
                      {group.title && <h3 className="mt-6 text-item">{group.title}</h3>}
                      {group.blocks.map((block, blockIndex) => (
                        <Item key={blockIndex} block={block} />
                      ))}
                    </div>
                  ))
                )}
                {!section.isJurii &&
                  section.mentions.map((mention) => (
                    <p key={mention} className={`border-b py-3.5 ${RULE} ${PROSE}`}>
                      <b className="text-foreground">其他成員提到她</b>：{renderInlineStrong(mention)}
                    </p>
                  ))}
              </section>
            ))}

            {/* 讀到底才發現少了幾章，這裡就能展開，不用捲回最上面 */}
            {canToggleJuriiOnly && juriiOnly && (
              <button type="button" onClick={() => setJuriiOnly(false)} className={`${TEXT_BUTTON} mt-4 -ml-3`}>
                顯示另外 {secondaryCount} 個章節
              </button>
            )}

            <footer className="mt-10">
              {dossier && <DossierCallout dossier={dossier} />}
              <p className={`mt-6 text-meta leading-reading ${MUTED}`}>
                ※ 本頁為本站用中文整理的重點摘要，非全文翻譯；完整訪談內容與照片請閱讀原文。
              </p>
            </footer>
          </div>
        </div>
      </article>
    </BrowsePage>
  );
}
