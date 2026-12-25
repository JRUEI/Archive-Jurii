'use client';

import { useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, X } from 'lucide-react';
import { coverSong, formatDate, ROLE_LABEL, type Edition, type Issue, type Release, type Song, type SongFacet } from '@/lib/songs-types';
import { scrollBehavior } from '@/lib/motion';
import { setQuery, useQuery, type QueryChanges } from '@/lib/use-query';
import { Chip, ChipRow } from './MediaPage';
import Modal from './Modal';
import { CARD, chipClass, GOLD_LINK, MUTED, OUTLINE_BUTTON, RULE, SectionHeading, TAG_ON_TINT, TEXT_BUTTON } from './PageParts';
import ReleaseJump, { DiscTitle } from './ReleaseJump';
import SongCard, { centerText, NoVideo, SongLink } from './SongCard';
import SongFilter, { facetOptions, matches } from './SongFilter';
import VideoPlayer from './VideoPlayer';
import VideoThumb from './VideoThumb';

// 捲到定位時要讓開站頂和篩選列
const ANCHOR = 'scroll-mt-[calc(var(--header-h)+4.5rem)]';
/** 三首一列的歌曲格 */
const SONG_GRID = 'grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6';

/* ---------- 一次發行 ---------- */

/** 品番、價格、官網 */
function EditionSpecs({ edition }: { edition: Edition }) {
  return (
    <span className={`flex flex-wrap items-center gap-x-4.5 ${MUTED}`}>
      <span className="font-mono tracking-tight tabular-nums">{edition.catalogNo}</span>
      <span className="font-mono tracking-tight tabular-nums">¥{edition.priceTaxIn.toLocaleString('en-US')}</span>
      <a href={edition.url} target="_blank" rel="noopener noreferrer" aria-label={`${edition.label} ${edition.type ?? edition.format} 官網`} className={GOLD_LINK}>
        官網
        <ArrowUpRight size={14} aria-hidden="true" />
      </a>
    </span>
  );
}

/** 單曲、專輯的各版本，一次看一版 */
export function Editions({ release }: { release: Release }) {
  const [index, setIndex] = useState(0);
  const edition = release.editions[index];
  if (!edition) return null;
  return (
    <div className={`mt-2 border-t pt-2 text-meta ${RULE}`}>
      <div className="flex flex-wrap items-center gap-x-2">
        <b aria-hidden="true">版本</b>
        <div role="group" aria-label={`《${release.title}》的版本`} className="flex flex-wrap gap-0.5">
          {release.editions.map((item, n) => (
            <button key={item.catalogNo} type="button" aria-pressed={n === index} aria-label={item.type} onClick={() => setIndex(n)} className={`${chipClass(n === index)} min-w-11 justify-center`}>
              {item.type?.replace('Type ', '') ?? item.format.replace('枚組', ' 枚組')}
            </button>
          ))}
        </div>
      </div>
      <div aria-live="polite">
        <p className="font-bold">
          {edition.label}・{edition.format}
        </p>
        <p className={MUTED}>{edition.bonus?.length ? `特典影像：${edition.bonus.join('、')}` : '沒有特典影像'}</p>
        <EditionSpecs edition={edition} />
      </div>
    </div>
  );
}

/** 實體發行：主打大圖和版本在左，c/w 在右；手機往下排 */
function ReleaseSection({ release, songs, params, eager }: { release: Release; songs: Song[]; params: URLSearchParams; eager: boolean }) {
  const lead = songs.find((song) => song.role === 'title' || song.role === 'lead') ?? songs[0];
  const others = songs.filter((song) => song !== lead);
  return (
    <section id={`r-${release.slug}`} className={`mt-3 p-4 md:p-6 ${CARD} ${ANCHOR}`}>
      <p className={`flex flex-wrap items-baseline gap-x-3 text-meta ${MUTED}`}>
        <span className="font-mono text-body font-bold tracking-tight tabular-nums text-foreground">{formatDate(release.date)}</span>
        <span>{release.label}</span>
      </p>
      <h3 tabIndex={-1} className="mb-3 text-section outline-none">
        {/* 主打歌跟發行同名時，歌名不再寫一次，單曲頁從這裡進 */}
        {lead.title === release.title ? <SongLink song={lead} /> : release.title}
      </h3>
      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <SongCard song={lead} params={params} shape="lead" eager={eager} hideTitle={lead.title === release.title} />
          <Editions release={release} />
        </div>
        <div className="grid grid-cols-1 gap-4">
          {others.slice(0, 2).map((song) => (
            <SongCard key={song.slug} song={song} params={params} />
          ))}
        </div>
      </div>
      {others.length > 2 && (
        <div className={`mt-4 md:mt-5 ${SONG_GRID}`}>
          {others.slice(2).map((song) => (
            <SongCard key={song.slug} song={song} params={params} />
          ))}
        </div>
      )}
    </section>
  );
}

/** 一段時間內連著發的配信單曲併成一張卡片 */
function DigitalSection({ songs, params }: { songs: Song[]; params: URLSearchParams }) {
  return (
    <section className={`mt-3 p-4 md:p-6 ${CARD}`}>
      <h3 className="mb-3 text-section">配信單曲</h3>
      <div className={SONG_GRID}>
        {songs.map((song) => (
          <div key={song.slug} id={`r-${song.slug}`} tabIndex={-1} className={`outline-none ${ANCHOR}`}>
            <SongCard song={song} params={params} shape="wide" showDate />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- 年份 ---------- */

/** 實體發行加上配信單曲（沒有收進任何一張的歌自成一次發行），新的在前 */
function listIssues(songs: Song[], releases: Release[]): Issue[] {
  const discs = releases
    .filter((release) => release.kind !== 'video')
    .map((release): Issue => ({
      slug: release.slug,
      title: release.title,
      label: release.label,
      date: release.date,
      release,
      songs: songs.filter((song) => song.release === release.slug).sort((a, b) => (a.track ?? 0) - (b.track ?? 0)),
    }));
  const digitals = songs
    .filter((song) => !song.release)
    .map((song): Issue => ({ slug: song.slug, title: song.title, label: '配信', date: song.date ?? `${song.year}`, songs: [song] }));
  return [...discs, ...digitals].filter((issue) => issue.songs.length > 0).sort((a, b) => b.date.localeCompare(a.date));
}

const issueYear = (issue: Issue) => issue.date.slice(0, 4);

function YearBody({ issues, params, first }: { issues: Issue[]; params: URLSearchParams; first: boolean }) {
  const groups: Issue[][] = [];
  for (const issue of issues) {
    const last = groups.at(-1);
    if (!issue.release && last && !last[0].release) last.push(issue);
    else groups.push([issue]);
  }
  return groups.map((group, index) =>
    group[0].release ? (
      <ReleaseSection key={group[0].slug} release={group[0].release} songs={group[0].songs} params={params} eager={first && index === 0} />
    ) : (
      <DigitalSection key={group[0].slug} songs={group.flatMap((issue) => issue.songs)} params={params} />
    ),
  );
}

function YearSection({ year, issues, open, params, first, onToggle, onPick }: { year: string; issues: Issue[]; open: boolean; params: URLSearchParams; first: boolean; onToggle: () => void; onPick: (slug: string) => void }) {
  const songCount = issues.reduce((sum, issue) => sum + issue.songs.length, 0);
  return (
    <section className="mt-5 md:mt-7">
      <h2>
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-12 w-full cursor-pointer items-center gap-3 text-left text-section">
          <span className="font-mono tracking-tight tabular-nums">{year}</span>
          <span className={`text-meta font-normal ${MUTED}`}>{issues.length} 次發行・{songCount} 首</span>
          <ChevronDown size={20} aria-hidden="true" className={`ml-auto shrink-0 transition-transform ${MUTED} ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      {open ? (
        <YearBody issues={issues} params={params} first={first} />
      ) : (
        // 收起來的年份仍看得到發了什麼：手機橫向滑，桌機一列五張
        <ul className="mt-1 grid auto-cols-[9.25rem] grid-flow-col gap-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none] max-md:-mx-4 max-md:scroll-px-4 max-md:px-4 max-md:sm:-mx-6 max-md:sm:px-6 md:grid-flow-row md:grid-cols-5 md:gap-4">
          {issues.map((issue) => {
            const cover = coverSong(issue);
            return (
              <li key={issue.slug}>
                <button type="button" onClick={() => onPick(issue.slug)} className="group block w-full cursor-pointer rounded-[10px] text-left focus-visible:-outline-offset-2">
                  {cover.video ? <VideoThumb id={cover.video.id} /> : <NoVideo />}
                  <span className="mt-1.5 block text-meta font-bold transition-colors group-hover:text-brand-ochre dark:group-hover:text-brand-yellow">{issue.title}</span>
                  <span className={`block text-meta ${MUTED}`}>{issue.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function DiscRow({ release, open, onToggle }: { release: Release; open: boolean; onToggle: () => void }) {
  return (
    <div id={`r-${release.slug}`} className={`border-b last:border-b-0 ${RULE} ${ANCHOR}`}>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="grid min-h-14 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-2.5 text-left transition-colors hover:text-brand-ochre focus-visible:-outline-offset-2 dark:hover:text-brand-yellow md:grid-cols-[7rem_minmax(0,1fr)_auto]"
        >
          <span className={`font-mono text-meta tracking-tight tabular-nums ${MUTED}`}>{formatDate(release.date)}</span>
          <b className="text-body break-normal max-md:col-start-1"><DiscTitle title={release.title} /></b>
          <ChevronDown size={20} aria-hidden="true" className={`shrink-0 transition-transform max-md:col-start-2 max-md:row-span-2 max-md:row-start-1 ${MUTED} ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      {open && (
        <ul className="pb-3 text-meta md:pl-32">
          {release.editions.map((edition) => (
            <li key={edition.catalogNo} className="flex flex-wrap items-center justify-between gap-x-5 max-md:py-1.5">
              <span>
                <b>
                  {edition.label}・{edition.format.replace('枚組', ' 枚組')}
                </b>
                {!!edition.bonus?.length && <span className={`block ${MUTED}`}>特典影像：{edition.bonus.join('、')}</span>}
              </span>
              <EditionSpecs edition={edition} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- 整頁 ---------- */

type SheetName = 'jump' | 'filter';

// 手機都從底下升起，桌機放畫面中間
const SHEET = 'mt-auto mb-0 w-full max-w-none rounded-t-2xl bg-white dark:bg-zinc-900 md:m-auto md:rounded-2xl md:border md:border-zinc-200 dark:md:border-zinc-800';
const SHEET_SIZE: Record<SheetName, string> = {
  jump: 'max-h-[85dvh] overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:max-h-[calc(100dvh-2rem)] md:w-[calc(100vw-3rem)] md:max-w-5xl md:px-6 md:pb-3 md:backdrop:bg-black/30',
  filter: 'flex max-h-[88dvh] flex-col overflow-hidden md:max-h-[calc(100dvh-3rem)] md:w-[760px]',
};

/** 正在看的是哪一張：壓在「跳過去會停的那條線」上的；線剛好落在空隙時，取畫面上緊接著的下一張 */
function findCurrent(slugs: string[], jumped?: string) {
  const items = slugs.flatMap((slug) => {
    const element = document.getElementById(`r-${slug}`);
    if (!element) return [];
    const { top, bottom } = element.getBoundingClientRect();
    return [{ slug, top, bottom, line: parseFloat(getComputedStyle(element).scrollMarginTop) + 8 }];
  });
  const last = items.find((item) => item.slug === jumped);
  // 頁尾那幾張捲不到線上，剛跳過去的還看得到就算它
  const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  if (last && atEnd && last.top < window.innerHeight && last.bottom > last.line) return last.slug;
  const on = items.filter((item) => item.top <= item.line && item.bottom > item.line);
  const near = on.length ? on : items.filter((item) => item.top > item.line && item.top < window.innerHeight * 0.75);
  // 並排的那幾張一樣高，剛跳過去的優先
  return (near.find((item) => item.slug === jumped) ?? near.sort((a, b) => a.top - b.top)[0])?.slug;
}

export default function SongsIndex({ songs, releases, facets, portraits }: { songs: Song[]; releases: Release[]; facets: SongFacet[]; portraits: Record<string, string> }) {
  const params = useQuery();
  const [sheet, setSheet] = useState<{ name: SheetName; current?: string } | null>(null);
  const jumpedRef = useRef<string>(undefined);

  const [roleFacet, ...otherFacets] = facets;
  const activeFacets = facets.filter((facet) => params.get(facet.field));
  const activeOthers = otherFacets.filter((facet) => params.get(facet.field));
  const shown = songs.filter((song) => matches(song, facets, params));

  const issues = listIssues(songs, releases);
  const years = [...new Set(issues.map(issueYear))];
  const discs = releases.filter((release) => release.kind === 'video');
  const openYears = params.has('y') ? params.get('y')!.split(',') : [years[0]];
  // 網址裡 y 只在跟預設（只開最新一年）不同時才出現；全部收起記成 none
  const yearQuery = (list: string[]) => (list.length === 1 && list[0] === years[0] ? undefined : list.join(',') || 'none');

  const showSheet = (name: SheetName, trigger: HTMLElement) => {
    // Safari 點按鈕不會給焦點，先給它，對話框關掉時才回得來
    trigger.focus({ preventScroll: true });
    const current = name === 'jump' ? findCurrent([...issues, ...discs].map((item) => item.slug), jumpedRef.current) : undefined;
    setSheet({ name, current });
  };

  const setFilter = (changes: QueryChanges) => {
    setQuery({ ...changes, open: undefined });
    // 已經捲到下面時，換條件後回到結果開頭
    const top = document.getElementById('song-results');
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView();
  };
  const toggleFacet = (field: string, id: string) => setFilter({ [field]: params.get(field) === id ? undefined : id });
  const clearAll = Object.fromEntries(facets.map((facet) => [facet.field, undefined]));

  const goToRelease = (slug: string) => {
    jumpedRef.current = slug;
    setSheet(null);
    const issue = issues.find((item) => item.slug === slug);
    const open = issue && !openYears.includes(issueYear(issue)) ? yearQuery([...openYears.filter((year) => year !== 'none'), issueYear(issue)]) : params.get('y') ?? undefined;
    const changes = { ...clearAll, y: open, disc: issue ? params.get('disc') ?? undefined : slug };
    // 正在篩選時跳走等於清掉條件，留一筆紀錄讓上一頁回得來
    setQuery(changes, activeFacets.length ? 'push' : 'replace');
    // 等那一年展開、對話框關好再捲
    setTimeout(() => {
      const target = document.getElementById(`r-${slug}`);
      if (!target) return;
      target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
      const focusTarget = target.matches('[tabindex]') ? target : target.querySelector<HTMLElement>('h3[tabindex], button');
      focusTarget?.focus({ preventScroll: true });
    }, 0);
  };

  const pickedLabel = (facet: SongFacet) => {
    const id = params.get(facet.field)!;
    return (Array.isArray(facet.options) && facet.options.find((option) => option.id === id)?.label) || id;
  };

  const playing = songs.find((song) => song.video && song.video.id === params.get('v'));

  return (
    <>
      {/* 手機：分類隨頁面捲走，只留「跳到／篩選」黏在站頂。桌機併成一列一起黏 */}
      <div className="contents md:sticky md:top-(--header-h) md:z-10 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-x-4 md:bg-background md:py-2.5">
        <div className="pt-3 md:pt-0">
          <ChipRow label={roleFacet.label}>
            <Chip on={!params.get(roleFacet.field)} count={songs.filter((song) => matches(song, facets, params, roleFacet)).length} onClick={() => setFilter({ [roleFacet.field]: undefined })}>
              全部
            </Chip>
            {facetOptions(roleFacet, songs, facets, params)
              .filter(({ id, count }) => count > 0 || params.get(roleFacet.field) === id)
              .map(({ id, label, count }) => (
                <Chip key={id} on={params.get(roleFacet.field) === id} count={count} onClick={() => toggleFacet(roleFacet.field, id)}>{label}</Chip>
              ))}
          </ChipRow>
        </div>
        <div className="flex items-center gap-2 bg-background py-1.5 max-md:sticky max-md:top-(--header-h) max-md:z-10 md:py-0">
          {(['jump', 'filter'] as const).map((name) => (
            <button key={name} type="button" aria-haspopup="dialog" aria-expanded={sheet?.name === name} onClick={(event) => showSheet(name, event.currentTarget)} className={OUTLINE_BUTTON}>
              {name === 'jump' ? '跳到發行' : '篩選'}
              {name === 'filter' && activeOthers.length > 0 && <span className={`tabular-nums ${TAG_ON_TINT}`}>{activeOthers.length}</span>}
              <ChevronDown size={16} aria-hidden="true" className="shrink-0" />
            </button>
          ))}
          <p role="status" className={`ml-auto text-meta whitespace-nowrap tabular-nums md:ml-1 ${MUTED}`}>{shown.length} 首</p>
        </div>
        {activeOthers.length > 0 && (
          <div role="group" aria-label="已選的條件" className="flex flex-wrap gap-1 md:col-span-2 md:mt-1">
            {activeOthers.map((facet) => (
              <Chip key={facet.field} on label={`取消 ${facet.label}：${pickedLabel(facet)}`} onClick={() => setFilter({ [facet.field]: undefined })}>
                {facet.label}：{pickedLabel(facet)}
                <X size={14} aria-hidden="true" />
              </Chip>
            ))}
            <button type="button" onClick={() => setFilter(clearAll)} className={TEXT_BUTTON}>全部清除</button>
          </div>
        )}
      </div>

      <div id="song-results" className={`pt-2 ${ANCHOR}`}>
        {activeFacets.length > 0 ? (
          <div className={`mt-2 ${SONG_GRID}`}>
            {shown.map((song) => {
              const release = releases.find((item) => item.slug === song.release);
              const from = release ? `${release.label.replace(' 單曲', '')} ${ROLE_LABEL[song.role]}` : ROLE_LABEL[song.role];
              return <SongCard key={song.slug} song={song} params={params} tag={from} showDate />;
            })}
            {shown.length === 0 && <p className={`text-body md:col-span-3 ${MUTED}`}>沒有同時符合這些條件的歌。</p>}
          </div>
        ) : (
          <>
            {years.map((year, index) => {
              const open = openYears.includes(year);
              return (
                <YearSection
                  key={year}
                  year={year}
                  issues={issues.filter((issue) => issueYear(issue) === year)}
                  open={open}
                  params={params}
                  first={index === 0}
                  onToggle={() => setQuery({ y: yearQuery(open ? openYears.filter((item) => item !== year) : [...openYears.filter((item) => item !== 'none'), year]) }, 'replace')}
                  onPick={goToRelease}
                />
              );
            })}
            {discs.length > 0 && (
              <section className="mt-9 md:mt-11">
                <SectionHeading note={`${discs.length} 套`} className="mb-3">演唱會 DVD／BD</SectionHeading>
                <div className={`px-4 py-0.5 md:px-6 md:py-1 ${CARD}`}>
                  {discs.map((release) => (
                    <DiscRow key={release.slug} release={release} open={params.get('disc') === release.slug} onToggle={() => setQuery({ disc: params.get('disc') === release.slug ? undefined : release.slug }, 'replace')} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {sheet && (
        <Modal label={sheet.name === 'jump' ? '跳到發行' : '篩選歌曲'} onClose={() => setSheet(null)} className={`${SHEET} ${SHEET_SIZE[sheet.name]}`}>
          {sheet.name === 'filter' ? (
            <SongFilter songs={songs} facets={facets} params={params} portraits={portraits} total={shown.length} onToggle={toggleFacet} onClear={() => setFilter(clearAll)} onClose={() => setSheet(null)} />
          ) : (
            <>
              <div className="sticky top-0 z-[1] flex items-center justify-between bg-white py-3 dark:bg-zinc-900">
                <h2 className="text-item">跳到發行</h2>
                <button type="button" onClick={() => setSheet(null)} className={`${TEXT_BUTTON} bg-zinc-100 dark:bg-zinc-800`}>關閉</button>
              </div>
              <ReleaseJump
                years={years.map((year) => ({ year, issues: issues.filter((issue) => issueYear(issue) === year) }))}
                discs={discs}
                current={sheet.current}
                onPick={goToRelease}
              />
            </>
          )}
        </Modal>
      )}

      <VideoPlayer
        video={playing?.video && { id: playing.video.id, title: `${playing.title}${playing.video.live ? '（現場版）' : ' MV'}`, meta: `${centerText(playing)}・${formatDate(playing.date)}` }}
      />
    </>
  );
}
