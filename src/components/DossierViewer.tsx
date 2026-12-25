import Link from 'next/link';
import type { Article, ArticleDossier, DossierMatrix } from '@/lib/articles-types';
import { isJuriiFeatured } from '@/lib/articles-types';
import { ArticleListCard, WorkCover } from './ArticleParts';
import { BackLink, BrowsePage, CARD, GOLD_LINK, MUTED, PageTop, PROSE, RULE, SectionHeading, TAG, Words } from './PageParts';
import PageToc, { TOC_LAYOUT, TOC_TARGET } from './PageToc';
import { Portrait } from './VideoThumb';

interface DossierViewerProps {
  dossier: ArticleDossier;
  articleBySlug: Record<string, Article>;
  relatedArticles: Article[];
  hostName: string;
  portraits: Record<string, string>;
}

const SECTION_CLASS = `min-w-0 not-first:mt-9 md:not-first:mt-11 ${TOC_TARGET}`;

/** 同一題大家怎麼答。珠里依放第一個，照片也大一號 */
function MatrixCard({ matrix, hostName, portraits }: { matrix: DossierMatrix; hostName: string; portraits: Record<string, string> }) {
  const isHost = (name: string) => name.startsWith(hostName);
  const rows = [...matrix.rows.filter(({ name }) => isHost(name)), ...matrix.rows.filter(({ name }) => !isHost(name))];
  return (
    <section className={`mt-3 px-4 pt-4 pb-1 md:px-6 md:pt-5 ${CARD}`}>
      <h3 className="text-item">{matrix.label}</h3>
      {matrix.note && <p className={`text-meta ${MUTED}`}>{matrix.note}</p>}
      <ul className="mt-2 grid grid-cols-1 gap-x-8 lg:grid-cols-2">
        {rows.map((row, index) => {
          const host = isHost(row.name);
          return (
            <li key={`${row.name}-${index}`} className={`grid gap-x-3.5 ${host ? 'grid-cols-[72px_minmax(0,1fr)] items-center pb-3.5 md:grid-cols-[88px_minmax(0,1fr)] md:gap-x-5 lg:col-span-2' : `grid-cols-[56px_minmax(0,1fr)] border-t py-3.5 ${RULE}`}`}>
              <Portrait id={portraits[row.name]} name={row.name} className={`rounded-full ${host ? 'size-18 md:size-22' : 'size-14'}`} />
              <div className="min-w-0">
                <h4 className="text-body font-bold">
                  <span className={host ? TAG : ''}>{row.name}</span>
                  <span className={`ml-2 text-meta font-normal ${MUTED}`}>{row.src}</span>
                </h4>
                <p className="text-body text-zinc-700 dark:text-zinc-300">{row.text}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function DossierViewer({ dossier, articleBySlug, relatedArticles, hostName, portraits }: DossierViewerProps) {
  const matrices = dossier.matrices ?? [];
  const featured = relatedArticles.filter(isJuriiFeatured);
  const others = relatedArticles.filter((article) => !isJuriiFeatured(article));

  const nav = [
    ...dossier.topics.map(({ id, label }) => ({ id, label })),
    ...(matrices.length > 0 ? [{ id: 'matrix', label: '全團同題對照' }] : []),
    ...(relatedArticles.length > 0 ? [{ id: 'sources', label: '收錄的報導' }] : []),
  ];

  return (
    <BrowsePage>
      <BackLink href="/articles">報導・訪談</BackLink>
      <PageTop image={<WorkCover id={dossier.coverId} work={dossier.work} frame="size-full" />}>
        <p className={`flex flex-wrap gap-x-3 text-meta ${MUTED}`}>
          <span className="font-mono tracking-tight tabular-nums">{dossier.period}</span>
          <span>{relatedArticles.length} 家媒體</span>
          <span>{featured.length} 篇珠里依受訪</span>
        </p>
        <h1 className="mt-0.5 text-title">
          <Words parts={dossier.titleParts} />
        </h1>
        <p className="mt-1 text-body text-zinc-700 dark:text-zinc-300">{dossier.subtitle}</p>
      </PageTop>

      <div className={TOC_LAYOUT}>
        <PageToc label="這一頁的內容" items={nav} />

        <div className="min-w-0">
          {dossier.topics.map((topic) => (
            <section key={topic.id} id={topic.id} tabIndex={-1} className={SECTION_CLASS}>
              <SectionHeading>{topic.label}</SectionHeading>
              {/* 第一則整列、標題大一級；剩下兩欄，最後落單的也給整列 */}
              <div className="mt-3 grid grid-cols-1 gap-2.5 md:gap-3 lg:grid-cols-2">
                {topic.cards.map((card, index) => (
                  <article
                    key={card.title}
                    className={`flex flex-col px-4 pt-4 pb-2 md:px-6 md:pt-5 md:pb-2.5 lg:first:col-span-2 lg:last:nth-[even]:col-span-2 ${CARD}`}
                  >
                    <h3 className={index === 0 ? 'text-section' : 'text-item'}>
                      <Words parts={card.titleParts} />
                    </h3>
                    <p className={`mt-1.5 ${PROSE}`}>{card.body}</p>
                    <p className={`mt-auto flex flex-wrap items-center gap-x-2.5 pt-1 text-meta ${MUTED}`}>
                      出處
                      {card.sources.map((slug) =>
                        articleBySlug[slug] ? (
                          <Link key={slug} href={`/articles/${slug}`} className={GOLD_LINK}>
                            {articleBySlug[slug].media}
                          </Link>
                        ) : null,
                      )}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          ))}

          {matrices.length > 0 && (
            <section id="matrix" tabIndex={-1} className={SECTION_CLASS}>
              <SectionHeading>全團同題對照</SectionHeading>
              {matrices.map((matrix) => (
                <MatrixCard key={matrix.id} matrix={matrix} hostName={hostName} portraits={portraits} />
              ))}
            </section>
          )}

          {relatedArticles.length > 0 && (
            <section id="sources" tabIndex={-1} className={SECTION_CLASS}>
              <SectionHeading note={`${relatedArticles.length} 篇`} className="mb-3">
                收錄的報導
              </SectionHeading>
              <ArticleListCard articles={[...featured, ...others]} />
            </section>
          )}
        </div>
      </div>
    </BrowsePage>
  );
}
