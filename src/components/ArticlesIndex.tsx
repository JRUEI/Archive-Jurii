import Link from 'next/link';
import type { ArticleDossier, ArticleGroup, DossierTopic } from '@/lib/articles-types';
import { isJuriiFeatured } from '@/lib/articles-types';
import { ArticleListCard, ArticleRow, DossierButton, WorkCover } from './ArticleParts';
import { BrowsePage, LEAD_IMAGE, LeadCard, MUTED, PROSE, ROW_LINK, SectionHeading, SideHeading } from './PageParts';

/** 總整裡的幾個主題，底下每一則都連到那個主題 */
function Topics({ dossier, topics }: { dossier: ArticleDossier; topics: DossierTopic[] }) {
  return topics.map((topic) => (
    <div key={topic.id} className="not-first:mt-5">
      <SideHeading>{topic.label}</SideHeading>
      <ul className="-mx-1.5">
        {topic.cards.map((card) => (
          <li key={card.title}>
            <Link href={`/articles/topics/${dossier.slug}#${topic.id}`} className={`${ROW_LINK} py-1.5`}>
              {card.title}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  ));
}

export default function ArticlesIndex({ groups }: { groups: ArticleGroup[] }) {
  return (
    <BrowsePage>
      <header>
        <h1 className="text-title">報導・訪談</h1>
        <p className={`mt-2 max-w-[42em] ${PROSE}`}>
          中文整理為本站自行歸納的重點，完整全文與寫真請見各媒體原文；原文若下架可改開「存檔」。
        </p>
      </header>

      {groups.map(({ key, work, articles, dossier }) => {
        const featured = articles.filter(isJuriiFeatured);
        const others = articles.filter((article) => !isJuriiFeatured(article));
        const half = Math.ceil((dossier?.topics.length ?? 0) / 2);
        return (
          <section key={key} aria-label={work} className="mt-9 md:mt-11">
            <SectionHeading note={`${articles.length} 篇`} className="mb-3">
              {work}
            </SectionHeading>
            {dossier && (
              <LeadCard
                image={<WorkCover id={dossier.coverId} work={work} frame={`max-md:aspect-2/1 md:aspect-video ${LEAD_IMAGE}`} />}
                left={<Topics dossier={dossier} topics={dossier.topics.slice(0, half)} />}
                right={<Topics dossier={dossier} topics={dossier.topics.slice(half)} />}
              >
                <p className={`mt-3 flex flex-wrap gap-x-3 text-meta md:mt-3.5 md:justify-center ${MUTED}`}>
                  <span>{articles.length} 家媒體</span>
                  <span>{featured.length} 篇珠里依受訪</span>
                </p>
                <h3 className="mt-1 text-section">專訪總整</h3>
                <p className="mt-1 text-body text-balance break-keep text-zinc-700 dark:text-zinc-300">
                  珠里依在各家說的話，
                  <wbr />
                  照主題合在一起、附出處
                </p>
                <DossierButton slug={dossier.slug} className="mt-3.5 max-md:w-full" />
              </LeadCard>
            )}
            {featured.map((article) => (
              <ArticleRow key={article.url} article={article} />
            ))}
            {others.length > 0 && (
              <>
                <h3 className="mt-9 mb-3 flex flex-wrap items-baseline gap-x-2.5 text-item md:mt-11">
                  同作品的團體報導
                  <span className={`text-meta font-normal ${MUTED}`}>珠里依沒有受訪</span>
                </h3>
                <ArticleListCard articles={others} />
              </>
            )}
          </section>
        );
      })}
    </BrowsePage>
  );
}
