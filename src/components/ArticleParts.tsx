import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import type { Article, ArticleDossier } from '@/lib/articles-types';
import { formatArticleDate } from '@/lib/articles-types';
import { MUTED, PROSE, RULE, SOLID_BUTTON, TEXT_BUTTON, TINT } from './PageParts';

/* 報導三頁（列表、專訪、跨篇總整）共用的零件 */

export function BackToArticles() {
  return (
    <Link href="/articles" className={`${TEXT_BUTTON} -mt-3 -ml-3 mb-1`}>
      <ArrowLeft size={16} aria-hidden="true" className="shrink-0" />
      報導・訪談
    </Link>
  );
}

/** 原文與存檔。原文下架時還有存檔可看，所以兩個都放 */
export function SourceLinks({ article, className = '' }: { article: Article; className?: string }) {
  return (
    <div className={`flex items-start ${className}`}>
      <a href={article.url} target="_blank" rel="noopener noreferrer" aria-label={`${article.media} 原文`} className={TEXT_BUTTON}>
        原文
        <ArrowUpRight size={16} aria-hidden="true" className="shrink-0" />
      </a>
      <a href={`https://web.archive.org/web/${article.url}`} target="_blank" rel="noopener noreferrer" aria-label={`${article.media} 的 Wayback 存檔`} className={TEXT_BUTTON}>
        存檔
      </a>
    </div>
  );
}

/** 標題：本站有整理稿就連過去，沒有就是純文字 */
function ArticleTitle({ article }: { article: Article }) {
  const text = article.headline || article.title;
  if (!article.slug) return text;
  return (
    <Link href={`/articles/${article.slug}`} className="hover:text-brand-ochre dark:hover:text-brand-yellow">
      {text}
    </Link>
  );
}

/** 一篇一列：左邊媒體與日期，中間標題與切角，右邊原文連結。lite 給珠里依沒受訪的，以及跨篇總整底下的收錄清單 */
export function ArticleRow({ article, lite = false }: { article: Article; lite?: boolean }) {
  const tags = article.tags ?? [];
  const Title = lite ? 'h4' : 'h3';
  return (
    <article
      className={`grid grid-cols-1 gap-x-8 gap-y-1 border-b md:grid-cols-[11rem_minmax(0,1fr)_auto] md:gap-y-2 ${RULE} ${lite ? 'py-4 md:py-3' : 'py-5 md:py-6'}`}
    >
      <div className="flex items-baseline gap-3 md:block">
        <div className="text-body leading-7 font-bold">{article.media}</div>
        <time dateTime={article.date} className={`font-mono text-meta tabular-nums ${MUTED}`}>
          {formatArticleDate(article.date)}
        </time>
      </div>
      <div className="min-w-0">
        <Title className={lite ? 'text-body leading-7 font-medium' : 'text-item'}>
          <ArticleTitle article={article} />
        </Title>
        {article.angle && <p className={lite ? `text-meta ${MUTED}` : `mt-1 ${PROSE}`}>{article.angle}</p>}
        {!lite && tags.length > 0 && (
          <p className={`mt-2 text-meta ${MUTED}`}>
            {tags.map((tag, index) => (
              // 分隔點跟著前面的詞走，折行時才不會跑到行首
              <span key={tag} className="inline-block">
                {tag}
                {index < tags.length - 1 && <span aria-hidden="true" className="mx-2.5">·</span>}
              </span>
            ))}
          </p>
        )}
        {!lite && tags.length === 0 && article.summary && <p className={`mt-2 max-w-[40em] ${PROSE}`}>{article.summary}</p>}
        {!lite && article.headline && <p className={`mt-2 text-meta ${MUTED}`}>{article.title}</p>}
      </div>
      <SourceLinks article={article} className="-ml-3 -mb-2 md:mb-0 md:ml-0 md:-mt-2 md:-mr-3" />
    </article>
  );
}

/** 跨篇總整的入口，整頁唯一的底色塊。children 放主題捷徑 */
export function DossierCallout({ dossier, note, children }: { dossier: ArticleDossier; note: string; children?: ReactNode }) {
  return (
    <div className={`grid grid-cols-1 items-center gap-x-10 gap-y-4 p-5 md:grid-cols-[minmax(0,1fr)_auto] md:p-6 ${TINT}`}>
      <div className="min-w-0">
        <h3 className="text-item">{dossier.title}</h3>
        <p className={`mt-1 max-w-[40em] ${PROSE}`}>{note}</p>
        {children}
      </div>
      <Link href={`/articles/topics/${dossier.slug}`} className={SOLID_BUTTON}>
        看跨篇總整
        <ArrowRight size={16} aria-hidden="true" className="shrink-0" />
      </Link>
    </div>
  );
}
