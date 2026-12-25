'use client';

import { Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown, Play } from 'lucide-react';
import type { SongPageData, SongSetlist, TimelineEntry } from '@/lib/song-pages-types';
import { formatDate } from '@/lib/songs-types';
import { useQuery } from '@/lib/use-query';
import { ArticleListCard } from './ArticleParts';
import { QuerySync } from './MediaPage';
import { BackLink, BrowsePage, CARD, GOLD_LINK, MUTED, PROSE, RULE, SectionHeading, SideHeading, SOLID_BUTTON, TAB_ROW, TILE } from './PageParts';
import SongAnalysisPanel from './SongAnalysisPanel';
import SongTalks from './SongTalks';
import { NeighborTile } from './SongTile';
import { singers } from './SongCard';
import { Editions } from './SongsIndex';
import VideoPlayer, { PlayLink } from './VideoPlayer';
import VideoThumb from './VideoThumb';

function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-9 md:mt-11">
      <SectionHeading note={note} className="mb-3">
        {title}
      </SectionHeading>
      {children}
    </section>
  );
}

/* ---------- 開頭 ---------- */

/** MV 大圖。桌機字壓在圖上，手機圖在上、字在下 */
function Hero({ data, params }: { data: SongPageData; params: URLSearchParams }) {
  const { song, places, released, centerCount } = data;
  return (
    <div className="relative">
      <div className="max-md:-mx-4 max-md:sm:-mx-6">
        <VideoThumb
          id={song.video?.id}
          shape="cover"
          eager
          frame="aspect-video md:aspect-2/1 md:rounded-[10px] md:after:absolute md:after:inset-0 md:after:bg-linear-to-t md:after:from-black/90 md:after:via-black/35 md:after:via-45% md:after:to-transparent md:after:to-75%"
        />
      </div>
      <div className="max-md:pt-4 md:absolute md:inset-x-0 md:bottom-0 md:z-10 md:p-8 md:text-white">
        <p className="flex min-h-[34px] flex-wrap items-center gap-x-3 text-meta">
          <span className="font-mono text-item tracking-tight tabular-nums md:text-section">{released}</span>
          {song.jurii === 'center' && (
            <span className="rounded-md bg-brand-tan px-2 font-bold whitespace-nowrap text-brand-ink">
              {centerCount > 1 ? `珠里依第 ${centerCount} 次當 center` : '珠里依第一次當 center'}
            </span>
          )}
        </p>
        <h1 className="mt-0.5 text-title text-balance break-keep wrap-anywhere">{song.title}</h1>
        {places.map((place) => (
          <p key={place} className="mt-1 text-body max-md:text-zinc-700 max-md:dark:text-zinc-300">
            {place}
          </p>
        ))}
        {song.video && (
          <PlayLink id={song.video.id} params={params} className={`${SOLID_BUTTON} mt-3`}>
            <Play size={16} fill="currentColor" aria-hidden="true" />
            {song.video.live ? '看現場版' : '看 MV'}
          </PlayLink>
        )}
      </div>
    </div>
  );
}

const sourceName = (url: string) => (url.includes('prtimes.jp') ? '官方新聞稿' : url.includes('youtube.com') ? 'MV 說明欄' : '官方網站');

/** 介紹在左、詞曲在右。官方沒有介紹的歌只剩詞曲，改成橫著排 */
function About({ data }: { data: SongPageData }) {
  const { song, intro, introSources } = data;
  const facts = [
    ['演唱', singers(song)],
    // 個人曲的 center 就是演唱的人
    ['center', song.lineup === 'solo' ? undefined : song.centers.join('、') || '官方沒寫'],
    ['珠里依', song.jurii === 'none' ? '沒有參加' : undefined],
    ['作詞', song.credits.lyricist],
    ['作曲', song.credits.composer],
    ['編曲', song.credits.arranger],
    ['編舞', data.choreographer],
    ['MV 導演', data.mvDirector],
    ['缺席', data.absence],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));
  const hasIntro = intro.length > 0;
  return (
    <div className={`mt-5 grid gap-5 md:mt-7 ${hasIntro ? 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-x-(--space-600)' : ''}`}>
      {hasIntro && (
        <div>
          {intro.map((paragraph) => (
            <p key={paragraph} className={`max-w-[36em] not-first:mt-3 ${PROSE}`}>
              {paragraph}
            </p>
          ))}
          <p className="mt-1 flex flex-wrap items-center gap-x-4">
            <span className={`text-meta ${MUTED}`}>出處</span>
            {introSources.map((url) => (
              <a key={url} href={url} target="_blank" rel="noopener noreferrer" className={GOLD_LINK}>
                {sourceName(url)}
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            ))}
          </p>
        </div>
      )}
      <div className={`p-4 md:px-6 md:py-5 ${CARD}`}>
        <SideHeading>歌曲資料</SideHeading>
        <dl className={`text-meta leading-reading ${hasIntro ? 'grid grid-cols-[auto_minmax(0,1fr)] gap-x-4' : 'grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 md:grid-cols-[repeat(3,auto_minmax(0,1fr))]'}`}>
          {facts.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className={MUTED}>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {song.note && <p className={`mt-1 text-meta leading-reading ${MUTED}`}>{song.note}</p>}
        {(song.longCount > 0 || song.shortCount > 0) && (
          <div className="mt-1 -mb-2 flex flex-wrap gap-x-5">
            {song.longCount > 0 && (
              <Link href={`/songs/videos?song=${song.slug}`} prefetch={false} className={GOLD_LINK}>影片 {song.longCount} 支</Link>
            )}
            {song.shortCount > 0 && (
              <Link href={`/songs/shorts?who=all&song=${song.slug}`} prefetch={false} className={GOLD_LINK}>Shorts {song.shortCount} 支</Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- MV 與發行 ---------- */

/** 沒有畫面的事件用跟首頁一樣的底圖，寫上是什麼事 */
function TimelinePicture({ entry }: { entry: TimelineEntry }) {
  if (!entry.image) {
    return (
      <span className={`flex aspect-video items-center justify-center rounded-[10px] text-item ${TILE}`}>{entry.label}</span>
    );
  }
  const { id, still, portrait } = entry.image;
  if (!portrait) return <VideoThumb id={id} still={still} sec={entry.sec} />;
  return (
    <span className={`flex aspect-video justify-center overflow-hidden rounded-[10px] ${TILE}`}>
      <VideoThumb id={id} shape="portrait" still={still} sec={entry.sec} frame="aspect-9/16 h-full" />
    </span>
  );
}

const TIMELINE_COLUMNS: Record<number, string> = { 1: 'md:grid-cols-2', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4', 5: 'md:grid-cols-3 lg:grid-cols-5' };

function Timeline({ entries, params }: { entries: TimelineEntry[]; params: URLSearchParams }) {
  return (
    <ol className={`grid md:gap-x-4 md:gap-y-6 ${TIMELINE_COLUMNS[Math.min(entries.length, 5)]}`}>
      {entries.map((entry) => (
        <li key={`${entry.date} ${entry.text}`} className={`grid grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-x-3 max-md:border-b max-md:py-3 max-md:first:pt-0 max-md:last:border-b-0 md:block ${RULE}`}>
          {entry.play ? (
            <PlayLink id={entry.play} params={params} label={`播放：${entry.text}`} className="block rounded-[10px]">
              <TimelinePicture entry={entry} />
            </PlayLink>
          ) : (
            <TimelinePicture entry={entry} />
          )}
          <div className="min-w-0 md:mt-2.5">
            <p className="font-mono text-body font-bold tracking-tight tabular-nums md:text-item">{entry.date}</p>
            <p className="text-body">{entry.text}</p>
            {entry.url && (
              <a href={entry.url} target="_blank" rel="noopener noreferrer" aria-label={`${entry.text}（出處）`} className={`${GOLD_LINK} max-md:-mb-2.5`}>
                出處
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ---------- 演唱會光碟裡的位置 ---------- */

/** 每一格是一首歌，亮的那格是這首的位置 */
function Setlists({ setlists }: { setlists: SongSetlist[] }) {
  return (
    <ol className={`px-4 md:px-6 ${CARD}`}>
      {setlists.map(({ date, title, total, orders }) => (
        <li key={title} className={`grid items-center gap-x-6 gap-y-1.5 py-4 not-first:border-t md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)_11.5rem] ${RULE}`}>
          <div>
            <p className="text-body font-bold">{title}</p>
            {date && <p className={`font-mono text-meta tracking-tight tabular-nums ${MUTED}`}>{date}</p>}
          </div>
          <div aria-hidden="true" className="flex h-9 items-end gap-[3px]">
            {Array.from({ length: total }, (_, index) => (
              <i key={index} className={`rounded-[2px] ${orders.includes(index + 1) ? 'h-9 flex-[1.8] bg-brand-yellow' : 'h-3 flex-1 bg-zinc-300 dark:bg-zinc-700'}`} />
            ))}
          </div>
          <p className="text-meta tabular-nums md:text-right">
            <b>第 {orders.join('、')} 首</b>
            <span className={MUTED}>／共 {total} 首</span>
          </p>
        </li>
      ))}
    </ol>
  );
}

/** 先列幾場，其餘收起來 */
const SETLISTS_SHOWN = 4;

function SetlistSection({ setlists }: { setlists: SongSetlist[] }) {
  const [all, setAll] = useState(false);
  const more = setlists.length > SETLISTS_SHOWN + 1 && !all;
  return (
    <Section title="演唱會光碟裡的位置" note={`${setlists.length} 場`}>
      <Setlists setlists={more ? setlists.slice(0, SETLISTS_SHOWN) : setlists} />
      {more && (
        <button type="button" onClick={() => setAll(true)} className={`${GOLD_LINK} mt-1 cursor-pointer`}>
          列出全部 {setlists.length} 場
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
    </Section>
  );
}

/* ---------- 整頁 ---------- */

/** 雙分頁標籤樣式（嚴格遵守無 hover 變色效果） */
function songTabClass(on: boolean) {
  return `relative -mb-px inline-flex min-h-12 cursor-pointer items-center border-b-2 text-body whitespace-nowrap before:absolute before:-inset-x-2 before:inset-y-0 ${
    on ? 'border-brand-yellow font-bold text-foreground' : 'border-transparent font-medium text-muted'
  }`;
}

/** 切到「MV 同步賞析」分頁時的緊湊標題列，避免與下方播放器重複主圖，並讓手機首屏同時看得到影片與歌詞起頭 */
function CompactSongHeader({ data }: { data: SongPageData }) {
  const { song, places, released, centerCount } = data;
  return (
    <div className={`border-b pb-2 md:pb-3 ${RULE}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-item font-bold text-balance break-keep wrap-anywhere md:text-title">{song.title}</h1>
        <span className={`font-mono text-note tracking-tight tabular-nums md:text-meta ${MUTED}`}>{released}</span>
        {song.jurii === 'center' && (
          <span className="hidden rounded-md bg-brand-tan px-2 py-0.5 text-note font-bold whitespace-nowrap text-brand-ink md:inline-block">
            {centerCount > 1 ? `珠里依第 ${centerCount} 次當 center` : '珠里依第一次當 center'}
          </span>
        )}
      </div>
      {places.length > 0 && (
        <p className={`mt-1 hidden text-note md:block ${MUTED}`}>{places.join('・')}</p>
      )}
    </div>
  );
}

/** 一首歌的介紹頁。有資料的區塊才出現；有賞析資料時顯示「歌曲介紹｜MV 同步賞析」雙分頁 */
export default function SongPage({ data }: { data: SongPageData }) {
  const params = useQuery();
  const { song, timeline, talks, release, setlists, articles, analysis, newer, older } = data;
  const hasAnalysis = Boolean(analysis);
  const [tab, setTab] = useState<'intro' | 'analysis'>('intro');

  useEffect(() => {
    if (!hasAnalysis) return;
    const syncFromHash = () => {
      setTab(window.location.hash === '#analysis' ? 'analysis' : 'intro');
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [hasAnalysis]);

  const selectTab = useCallback((next: 'intro' | 'analysis') => {
    setTab(next);
    const targetHash = next === 'analysis' ? '#analysis' : '';
    if (window.location.hash !== targetHash) {
      const nextUrl = `${window.location.pathname}${window.location.search}${targetHash}`;
      window.history.pushState({ songTab: next }, '', nextUrl);
    }
  }, []);

  const onAnalysis = hasAnalysis && tab === 'analysis';

  return (
    <BrowsePage>
      <Suspense>
        <QuerySync />
      </Suspense>
      <BackLink href="/songs">歌曲・影片</BackLink>

      {onAnalysis ? <CompactSongHeader data={data} /> : <Hero data={data} params={params} />}

      {hasAnalysis && (
        <div role="tablist" aria-label="單曲頁分頁" className={`${onAnalysis ? 'mt-2 md:mt-5' : 'mt-4 md:mt-6'} ${TAB_ROW}`}>
          <button
            type="button"
            role="tab"
            id="song-tab-intro"
            aria-controls="song-panel-intro"
            aria-selected={!onAnalysis}
            onClick={() => selectTab('intro')}
            className={songTabClass(!onAnalysis)}
          >
            歌曲介紹
          </button>
          <button
            type="button"
            role="tab"
            id="song-tab-analysis"
            aria-controls="song-panel-analysis"
            aria-selected={onAnalysis}
            onClick={() => selectTab('analysis')}
            className={songTabClass(onAnalysis)}
          >
            MV 同步賞析
          </button>
        </div>
      )}

      {analysis && (
        <div id="song-panel-analysis" role="tabpanel" aria-labelledby="song-tab-analysis" hidden={!onAnalysis}>
          <SongAnalysisPanel data={analysis} songTitle={song.title} active={onAnalysis} />
        </div>
      )}

      <div id="song-panel-intro" role={hasAnalysis ? 'tabpanel' : undefined} aria-labelledby={hasAnalysis ? 'song-tab-intro' : undefined} hidden={onAnalysis}>
        <About data={data} />

        {timeline.length > 0 && (
          <Section title={song.video?.live || !song.video ? '演出與發行' : 'MV 與發行'}>
            <Timeline entries={timeline} params={params} />
          </Section>
        )}
        {talks.length > 0 && (
          <Section title="她在直播聊到這首歌" note={`${new Set(talks.map((talk) => talk.episode)).size} 集・${talks.length} 段`}>
            <SongTalks talks={talks} episodeDates={data.episodeDates} params={params} />
          </Section>
        )}
        {release && (
          <Section title="收在哪一張">
            <div className={`p-4 md:p-6 ${CARD}`}>
              <p className={`flex flex-wrap items-baseline gap-x-3 text-meta ${MUTED}`}>
                <span className="font-mono text-body font-bold tracking-tight tabular-nums text-foreground">{formatDate(release.date)}</span>
                <span>{release.label}</span>
                <span>第 {song.track} 首</span>
              </p>
              <h3 className="text-item">{release.title}</h3>
              <Editions release={release} />
            </div>
          </Section>
        )}
        {setlists.length > 0 && <SetlistSection setlists={setlists} />}
        {articles.length > 0 && (
          <Section title="專訪裡提到" note={articles.length > 1 ? `${articles.length} 篇` : undefined}>
            <ArticleListCard articles={articles} />
          </Section>
        )}

        <Section title="前後一首">
          <div className="grid grid-cols-2 gap-3 md:gap-4">
            {newer ? <NeighborTile song={newer} label="← 較新" /> : <span />}
            {older && <NeighborTile song={older} label="較舊 →" />}
          </div>
        </Section>
      </div>

      <VideoPlayer video={data.videos.find((video) => video.id === params.get('v'))} />
    </BrowsePage>
  );
}
