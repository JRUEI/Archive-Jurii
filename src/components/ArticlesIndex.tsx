import Link from 'next/link';
import type { ArticleGroup } from '@/lib/articles-types';
import { isJuriiFeatured } from '@/lib/articles-types';
import { ArticleRow, DossierCallout } from './ArticleParts';
import { BrowsePage, MUTED, PROSE, SectionHeading, TAG_ON_TINT } from './PageParts';

export default function ArticlesIndex({ groups }: { groups: ArticleGroup[] }) {
  return (
    <BrowsePage>
      <header className="mb-8 md:mb-(--space-500)">
        <h1 className="text-title">報導・訪談</h1>
        <p className={`mt-2 max-w-[40em] ${PROSE}`}>
          中文整理為本站自行歸納的重點，完整全文與寫真請見各媒體原文；原文若下架可改開「存檔」。
        </p>
      </header>

      <div className="flex flex-col gap-12 md:gap-(--space-800)">
        {groups.map(({ key, work, articles, dossier }) => {
          const featured = articles.filter(isJuriiFeatured);
          const others = articles.filter((article) => !isJuriiFeatured(article));
          return (
            <section key={key} aria-label={work}>
              <SectionHeading note={`${articles.length} 篇`}>{work}</SectionHeading>
              {dossier && (
                <div className="mt-4 mb-2">
                  <DossierCallout dossier={dossier} note={dossier.subtitle}>
                    <ul className="mt-2 flex flex-wrap gap-x-5">
                      {[...dossier.topics, ...(dossier.matrices?.length ? [{ id: 'matrix', label: '全團同題對照' }] : [])].map(({ id, label }) => (
                        <li key={id}>
                          <Link
                            href={`/articles/topics/${dossier.slug}#${id}`}
                            className={`inline-flex min-h-11 items-center text-meta font-bold underline-offset-4 hover:underline ${TAG_ON_TINT}`}
                          >
                            {label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </DossierCallout>
                </div>
              )}
              {featured.map((article) => (
                <ArticleRow key={article.url} article={article} />
              ))}
              {others.length > 0 && (
                <>
                  <h3 className={`mt-10 mb-1 text-body font-bold ${MUTED}`}>同作品的團體報導（珠里依沒有受訪）</h3>
                  {others.map((article) => (
                    <ArticleRow key={article.url} article={article} lite />
                  ))}
                </>
              )}
            </section>
          );
        })}
      </div>
    </BrowsePage>
  );
}
