import Link from 'next/link';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import type { Article, ArticleDossier } from '@/lib/articles-types';
import { formatArticleDate } from '@/lib/articles-types';
import { CARD, CARD_LINK, GOLD_LINK, MUTED, PROSE, RULE, SOLID_BUTTON, TILE, Words } from './PageParts';
import VideoThumb from './VideoThumb';

/* 報導三頁（列表、專訪、專訪總整）共用的零件 */

export function BackToArticles() {
  return (
    <Link href="/articles" className={`-mt-3 mb-1 md:mb-2 ${GOLD_LINK}`}>
      <ArrowLeft size={16} aria-hidden="true" className="shrink-0" />
      報導・訪談
    </Link>
  );
}

export const archiveUrl = (article: Article) => `https://web.archive.org/web/${article.url}`;

/** 作品的 MV 當封面；對不到 MV 就寫作品名稱 */
export function WorkCover({ id, work, frame }: { id?: string; work?: string; frame: string }) {
  if (id) return <VideoThumb id={id} shape="lead" eager frame={frame} />;
  return <span className={`flex items-center justify-center p-4 text-center text-item break-keep ${TILE} ${frame}`}>{work}</span>;
}

/** 一篇一列：左邊媒體與日期，中間標題與切角，右邊原文連結。lite 給珠里依沒受訪的，以及總整底下的收錄清單 */
export function ArticleRow({ article, lite = false }: { article: Article; lite?: boolean }) {
  const { slug, tags = [] } = article;
  const Title = lite ? 'h4' : 'h3';
  const title = <Words parts={article.titleParts} />;
  // 「全團最完整｜涵蓋主打…」只留後半，前半是整理時分類用的
  const angle = article.angle?.split('｜').at(-1);
  return (
    <article
      className={`grid grid-cols-[104px_minmax(0,1fr)] gap-x-3 md:grid-cols-[150px_minmax(0,1fr)_auto] md:items-center md:gap-x-5 ${
        lite ? `relative border-b py-3.5 last:border-b-0 ${RULE}` : `mt-2 p-3.5 md:px-5 md:py-4.5 ${slug ? CARD_LINK : CARD}`
      }`}
    >
      <div className={`flex min-h-19 flex-col items-center justify-center self-start rounded-[10px] px-1 py-2 text-center md:self-center md:px-2.5 ${lite ? '' : 'md:min-h-21'} ${TILE}`}>
        <b className="text-meta break-keep md:text-body">{article.media}</b>
        <time dateTime={article.date} className={`font-mono text-meta tracking-tight tabular-nums ${MUTED}`}>
          {formatArticleDate(article.date)}
        </time>
      </div>
      <div className="min-w-0">
        <Title className={lite ? 'text-body font-bold' : 'text-item'}>
          {slug ? (
            // 連結鋪滿整列，原文和存檔疊在上面
            <Link
              href={`/articles/${slug}`}
              className={`transition-colors after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand-ochre ${lite ? 'hover:text-brand-ochre dark:hover:text-brand-yellow' : ''}`}
            >
              {title}
            </Link>
          ) : (
            title
          )}
        </Title>
        {angle && <p className={`mt-0.5 text-zinc-700 dark:text-zinc-300 ${lite ? 'text-meta' : 'text-body'}`}>{angle}</p>}
        {!lite && tags.length > 0 && (
          <p className={`mt-1 text-meta ${MUTED}`}>
            {tags.map((tag, index) => (
              // 分隔點跟著前面的詞走，折行時才不會跑到行首
              <span key={tag} className="inline-block">
                {tag}
                {index < tags.length - 1 && '・'}
              </span>
            ))}
          </p>
        )}
        {!lite && !angle && article.summary && <p className={`mt-1 ${PROSE}`}>{article.summary}</p>}
      </div>
      {/* 原文下架時還有存檔可看，所以兩個都放 */}
      <div className="relative z-[1] col-start-2 -mb-2 flex w-fit gap-6 md:col-start-3 md:mb-0 md:flex-col md:gap-0">
        <a href={article.url} target="_blank" rel="noopener noreferrer" aria-label={`${article.media} 原文`} className={GOLD_LINK}>
          原文
          <ArrowUpRight size={14} aria-hidden="true" className="shrink-0" />
        </a>
        <a href={archiveUrl(article)} target="_blank" rel="noopener noreferrer" aria-label={`${article.media} 的 Wayback 存檔`} className={GOLD_LINK}>
          存檔
        </a>
      </div>
    </article>
  );
}

/** 沒有大圖的清單，一張卡片裝好幾篇 */
export function ArticleListCard({ articles }: { articles: Article[] }) {
  return (
    <div className={`px-3.5 py-0.5 md:px-5 md:py-1 ${CARD}`}>
      {articles.map((article) => (
        <ArticleRow key={article.url} article={article} lite />
      ))}
    </div>
  );
}

export function DossierButton({ slug, className = '' }: { slug: string; className?: string }) {
  return (
    <Link href={`/articles/topics/${slug}`} className={`${SOLID_BUTTON} ${className}`}>
      看專訪總整
      <ArrowRight size={16} aria-hidden="true" className="shrink-0" />
    </Link>
  );
}

/** 專訪讀完，接到同作品的總整 */
export function DossierCallout({ dossier }: { dossier: ArticleDossier }) {
  return (
    <div className={`grid grid-cols-1 items-center gap-x-10 gap-y-4 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:px-7 md:py-5 ${CARD}`}>
      <div className="min-w-0">
        <h2 className="text-item">
          <Words parts={dossier.titleParts} />
        </h2>
        <p className="mt-1 text-body text-zinc-700 dark:text-zinc-300">各家媒體的說法，依主題放在一起看。</p>
      </div>
      <DossierButton slug={dossier.slug} />
    </div>
  );
}
