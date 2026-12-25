import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDossiers, getDossierWithSources } from '@/lib/articles';
import DossierViewer from '@/components/DossierViewer';

export const dynamicParams = false;

export function generateStaticParams() {
  return getDossiers().map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const data = getDossierWithSources((await params).slug);
  if (!data) return {};
  return {
    title: `${data.dossier.title} — 逢田珠里依｜SHOWROOM`,
    description: data.dossier.subtitle,
  };
}

export default async function DossierPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const data = getDossierWithSources((await params).slug);
  if (!data) notFound();

  return (
    <DossierViewer
      dossier={data.dossier}
      articleBySlug={data.articleBySlug}
      relatedArticles={data.relatedArticles}
      hostName={data.hostName}
      portraits={data.portraits}
    />
  );
}
