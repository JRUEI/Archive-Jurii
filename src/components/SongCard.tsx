'use client';

import Link from 'next/link';
import { ArrowUpRight, ChevronDown, ChevronRight } from 'lucide-react';
import { formatDate, ROLE_LABEL, type Song } from '@/lib/songs-types';
import { setQuery } from '@/lib/use-query';
import { GOLD_LINK, MUTED, TAG, TILE } from './PageParts';
import { PlayLink } from './VideoPlayer';
import VideoThumb from './VideoThumb';

/** center 官方沒寫的歌 */
export const UNVERIFIED = '待查';

export function centerText(song: Song) {
  if (song.lineup === 'solo') return `${song.members?.[0]} 個人曲`;
  const prefix = song.lineup === 'unit' ? `${song.members?.length} 人小隊・` : song.lineup === 'joint' ? '三團合同・' : '';
  return `${prefix}center ${song.centers.join('、') || UNVERIFIED}`;
}

export function singers(song: Song) {
  if (song.members) return song.members.join('、');
  return song.lineup === 'joint' ? '=LOVE、≠ME、≒JOY 三團' : '全員';
}

function SongDetails({ song, id }: { song: Song; id: string }) {
  const facts = [
    ['演唱', singers(song)],
    ['作詞', song.credits.lyricist],
    ['作曲', song.credits.composer],
    ['編曲', song.credits.arranger],
    ['首次收錄', song.firstRelease],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));
  return (
    <div id={id} className="text-meta leading-reading max-md:col-span-2">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        {facts.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className={MUTED}>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {song.note && <p className={`mt-1 ${MUTED}`}>{song.note}</p>}
      <div className="flex flex-wrap gap-x-5">
        {song.longCount > 0 && (
          <Link href={`/songs/videos?song=${song.slug}`} className={GOLD_LINK}>影片 {song.longCount} 支</Link>
        )}
        {song.shortCount > 0 && (
          <Link href={`/songs/shorts?who=all&song=${song.slug}`} className={GOLD_LINK}>Shorts {song.shortCount} 支</Link>
        )}
        <a href={song.source} target="_blank" rel="noopener noreferrer" className={GOLD_LINK}>
          資料來源
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

/** 歌名連到單曲頁。before 把點擊範圍撐到 44 高，不另外佔一行 */
export function SongLink({ song }: { song: Pick<Song, 'slug' | 'title'> }) {
  return (
    <Link href={`/songs/${song.slug}`} prefetch={false} className="relative transition-colors before:absolute before:-inset-x-1 before:-inset-y-2 hover:text-brand-ochre dark:hover:text-brand-yellow">
      {song.title}
      {/* 箭頭黏著最後一個字，不會自己掉到下一行 */}
      <span className="whitespace-nowrap">
        {'\u2060'}
        <ChevronRight size="1em" strokeWidth={2.5} aria-hidden="true" className={`ml-0.5 inline-block align-[-0.125em] ${TAG}`} />
      </span>
    </Link>
  );
}

/** 沒有 MV 也沒有現場版的歌，圖的位置放這塊 */
export function NoVideo({ frame = 'rounded-[10px]' }: { frame?: string }) {
  return <span className={`flex aspect-video items-center justify-center text-meta ${TILE} ${MUTED} ${frame}`}>沒有影片</span>;
}

/**
 * 一首歌：畫面、歌名、分類與 center，詞曲收在下面。
 * lead 是發行卡裡的主打，手機的圖貼到卡片邊；row 在手機是左圖右文；其他是上圖下文
 */
export default function SongCard({ song, params, tag, shape = 'row', eager, hideTitle, showDate }: { song: Song; params: URLSearchParams; tag?: string; shape?: 'lead' | 'wide' | 'row'; eager?: boolean; hideTitle?: boolean; showDate?: boolean }) {
  const open = params.get('open') === song.slug;
  const detailId = `song-${song.slug}`;
  const videoText = song.video?.live ? '現場版' : 'MV';
  const isRow = shape === 'row';
  const isLead = shape === 'lead';
  const frame = isLead ? 'md:rounded-[10px]' : 'rounded-[10px]';
  return (
    <article className={isRow ? 'max-md:grid max-md:grid-cols-[140px_minmax(0,1fr)] max-md:items-start max-md:gap-x-3' : ''}>
      <div className={isLead ? 'max-md:-mx-4' : ''}>
        {song.video ? (
          <PlayLink id={song.video.id} params={params} label={`播放《${song.title}》${videoText}`} className={`block ${isLead ? 'max-md:focus-visible:-outline-offset-2 md:rounded-[10px]' : 'rounded-[10px]'}`}>
            <VideoThumb id={song.video.id} shape={isRow ? 'card' : 'lead'} eager={eager} frame={`aspect-video ${frame}`} />
          </PlayLink>
        ) : (
          <NoVideo frame={frame} />
        )}
      </div>
      <div className={isRow ? 'min-w-0 md:pt-2' : 'pt-2'}>
        {!hideTitle && <h4 className={isLead ? 'text-item' : 'text-body font-bold'}><SongLink song={song} /></h4>}
        <p className={`flex flex-wrap gap-x-2.5 text-meta ${MUTED}`}>
          <span className={`font-bold ${TAG}`}>{tag ?? ROLE_LABEL[song.role]}</span>
          <span>{centerText(song)}</span>
          {showDate && <span className="tabular-nums">{song.date ? formatDate(song.date) : `${song.year} 年`}</span>}
          {song.jurii === 'none' && <span>珠里依沒參加</span>}
          {song.video?.live && <span>沒有 MV，放現場版</span>}
        </p>
        {song.jurii === 'center' && <p className="mt-0.5 inline-block rounded-md bg-brand-tan px-2 text-meta font-bold text-brand-ink">珠里依 center</p>}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? detailId : undefined}
          aria-label={`《${song.title}》的詞曲與相關影片`}
          onClick={() => setQuery({ open: open ? undefined : song.slug }, 'replace')}
          className={`flex! w-fit cursor-pointer ${GOLD_LINK}`}
        >
          詞曲・相關影片
          <ChevronDown size={16} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && <SongDetails song={song} id={detailId} />}
    </article>
  );
}
