import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getSongPage, getSongSlugs } from '@/lib/song-pages';
import SongPage from '@/components/SongPage';

export const dynamicParams = false;

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getSongSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = getSongPage((await params).slug);
  if (!data) return {};
  const { song, line, places, talks } = data;
  const center = song.lineup === 'solo' ? `${song.members?.[0]} 個人曲` : song.centers.length ? `center ${song.centers.join('、')}` : '';
  return {
    title: `${song.title}（歌曲介紹） — 逢田珠里依｜SHOWROOM`,
    // 官方沒說在唱什麼的歌，就只剩收在哪裡和 center
    description: [`≒JOY〈${song.title}〉：`, line, `${[...places, center].filter(Boolean).join('，')}。`, talks.length > 0 && `珠里依在直播聊到 ${talks.length} 段。`].filter(Boolean).join(''),
  };
}

export default async function Page({ params }: Props) {
  const data = getSongPage((await params).slug);
  if (!data) notFound();
  return <SongPage data={data} />;
}
