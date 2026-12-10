import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getArticle, getArticles } from '@/lib/articles';
import ArticleDetailClient from '@/components/ArticleDetailClient';

export const dynamicParams = false;

export function generateStaticParams() {
  return getArticles().flatMap((a) => (a.slug ? [{ slug: a.slug }] : []));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const article = getArticle((await params).slug);
  if (!article) return {};
  return {
    title: `${article.headline || article.title} — ${article.media}｜逢田珠里依`,
    description: article.summary,
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const result = getArticle((await params).slug);
  if (!result) notFound();

  const { parsed, dossier, hostName, ...article } = result;

  return (
    <ArticleDetailClient
      article={article}
      parsed={parsed}
      dossier={dossier}
      hostName={hostName}
    />
  );
}
