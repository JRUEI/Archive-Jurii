'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { Article, ArticleDossier } from '@/lib/articles-types';
import { isJuriiFeatured } from '@/lib/articles-types';
import { useCurrentSection } from '@/lib/use-current-section';
import { ArticleRow, BackToArticles } from './ArticleParts';
import { BrowsePage, chipClass, MUTED, PROSE, RULE, SectionHeading, TAG } from './PageParts';

interface DossierViewerProps {
  dossier: ArticleDossier;
  articleBySlug: Record<string, Article>;
  relatedArticles: Article[];
  hostName: string;
}

/** 站頂之外，手機還要讓開黏在站頂底下的主題列（52px） */
const SECTION_CLASS = 'min-w-0 scroll-mt-[calc(var(--header-h)+4.5rem)] md:scroll-mt-[calc(var(--header-h)+var(--space-300))]';

export default function DossierViewer({ dossier, articleBySlug, relatedArticles, hostName }: DossierViewerProps) {
  const matrices = dossier.matrices ?? [];
  const [matrixId, setMatrixId] = useState(matrices[0]?.id);
  const matrix = matrices.find((item) => item.id === matrixId) ?? matrices[0];

  const featured = relatedArticles.filter(isJuriiFeatured);
  const others = relatedArticles.filter((article) => !isJuriiFeatured(article));

  const nav = [
    ...dossier.topics.map(({ id, label }) => ({ id, label })),
    ...(matrix ? [{ id: 'matrix', label: '全團同題對照' }] : []),
    ...(relatedArticles.length > 0 ? [{ id: 'sources', label: '收錄的報導' }] : []),
  ];
  const current = useCurrentSection(nav.map(({ id }) => id));

  // 手機主題列是橫的：讀到哪一段，就把那一顆帶進視線。只動這一列自己的捲軸
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = navRef.current;
    const link = bar?.querySelector<HTMLElement>('[aria-current]');
    if (bar && link) bar.scrollLeft = link.offsetLeft - (bar.clientWidth - link.offsetWidth) / 2;
  }, [current]);

  return (
    <BrowsePage>
      <BackToArticles />
      <h1 className="text-title">{dossier.title}</h1>
      <p className={`mt-2 max-w-[40em] ${PROSE}`}>{dossier.subtitle}</p>
      <p className={`mt-3 flex flex-wrap gap-x-4 gap-y-1 text-meta ${MUTED}`}>
        <span className={`font-mono font-bold tabular-nums ${TAG}`}>{dossier.period}</span>
        <span>{relatedArticles.length} 家媒體</span>
        <span>{featured.length} 篇珠里依受訪</span>
      </p>

      <div className="mt-6 grid grid-cols-1 gap-6 md:mt-10 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-10 lg:grid-cols-[12.5rem_minmax(0,1fr)] lg:gap-14">
        <nav
          ref={navRef}
          aria-label="主題"
          className={`sticky top-(--header-h) z-20 -mx-4 flex overflow-x-auto border-b bg-background px-4 py-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 md:top-[calc(var(--header-h)+var(--space-300))] md:mx-0 md:-ml-3 md:grid md:gap-0.5 md:self-start md:overflow-visible md:border-0 md:p-0 ${RULE}`}
        >
          {nav.map(({ id, label }, index) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={index === current ? 'true' : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center rounded-[10px] px-3 text-meta whitespace-nowrap transition-colors hover:bg-brand-yellow/14 focus-visible:-outline-offset-2 aria-[current]:bg-brand-yellow/14 aria-[current]:text-brand-brown dark:aria-[current]:text-brand-yellow md:text-body md:whitespace-normal ${MUTED}`}
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="grid min-w-0 grid-cols-1 gap-12 md:gap-14">
          {dossier.topics.map((topic) => (
            <section key={topic.id} id={topic.id} className={SECTION_CLASS}>
              <SectionHeading>{topic.label}</SectionHeading>
              <div className="mt-4 grid grid-cols-1 gap-x-12 lg:grid-cols-2">
                {topic.cards.map((card) => (
                  <article key={card.title} className={`border-t pt-5 pb-4 ${RULE} ${card.wide ? 'lg:col-span-2' : ''}`}>
                    <h3 className="text-item">{card.title}</h3>
                    <p className={`mt-2 ${PROSE}`}>{card.body}</p>
                    <p className={`flex flex-wrap items-center gap-x-3 text-meta ${MUTED}`}>
                      出處
                      {card.sources.map((slug) =>
                        articleBySlug[slug] ? (
                          <Link
                            key={slug}
                            href={`/articles/${slug}`}
                            className="inline-flex min-h-11 items-center text-zinc-700 underline decoration-zinc-300 underline-offset-4 hover:text-foreground dark:text-zinc-300 dark:decoration-zinc-700"
                          >
                            {articleBySlug[slug].media}
                          </Link>
                        ) : null,
                      )}
                      {card.merged && <span>（{card.merged}）</span>}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          ))}

          {matrix && (
            <section id="matrix" className={SECTION_CLASS}>
              <SectionHeading>全團同題對照</SectionHeading>
              <div className="mt-2 -ml-3.5 flex flex-wrap" role="group" aria-label="切換題目">
                {matrices.map((item) => (
                  <button key={item.id} type="button" aria-pressed={item === matrix} onClick={() => setMatrixId(item.id)} className={chipClass(item === matrix)}>
                    {item.label}
                  </button>
                ))}
              </div>
              {matrix.note && <p className={`mt-1 mb-2 text-meta ${MUTED}`}>{matrix.note}</p>}
              {matrix.rows.map((row, index) => {
                const isHost = row.name.startsWith(hostName);
                return (
                  <div
                    key={`${row.name}-${index}`}
                    className={`grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 py-4 lg:grid-cols-[9rem_minmax(0,1fr)_7.5rem] lg:gap-x-8 ${
                      isHost ? '-mx-4 rounded-xl bg-brand-yellow/8 px-4' : `border-b ${RULE}`
                    }`}
                  >
                    <h3 className="text-body font-bold">{row.name}</h3>
                    <p className={`max-lg:order-last max-lg:col-span-2 ${PROSE}`}>{row.text}</p>
                    <span className={`text-right text-meta ${MUTED}`}>{row.src}</span>
                  </div>
                );
              })}
            </section>
          )}

          {relatedArticles.length > 0 && (
            <section id="sources" className={SECTION_CLASS}>
              <SectionHeading note={`${relatedArticles.length} 篇`}>收錄的報導</SectionHeading>
              <div className="mt-2">
                {[...featured, ...others].map((article) => (
                  <ArticleRow key={article.url} article={article} lite />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </BrowsePage>
  );
}
