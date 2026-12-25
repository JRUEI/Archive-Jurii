'use client';

import { useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown, X } from 'lucide-react';
import { coverSong, formatDate, ROLE_LABEL, type Issue, type Release, type Song, type SongFacet } from '@/lib/songs-types';
import { scrollBehavior } from '@/lib/motion';
import { setQuery, useQuery, type QueryChanges } from '@/lib/use-query';
import { Chip, ChipRow } from './MediaPage';
import Modal from './Modal';
import { chipClass, MUTED, RULE, SectionHeading, TAG, TAG_ON_TINT, TEXT_BUTTON, TINT } from './PageParts';
import ReleaseJump from './ReleaseJump';
import VideoPlayer, { PlayLink } from './VideoPlayer';
import VideoThumb from './VideoThumb';

const UNVERIFIED = '待查';
const BUTTON = `${TEXT_BUTTON} bg-zinc-100 dark:bg-zinc-800`;
// 捲到定位時要讓開站頂和篩選列
const ANCHOR = 'scroll-mt-[calc(var(--header-h)+4.5rem)]';

/* ---------- 篩選 ---------- */

/** 一首歌在某個分類項目底下算哪幾類。有的歌同時算兩類（雙 center、擔任 center 也算有參加） */
function facetValues(facet: SongFacet, song: Song): string[] {
  if (facet.field === 'centers') return song.centers.length ? song.centers : [UNVERIFIED];
  const value = String(song[facet.field]);
  if (!Array.isArray(facet.options)) return [value];
  return facet.options.filter((option) => (option.match ?? [option.id]).includes(value)).map((option) => option.id);
}

function matches(song: Song, facets: SongFacet[], params: URLSearchParams, except?: SongFacet) {
  return facets.every((facet) => {
    const picked = params.get(facet.field);
    return facet === except || !picked || facetValues(facet, song).includes(picked);
  });
}

/** 選項與筆數。筆數照其他已選的條件算，0 筆的不列（已選中的除外，才取消得掉） */
function facetOptions(facet: SongFacet, songs: Song[], facets: SongFacet[], params: URLSearchParams) {
  const counts = new Map<string, number>();
  for (const song of songs) {
    if (!matches(song, facets, params, facet)) continue;
    for (const value of facetValues(facet, song)) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const picked = params.get(facet.field);
  if (picked && !counts.has(picked)) counts.set(picked, 0);

  const known = Array.isArray(facet.options) ? facet.options : undefined;
  const ids = known
    ? known.map((option) => option.id).filter((id) => counts.has(id))
    : [...counts.keys()].sort((a, b) => {
        if (a === UNVERIFIED || b === UNVERIFIED) return a === UNVERIFIED ? 1 : -1;
        return facet.options === 'values-desc' ? b.localeCompare(a) : counts.get(b)! - counts.get(a)!;
      });
  return ids.map((id) => ({ id, label: known?.find((option) => option.id === id)?.label ?? id, count: counts.get(id)! }));
}

/* ---------- 一首歌 ---------- */

function centerText(song: Song) {
  if (song.lineup === 'solo') return `${song.members?.[0]} 個人曲`;
  const prefix = song.lineup === 'unit' ? `${song.members?.length} 人小隊・` : song.lineup === 'joint' ? '三團合同・' : '';
  return `${prefix}center ${song.centers.join('、') || UNVERIFIED}`;
}

function singers(song: Song) {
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
  const linkClass = `${TEXT_BUTTON} -ml-3 mr-3 ${TAG_ON_TINT}`;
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
      <div className="flex flex-wrap">
        {song.longCount > 0 && (
          <Link href={`/songs/videos?song=${song.slug}`} className={linkClass}>影片 {song.longCount} 支</Link>
        )}
        {song.shortCount > 0 && (
          <Link href={`/songs/shorts?who=all&song=${song.slug}`} className={linkClass}>Shorts {song.shortCount} 支</Link>
        )}
        <a href={song.source} target="_blank" rel="noopener noreferrer" className={linkClass}>
          資料來源
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

function SongCard({ song, params, tag, shape = 'row', eager, hideTitle }: { song: Song; params: URLSearchParams; tag?: string; shape?: 'lead' | 'wide' | 'row'; eager?: boolean; hideTitle?: boolean }) {
  const open = params.get('open') === song.slug;
  const detailId = `song-${song.slug}`;
  const videoText = song.video?.live ? '現場版' : 'MV';
  return (
    // row：手機左圖右文，桌機上圖下文。lead 與 wide 在手機也是大圖
    <article className={shape === 'row' ? 'max-md:grid max-md:grid-cols-[9.5rem_minmax(0,1fr)] max-md:items-start max-md:gap-x-3' : ''}>
      {song.video ? (
        <PlayLink id={song.video.id} params={params} label={`播放《${song.title}》${videoText}`} className="block rounded-xl">
          <VideoThumb id={song.video.id} shape={shape === 'row' ? 'card' : 'lead'} eager={eager} />
        </PlayLink>
      ) : (
        <div className={`flex aspect-video items-center justify-center text-meta ${TINT} ${MUTED}`}>沒有影片</div>
      )}
      <div className={shape === 'row' ? 'min-w-0 md:pt-2' : 'pt-2'}>
        {!hideTitle && <h4 className={shape === 'row' ? 'text-body font-bold' : 'text-item'}>{song.title}</h4>}
        <p className={`flex flex-wrap gap-x-3 gap-y-0.5 text-meta ${MUTED}`}>
          <span className={`font-bold ${TAG}`}>{tag ?? ROLE_LABEL[song.role]}</span>
          <span>{centerText(song)}</span>
          {song.jurii === 'none' && <span>珠里依沒參加</span>}
          {song.video?.live && <span>沒有 MV，放現場版</span>}
        </p>
        {song.jurii === 'center' && (
          <p className="mt-1 inline-block rounded-full bg-brand-brown px-2.5 py-0.5 text-note font-bold text-brand-cream dark:bg-brand-tan dark:text-brand-ink">珠里依 center</p>
        )}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? detailId : undefined}
          aria-label={`《${song.title}》的詞曲與相關影片`}
          onClick={() => setQuery({ open: open ? undefined : song.slug }, 'replace')}
          className={`${TEXT_BUTTON} -ml-3 flex! w-fit ${TAG_ON_TINT}`}
        >
          詞曲・相關影片
          <ChevronDown size={16} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && <SongDetails song={song} id={detailId} />}
    </article>
  );
}

/* ---------- 一次發行 ---------- */

function EditionPanel({ release }: { release: Release }) {
  const [index, setIndex] = useState(0);
  const edition = release.editions[index];
  if (!edition) return null;
  return (
    <div className={`rounded-2xl border bg-white px-4 py-3 dark:bg-zinc-900 ${RULE}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span aria-hidden="true" className="text-meta font-bold">{release.kind === 'video' ? '版本' : 'Type'}</span>
        <div role="group" aria-label={`《${release.title}》的版本`} className="flex flex-wrap gap-1">
          {release.editions.map((item, n) => (
            <button key={item.catalogNo} type="button" aria-pressed={n === index} aria-label={item.type} onClick={() => setIndex(n)} className={`${chipClass(n === index)} min-w-11 justify-center`}>
              {item.type?.replace('Type ', '') ?? item.format.replace('枚組', ' 枚組')}
            </button>
          ))}
        </div>
      </div>
      <div aria-live="polite" className="mt-1 text-meta leading-reading">
        <p className="font-bold">{edition.label}・{edition.format}</p>
        <p className={MUTED}>{edition.bonus?.length ? `特典影像：${edition.bonus.join('、')}` : '沒有特典影像'}</p>
        <p className="flex flex-wrap items-center gap-x-4">
          <span className="tabular-nums">{edition.catalogNo}</span>
          <span className="tabular-nums">¥{edition.priceTaxIn.toLocaleString('en-US')}</span>
          <a href={edition.url} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 min-w-11 items-center gap-1 font-bold ${TAG_ON_TINT}`}>
            官網
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </p>
      </div>
    </div>
  );
}

/** 實體發行：主打大圖，桌機 c/w 放右邊；手機往下排 */
function ReleaseSection({ release, songs, params, eager }: { release: Release; songs: Song[]; params: URLSearchParams; eager: boolean }) {
  const lead = songs.find((song) => song.role === 'title' || song.role === 'lead') ?? songs[0];
  const others = songs.filter((song) => song !== lead);
  return (
    <section id={`r-${release.slug}`} className={`mt-8 ${ANCHOR}`}>
      <p className={`text-meta ${MUTED}`}>
        {release.label}・<span className="tabular-nums">{formatDate(release.date)}</span>
      </p>
      <h3 tabIndex={-1} className="mb-3 text-section outline-none">{release.title}</h3>
      <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:gap-6">
        <SongCard song={lead} params={params} shape="lead" eager={eager} hideTitle={lead.title === release.title} />
        <div className="grid content-start gap-4 md:row-span-2 md:gap-6">
          {others.slice(0, 2).map((song) => (
            <SongCard key={song.slug} song={song} params={params} />
          ))}
        </div>
        <div className="md:col-start-1">
          <EditionPanel release={release} />
        </div>
      </div>
      {others.length > 2 && (
        <div className="mt-4 grid gap-4 md:mt-6 md:grid-cols-3 md:gap-6">
          {others.slice(2).map((song) => (
            <SongCard key={song.slug} song={song} params={params} />
          ))}
        </div>
      )}
    </section>
  );
}

/** 一段時間內連著發的配信單曲併成一組，桌機並排 */
function DigitalSection({ songs, params }: { songs: Song[]; params: URLSearchParams }) {
  return (
    <section className="mt-8">
      <h3 className="mb-3 text-section">配信單曲</h3>
      <div className={`grid gap-6 ${songs.length > 2 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
        {songs.map((song) => (
          <div key={song.slug} id={`r-${song.slug}`} tabIndex={-1} className={`outline-none ${ANCHOR}`}>
            <SongCard song={song} params={params} tag={`配信 ${formatDate(song.date)}`} shape="wide" />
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
    <section className="mb-10 md:mb-(--space-600)">
      <h2 className={`border-b ${RULE}`}>
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-12 w-full cursor-pointer items-center gap-3 text-left text-section">
          <span className="tabular-nums">{year}</span>
          <span className={`text-meta font-normal ${MUTED}`}>{issues.length} 次發行・{songCount} 首</span>
          <ChevronDown size={20} aria-hidden="true" className={`ml-auto shrink-0 transition-transform ${MUTED} ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      {open ? (
        <YearBody issues={issues} params={params} first={first} />
      ) : (
        // 收起來的年份仍看得到發了什麼：手機橫向滑，桌機一列五張
        <ul className="mt-3 grid auto-cols-[9.25rem] grid-flow-col gap-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none] max-md:-mx-4 max-md:px-4 max-md:sm:-mx-6 max-md:sm:px-6 md:mt-4 md:grid-flow-row md:grid-cols-5 md:gap-4">
          {issues.map((issue) => {
            const cover = coverSong(issue);
            return (
              <li key={issue.slug}>
                <button type="button" onClick={() => onPick(issue.slug)} className="block w-full cursor-pointer rounded-xl text-left focus-visible:-outline-offset-2">
                  {cover.video && <VideoThumb id={cover.video.id} />}
                  <span className="mt-1.5 block text-meta font-bold">{issue.title}</span>
                  <span className={`block text-note ${MUTED}`}>{issue.label}・<span className="tabular-nums">{formatDate(issue.date).slice(5)}</span></span>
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
  const formats = ['Blu-ray', 'DVD'].filter((format) => release.editions.some((edition) => edition.format.includes(format)));
  return (
    <div id={`r-${release.slug}`} className={`border-b ${RULE} ${ANCHOR}`}>
      <h3 className="text-body">
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-16 w-full cursor-pointer items-center gap-3 py-2 text-left">
          <span className="min-w-0 flex-1">
            <span className="block font-bold break-normal">{release.title}</span>
            <span className={`block text-meta ${MUTED}`}>
              <span className="tabular-nums">{formatDate(release.date)}</span>・{formats.join('、')}・{release.editions.length} 種版本
            </span>
          </span>
          <ChevronDown size={16} aria-hidden="true" className={`shrink-0 transition-transform ${MUTED} ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      {open && <div className="pb-4"><EditionPanel release={release} /></div>}
    </div>
  );
}

/* ---------- 整頁 ---------- */

type SheetName = 'jump' | 'filter';

const SHEET = 'mt-auto mb-0 w-full max-w-none overflow-y-auto rounded-t-2xl bg-white px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] dark:bg-zinc-900 md:rounded-2xl md:border md:border-zinc-200 md:px-6 md:backdrop:bg-black/30 dark:md:border-zinc-800';
// 手機都從底下升起。桌機：篩選貼在工具列右下；跳到發行東西多，放畫面中間才排得下
const SHEET_PLACE: Record<SheetName, string> = {
  jump: 'max-h-[85dvh] md:m-auto md:max-h-[calc(100dvh-2rem)] md:w-[calc(100vw-3rem)] md:max-w-5xl md:pb-3',
  filter: 'max-h-[78dvh] md:mt-(--sheet-top) md:mr-(--sheet-right) md:mb-auto md:ml-auto md:max-h-[calc(100dvh-var(--sheet-top)-1rem)] md:w-[42rem]',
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

export default function SongsIndex({ songs, releases, facets }: { songs: Song[]; releases: Release[]; facets: SongFacet[] }) {
  const params = useQuery();
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [sheet, setSheet] = useState<{ name: SheetName; style: CSSProperties; current?: string } | null>(null);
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
    const bar = toolbarRef.current!.getBoundingClientRect();
    const current = name === 'jump' ? findCurrent([...issues, ...discs].map((item) => item.slug), jumpedRef.current) : undefined;
    setSheet({ name, current, style: { '--sheet-top': `${bar.bottom + 8}px`, '--sheet-right': `${document.documentElement.clientWidth - bar.right}px` } as CSSProperties });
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

  const facetChips = (facet: SongFacet) =>
    facetOptions(facet, songs, facets, params).map(({ id, label, count }) => (
      <Chip key={id} on={params.get(facet.field) === id} count={count} onClick={() => toggleFacet(facet.field, id)}>{label}</Chip>
    ));
  const pickedLabel = (facet: SongFacet) => {
    const id = params.get(facet.field)!;
    return (Array.isArray(facet.options) && facet.options.find((option) => option.id === id)?.label) || id;
  };

  const playing = songs.find((song) => song.video && song.video.id === params.get('v'));

  return (
    <>
      {/* 手機：分類隨頁面捲走，只留「跳到／篩選」黏在站頂。桌機併成一列一起黏 */}
      <div ref={toolbarRef} className="contents md:sticky md:top-(--header-h) md:z-10 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-x-4 md:bg-background md:py-3">
        <div className="pt-3 md:pt-0">
          <ChipRow label={roleFacet.label}>
            <Chip on={!params.get(roleFacet.field)} count={songs.filter((song) => matches(song, facets, params, roleFacet)).length} onClick={() => setFilter({ [roleFacet.field]: undefined })}>
              全部
            </Chip>
            {facetChips(roleFacet)}
          </ChipRow>
        </div>
        <div className="flex items-center gap-2 bg-background py-1.5 max-md:sticky max-md:top-(--header-h) max-md:z-10 md:py-0">
          {(['jump', 'filter'] as const).map((name) => (
            <button key={name} type="button" aria-haspopup="dialog" aria-expanded={sheet?.name === name} onClick={(event) => showSheet(name, event.currentTarget)} className={BUTTON}>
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
          <div className="mt-2 grid gap-4 md:grid-cols-3 md:gap-x-6 md:gap-y-8">
            {shown.map((song) => {
              const release = releases.find((item) => item.slug === song.release);
              const from = release ? `${release.label.replace(' 單曲', '')} ${ROLE_LABEL[song.role]}` : ROLE_LABEL[song.role];
              return <SongCard key={song.slug} song={song} params={params} tag={`${from}・${song.date ? formatDate(song.date) : song.year}`} />;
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
              <section>
                <SectionHeading note={`${discs.length} 套`}>演唱會 DVD／BD</SectionHeading>
                <div className="mt-2 grid grid-cols-1 items-start gap-x-8 md:grid-cols-2">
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
        <Modal
          label={sheet.name === 'jump' ? '跳到發行' : '篩選歌曲'}
          onClose={() => setSheet(null)}
          style={sheet.style}
          className={`${SHEET} ${SHEET_PLACE[sheet.name]}`}
        >
          <div className="sticky top-0 z-[1] flex items-center justify-between bg-white py-3 dark:bg-zinc-900">
            <h2 className="text-item">{sheet.name === 'jump' ? '跳到發行' : '篩選歌曲'}</h2>
            <button type="button" onClick={() => setSheet(null)} className={BUTTON}>{sheet.name === 'jump' ? '關閉' : `看 ${shown.length} 首`}</button>
          </div>
          {sheet.name === 'filter' ? (
            <>
              {facets.map((facet) => (
                <div key={facet.field} role="group" aria-label={facet.label} className="py-1.5">
                  <p aria-hidden="true" className={`text-meta ${MUTED}`}>{facet.label}</p>
                  <div className="-ml-1 flex flex-wrap gap-1">{facetChips(facet)}</div>
                </div>
              ))}
              <p className={`py-2 text-meta ${MUTED}`}>可以同時選好幾項，數字會跟著變；再按一次取消。</p>
            </>
          ) : (
            <ReleaseJump
              years={years.map((year) => ({ year, issues: issues.filter((issue) => issueYear(issue) === year) }))}
              discs={discs}
              current={sheet.current}
              onPick={goToRelease}
            />
          )}
        </Modal>
      )}

      <VideoPlayer
        video={playing?.video && { id: playing.video.id, title: `${playing.title}${playing.video.live ? '（現場版）' : ' MV'}`, meta: `${centerText(playing)}・${formatDate(playing.date)}` }}
      />
    </>
  );
}
