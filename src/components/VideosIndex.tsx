'use client';

import { ArrowRight, ChevronDown, X } from 'lucide-react';
import { formatDate, type Video, type VideoType } from '@/lib/songs-types';
import { setQuery, useQuery, type QueryChanges } from '@/lib/use-query';
import { Chip, ChipRow } from './MediaPage';
import { GOLD_LINK, MUTED, OUTLINE_BUTTON, SectionHeading, TAG, TAG_ON_TINT } from './PageParts';
import VideoPlayer, { PlayLink } from './VideoPlayer';
import VideoThumb from './VideoThumb';

/** 第一支放大佔四格，每次加的數量要讓最後一列剛好排滿 */
const FIRST_PAGE = { long: 25, short: 27 };
const PAGE_STEP = 24;
/** 總覽時每一類先放幾支，超過的手機用 CSS 藏 */
const PREVIEW = { long: { desktop: 5, phone: 4 }, short: { desktop: 9, phone: 6 } };
/** 整批不到這個數量就全部攤開，不用再點「看全部」 */
const SHOW_ALL_BELOW = 40;
/** Shorts 一列六支，超過一列才放大第一支 */
const LEAD_ABOVE = 6;
const NO_MEMBER = 'none';
const SCROLL_TARGET = 'video-results';

const NAME = 'transition-colors group-hover:text-brand-ochre dark:group-hover:text-brand-yellow';

/** 每一組的第一支放大。手機其餘的改成左圖右字 */
function LongCard({ video, lead, subLabel, params, className }: { video: Video; lead: boolean; subLabel: string; params: URLSearchParams; className: string }) {
  return (
    <li className={`${lead ? 'md:col-span-2 md:row-span-2' : ''} ${className}`}>
      <PlayLink id={video.id} params={params} className={`group rounded-[10px] ${lead ? 'block' : 'grid grid-cols-[140px_minmax(0,1fr)] gap-3 md:block'}`}>
        <VideoThumb id={video.id} sec={video.sec} shape={lead ? 'lead' : 'card'} />
        <span className={`block min-w-0 ${lead ? 'mt-2 md:mt-3' : 'md:mt-2'}`}>
          <span className={`line-clamp-2 ${lead ? 'text-item' : 'text-meta font-bold'} ${NAME}`}>{video.label}</span>
          <span className={`flex flex-wrap gap-x-2.5 text-meta ${MUTED}`}>
            <span className={TAG}>{subLabel}</span>
            <span className="tabular-nums">{formatDate(video.date)}</span>
          </span>
        </span>
      </PlayLink>
    </li>
  );
}

function ShortCard({ video, lead, subLabel, showMember, params, className }: { video: Video; lead: boolean; subLabel: string; showMember: boolean; params: URLSearchParams; className: string }) {
  return (
    <li className={`min-w-0 ${lead ? 'col-span-2 row-span-2' : ''} ${className}`}>
      <PlayLink id={video.id} params={params} className="group block rounded-[10px]">
        <VideoThumb id={video.id} sec={video.sec} shape={lead ? 'portraitLead' : 'portrait'} />
        {/* 手機一格只有 114 寬，假名收緊字距，九個字的歌名才排得進一行 */}
        <span className={`mt-2 block text-balance break-words ${lead ? 'text-item' : "text-meta font-bold max-md:tracking-tight max-md:[font-feature-settings:'palt']"} ${NAME}`}>{video.label}</span>
        <span className={`block text-meta ${MUTED}`}>
          {showMember && video.member && <span className="block">{video.member}</span>}
          {subLabel !== video.label && <span className={`block ${TAG}`}>{subLabel}</span>}
          <span className="tabular-nums">{formatDate(video.date)}</span>
        </span>
      </PlayLink>
    </li>
  );
}

export default function VideosIndex({ kind, videos, types, songTitles, host, members }: { kind: 'long' | 'short'; videos: Video[]; types: VideoType[]; songTitles: Record<string, string>; host: string; members: string[] }) {
  const params = useQuery();
  const isShort = kind === 'short';

  /* 條件：成員（Shorts 才有，預設珠里依）→ 歌 → 大類 → 小類 */
  const who = params.get('who') ?? host;
  const song = params.get('song');
  const onlyJurii = !isShort && params.get('jurii') === '1';
  const inSong = song ? videos.filter((video) => video.song === song) : videos;
  const byMember = (name: string) => inSong.filter((video) => name === 'all' || (name === NO_MEMBER ? !video.member : video.member === name));
  const base = isShort ? byMember(who) : onlyJurii ? inSong.filter((video) => video.jurii) : inSong;

  const countBy = (list: Video[], key: 'type' | 'sub') => {
    const counts = new Map<string, number>();
    for (const video of list) counts.set(video[key], (counts.get(video[key]) ?? 0) + 1);
    return counts;
  };
  const typeCounts = countBy(base, 'type');
  const shownTypes = types.filter((type) => typeCounts.has(type.id));
  // 網址帶了目前沒有的分類就當作沒選，不要給一個空頁
  const type = shownTypes.find((item) => item.id === params.get('type'));
  const inType = type ? base.filter((video) => video.type === type.id) : base;
  const subCounts = countBy(inType, 'sub');
  const subs = type?.subs.filter((sub) => subCounts.has(sub.id)) ?? [];
  const sub = subs.find((item) => item.id === params.get('sub'));
  const results = sub ? inType.filter((video) => video.sub === sub.id) : inType;
  const limit = Math.max(FIRST_PAGE[kind], Number(params.get('n')) || 0);

  const setFilter = (changes: QueryChanges) => {
    setQuery({ ...changes, n: undefined });
    const top = document.getElementById(SCROLL_TARGET);
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView();
  };

  const subLabel = new Map(types.flatMap((item) => item.subs.map((entry) => [`${item.id}/${entry.id}`, entry.label])));
  const labelOf = (video: Video) => subLabel.get(`${video.type}/${video.sub}`)!;
  const grid = (list: Video[], phoneLimit = Infinity) => (
    <ul className={isShort ? 'grid grid-cols-3 gap-x-2 gap-y-4 md:grid-cols-6 md:gap-x-3.5 md:gap-y-5' : 'grid gap-3 md:grid-cols-4 md:gap-x-4.5 md:gap-y-5'}>
      {list.map((video, index) => {
        const shared = { video, params, subLabel: labelOf(video), className: index >= phoneLimit ? 'max-md:hidden' : '' };
        return isShort ? (
          <ShortCard key={video.id} {...shared} lead={index === 0 && list.length > LEAD_ABOVE} showMember={who !== video.member} />
        ) : (
          <LongCard key={video.id} {...shared} lead={index === 0} />
        );
      })}
    </ul>
  );

  const playing = videos.find((video) => video.id === params.get('v'));
  const others = members.filter((name) => videos.some((video) => video.member === name));
  const pickedOther = isShort && who !== host && who !== 'all';

  return (
    <>
      <div id={SCROLL_TARGET} className="grid scroll-mt-(--header-h) gap-1 pt-3">
        {song && songTitles[song] && (
          <div>
            <Chip on label={`取消只看《${songTitles[song]}》`} onClick={() => setFilter({ song: undefined, who: undefined })}>
              只看《{songTitles[song]}》
              <X size={14} aria-hidden="true" />
            </Chip>
          </div>
        )}
        {isShort && (
          <ChipRow label="成員">
            <Chip on={who === host} count={byMember(host).length} onClick={() => setFilter({ who: undefined })}>珠里依</Chip>
            <Chip on={who === 'all'} count={byMember('all').length} onClick={() => setFilter({ who: 'all' })}>全部成員</Chip>
            {/* 輸入元件字級要 16，iPhone 點下去才不會放大頁面 */}
            <span className="relative inline-flex shrink-0 items-center">
              <select
                aria-label="看其他成員"
                value={pickedOther ? who : ''}
                onChange={(event) => setFilter({ who: event.target.value || undefined })}
                className={`h-11 w-36 cursor-pointer appearance-none truncate rounded-full bg-transparent pr-8 pl-3.5 text-body font-bold pointer-fine:text-meta focus-visible:-outline-offset-2 [&>option]:bg-white [&>option]:text-zinc-900 ${pickedOther ? TAG_ON_TINT : ''}`}
              >
                <option value="">其他成員</option>
                {others.map((name) => <option key={name} value={name}>{name}（{byMember(name).length}）</option>)}
                <option value={NO_MEMBER}>全員・沒標名字（{byMember(NO_MEMBER).length}）</option>
              </select>
              <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3" />
            </span>
          </ChipRow>
        )}
        <ChipRow label="種類">
          <Chip on={!type} count={base.length} onClick={() => setFilter({ type: undefined, sub: undefined })}>全部</Chip>
          {shownTypes.map((item) => (
            <Chip key={item.id} on={type === item} count={typeCounts.get(item.id)} onClick={() => setFilter({ type: item.id, sub: undefined })}>{item.label}</Chip>
          ))}
          {!isShort && (onlyJurii || inSong.some((video) => video.jurii)) && (
            <Chip on={onlyJurii} count={inSong.filter((video) => video.jurii).length} onClick={() => setFilter({ jurii: onlyJurii ? undefined : '1', type: undefined, sub: undefined })}>標題或說明有珠里依</Chip>
          )}
        </ChipRow>
        {/* 第二層：左邊一條線，看得出是上面那一類底下的 */}
        {type && subs.length > 1 && (
          <div className="border-l-2 border-brand-yellow/60 max-md:overflow-hidden max-md:pl-2 md:ml-1 md:pl-2">
            <ChipRow label={`${type.label}的細分類`}>
              <Chip on={!sub} count={inType.length} onClick={() => setFilter({ sub: undefined })}>全部</Chip>
              {subs.map((item) => (
                <Chip key={item.id} on={sub === item} count={subCounts.get(item.id)} onClick={() => setFilter({ sub: item.id })}>{item.label}</Chip>
              ))}
            </ChipRow>
          </div>
        )}
      </div>

      <p role="status" className={type || !results.length ? `mt-3 mb-4 text-meta ${MUTED}` : 'sr-only'}>
        {results.length ? `${results.length} 支，新的在前${sub?.note ? `・${sub.note}` : ''}` : '沒有符合的影片。'}
      </p>

      {type ? (
        <>
          {grid(results.slice(0, limit))}
          {results.length > limit && (
            <div className="mt-6 text-center">
              <button type="button" onClick={() => setQuery({ n: String(limit + PAGE_STEP) }, 'replace')} className={OUTLINE_BUTTON}>
                再看 {Math.min(PAGE_STEP, results.length - limit)} 支（還有 {results.length - limit} 支）
              </button>
            </div>
          )}
        </>
      ) : (
        shownTypes.map((item) => {
          const list = base.filter((video) => video.type === item.id);
          const showAll = base.length < SHOW_ALL_BELOW;
          const { desktop, phone } = PREVIEW[kind];
          return (
            <section key={item.id} className="mt-7 first-of-type:mt-4 md:mt-9 md:first-of-type:mt-5">
              <div className="mb-2.5 flex min-h-11 items-center justify-between gap-3">
                <SectionHeading note={`${list.length} 支`}>{item.label}</SectionHeading>
                {!showAll && list.length > phone && (
                  <button type="button" onClick={() => setFilter({ type: item.id, sub: undefined })} aria-label={`看全部 ${list.length} 支${item.label}`} className={`${GOLD_LINK} cursor-pointer ${list.length <= desktop ? 'md:hidden' : ''}`}>
                    看全部
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
              {showAll ? grid(list) : grid(list.slice(0, desktop), phone)}
            </section>
          );
        })
      )}

      <VideoPlayer
        video={playing && {
          id: playing.id,
          title: isShort ? [playing.name, playing.member, playing.song && songTitles[playing.song]].filter(Boolean).join('・') : playing.name,
          meta: `${labelOf(playing)}・${formatDate(playing.date)}`,
          portrait: isShort,
        }}
      />
    </>
  );
}
