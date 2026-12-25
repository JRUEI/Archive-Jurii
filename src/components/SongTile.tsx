import Link from 'next/link';
import type { HistorySong } from '@/lib/song-pages-types';
import { UNVERIFIED } from '@/lib/songs-types';
import { MUTED } from './PageParts';
import VideoThumb from './VideoThumb';

/** 壓在畫面上的字：底下墊一層由下往上淡掉的黑 */
export const SHADE = 'after:absolute after:inset-0 after:bg-linear-to-t after:from-black/90 after:via-black/55 after:via-40% after:to-transparent after:to-80%';

const centerLine = (song: HistorySong) => (song.solo ? `${song.centers[0]} 個人曲` : `center ${song.centers.join('、') || UNVERIFIED}`);

/**
 * 一首歌的大圖連結。overlay：字壓在畫面上；手機的小格放不下，字改放圖下面。
 * 滑過只換標題顏色，不放大：放大只留給 center 統計的縮圖
 */
export default function SongTile({ song, className = '', shape, stacked, large, sharp, fullDate }: { song: HistorySong; className?: string; shape: string; stacked?: boolean; large?: boolean; sharp?: boolean; fullDate?: boolean }) {
  const under = stacked ? 'max-md:static max-md:p-0 max-md:pt-1.5 max-md:text-foreground' : '';
  return (
    <Link href={`/songs/${song.slug}`} prefetch={false} className={`group relative block rounded-[10px] ${className}`}>
      <VideoThumb id={song.video} shape={large || sharp ? 'cover' : 'card'} frame={`rounded-[10px] ${shape} ${stacked ? SHADE.replaceAll('after:', 'md:after:') : SHADE}`} />
      <span className={`absolute inset-x-0 bottom-0 block p-4 text-white md:p-5 ${under}`}>
        <span className={`block text-balance transition-colors ${stacked ? 'md:group-hover:text-brand-yellow' : 'group-hover:text-brand-yellow'} break-keep wrap-anywhere ${stacked ? 'text-body font-bold' : large ? 'text-section' : 'text-item'} ${stacked ? (large ? 'md:text-section' : 'md:text-item') : ''}`}>{song.title}</span>
        <span className={`mt-0.5 flex flex-wrap items-baseline gap-x-2.5 text-meta ${stacked ? `max-md:text-muted` : ''}`}>
          {/* 長卷上年份已經寫在標題，只留月日 */}
          {(fullDate || song.day) && <span className="font-mono font-bold tracking-tight tabular-nums">{fullDate ? song.date : song.day}</span>}
          <span>{centerLine(song)}</span>
        </span>
      </span>
    </Link>
  );
}

/** 前後一首：圖上字下，跟首頁的小卡同一種排法 */
export function NeighborTile({ song, label }: { song: HistorySong; label: string }) {
  return (
    <div className="min-w-0">
      <p className={`mb-2 text-meta font-bold ${MUTED}`}>{label}</p>
      <SongTile song={song} shape="aspect-video" stacked fullDate />
    </div>
  );
}
