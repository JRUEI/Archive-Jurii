'use client';

import { Fragment, memo, useEffect, useRef, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { extractYouTubeId, formatDuration, parseDate, timeToSeconds, weekdayOf } from '@/lib/format';
import type { EpisodeListItem, EpisodeSection } from '@/lib/markdown';
import { formatSeconds } from '@/lib/songs-types';
import { useCurrentSection } from '@/lib/use-current-section';
import { chipClass, MUTED, RULE, TAG } from './PageParts';

export type MonthGroup = {
  key: string;
  year: number;
  month: number;
  episodes: EpisodeListItem[];
};

/** YouTube 找不到影片時不是壞圖，而是回一張 120 寬的灰底圖，所以要看實際寬度 */
const MISSING_THUMB_WIDTH = 120;

function thumbUrl(episode: EpisodeListItem) {
  if (episode.thumbFile) return `${process.env.NEXT_PUBLIC_BASE_PATH}/episode-thumbs/${episode.thumbFile}`;
  const videoId = extractYouTubeId(episode.youtubeUrl);
  // 不用 srcSet：瀏覽器會依倍率換算 naturalWidth，就分不出那張灰底圖
  return videoId && `https://i.ytimg.com/vi_webp/${videoId}/${episode.isLead ? 'sddefault' : 'mqdefault'}.webp`;
}

/** 一集的畫面。日期底圖一直墊在下面，圖確定拿到了才蓋上去；影片下架、抓不到圖，就維持日期 */
function EpisodeThumb({ episode, shown, onShown, className }: { episode: EpisodeListItem; shown: boolean; onShown: (shown: boolean) => void; className: string }) {
  const { month, day } = parseDate(episode.date);
  const src = thumbUrl(episode);
  const check = (image: HTMLImageElement) => onShown(image.naturalWidth > MISSING_THUMB_WIDTH);
  return (
    <div className={`date-tile relative overflow-hidden bg-brand-tan/30 dark:bg-brand-brown/20 ${className}`}>
      <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center">
        <b className="font-mono tabular-nums">
          {String(month).padStart(2, '0')}/{String(day).padStart(2, '0')}
        </b>
        <span className={MUTED}>週{weekdayOf(episode.date)}</span>
      </div>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element -- 靜態匯出沒有圖片最佳化伺服器
        <img
          // 圖可能在 React 接手之前就載完了，那時 onLoad 不會再觸發
          ref={(image) => {
            if (image?.complete && image.naturalWidth) check(image);
          }}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={(event) => check(event.currentTarget)}
          onError={() => onShown(false)}
          className={`absolute inset-0 h-full w-full object-cover ${shown ? '' : 'opacity-0'}`}
        />
      )}
    </div>
  );
}

/** 切好詞的標題：只在詞與詞之間換行 */
function Words({ parts }: { parts: string[] }) {
  return parts.map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

/** 一列「時間 標題」，點了直接到那一段 */
function SectionRow({ episode, section, index, className = '', withTag }: { episode: EpisodeListItem; section: EpisodeSection; index: number; className?: string; withTag?: boolean }) {
  const large = episode.isLead && !withTag;
  return (
    <li className={className}>
      <Link
        href={`/episodes/${episode.id}#section-${index + 1}`}
        className={`relative z-[1] -mx-1.5 flex items-baseline gap-2.5 rounded-md px-1.5 text-zinc-700 transition-colors hover:bg-brand-yellow/12 hover:text-foreground dark:text-zinc-300 ${
          large ? 'py-[3px] text-body md:py-1.5' : withTag ? 'py-1 text-meta max-md:py-[5px]' : 'py-px text-meta md:py-0.5'
        }`}
      >
        {section.time && (
          <span className={`min-w-[3em] shrink-0 font-mono text-meta tracking-tight tabular-nums md:text-right ${episode.endSeconds >= 3600 ? 'md:min-w-[4.1em]' : ''} ${MUTED}`}>
            {formatSeconds(timeToSeconds(section.time))}
          </span>
        )}
        {withTag && section.tag && <span className={`min-w-[3.6em] shrink-0 ${TAG}`}>{section.tag}</span>}
        <span className={`min-w-0 ${withTag ? '' : large ? 'max-md:truncate' : 'truncate'}`}>{section.title}</span>
      </Link>
    </li>
  );
}

/** 前半場或後半場的幾個話題。桌機在畫面左右兩側，手機接在標題下面 */
function SideTopics({ episode, half }: { episode: EpisodeListItem; half: 'first' | 'second' }) {
  const topics = episode.sideTopics.filter((topic) => topic.half === half);
  const middle = Math.floor(episode.endSeconds / 2);
  const isFirst = half === 'first';
  return (
    <div className={`min-w-0 min-[68.75rem]:row-start-1 ${isFirst ? 'min-[68.75rem]:col-start-1' : 'min-[68.75rem]:col-start-3'} ${episode.isLead ? 'md:self-stretch' : ''}`}>
      {episode.isLead && topics.length > 0 && (
        <p className={`mb-2 border-b pb-2.5 text-meta tabular-nums max-md:hidden ${RULE} ${MUTED}`}>
          <b className="mr-2 text-foreground">{isFirst ? '前半' : '後半'}</b>
          {isFirst ? `0:00–${formatSeconds(middle)}` : `${formatSeconds(middle)}–${formatSeconds(episode.endSeconds)}`}
        </p>
      )}
      {topics.length > 0 && (
        <ul>
          {topics.map(({ index, show }) => (
            <SectionRow
              key={index}
              episode={episode}
              section={episode.sections[index]}
              index={index}
              className={show === 'wide' ? 'max-md:hidden' : show === 'narrow' ? 'md:hidden' : ''}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

/** 展開後的完整目錄，左欄前半、右欄後半 */
function AllSections({ episode, id }: { episode: EpisodeListItem; id: string }) {
  const rows = episode.sections.map((section, index) => ({ section, index }));
  const late = rows.findIndex(({ section }) => timeToSeconds(section.time ?? '') >= episode.endSeconds / 2);
  // 時間碼缺漏時分不出前後半，就對半切
  const split = late > 0 ? late : Math.ceil(rows.length / 2);
  return (
    <div id={id} className={`mt-2 border-t pt-2 md:col-span-full md:mt-3.5 md:grid md:grid-cols-2 md:gap-x-10 md:pt-3 ${RULE}`}>
      {[rows.slice(0, split), rows.slice(split)].map((half, column) => (
        <ol key={column}>
          {half.map(({ section, index }) => (
            <SectionRow key={index} episode={episode} section={section} index={index} withTag />
          ))}
        </ol>
      ))}
    </div>
  );
}

/* 三種寬度：手機一欄；md 起畫面在上、話題在下兩欄；1100 起畫面置中、話題在左右 */
const LAYOUT = {
  lead: {
    card: 'mb-1 rounded-2xl border bg-white px-4 pb-3 dark:bg-zinc-900 md:mb-0 md:grid md:grid-cols-2 md:gap-x-7 md:p-6 min-[68.75rem]:grid-cols-[minmax(0,1fr)_420px_minmax(0,1fr)]',
    main: 'md:col-span-2 md:mx-auto md:mb-5 md:w-full md:max-w-[560px] md:text-center min-[68.75rem]:col-span-1 min-[68.75rem]:col-start-2 min-[68.75rem]:row-start-1 min-[68.75rem]:mb-0',
    thumb: '-mx-4 aspect-2/1 rounded-t-[15px] md:mx-0 md:aspect-video md:rounded-[10px]',
    meta: 'mt-3 min-h-8 gap-x-2.5 md:mt-3.5 md:min-h-[34px] md:justify-center md:gap-x-3',
    date: 'text-item md:text-section',
    title: 'mt-0.5 text-section md:mt-1',
  },
  normal: {
    card: 'max-md:border-b max-md:py-2.5 max-md:last:border-b-0 md:mt-2 md:grid md:grid-cols-2 md:items-center md:gap-x-7 md:rounded-2xl md:border md:bg-white md:px-4 md:py-[11px] md:dark:bg-zinc-900 min-[68.75rem]:grid-cols-[minmax(0,1fr)_400px_minmax(0,1fr)] min-[68.75rem]:gap-x-[18px] min-[75rem]:grid-cols-[minmax(0,1fr)_456px_minmax(0,1fr)] min-[75rem]:gap-x-6 min-[75rem]:px-5',
    main: 'grid grid-cols-[96px_minmax(0,1fr)] items-center gap-x-3 md:col-span-2 md:grid-cols-[150px_minmax(0,1fr)] md:gap-x-4 md:max-[68.75rem]:mb-2.5 min-[68.75rem]:col-span-1 min-[68.75rem]:col-start-2 min-[68.75rem]:row-start-1',
    thumb: 'aspect-video rounded-lg md:rounded-[10px]',
    meta: 'min-h-7 gap-x-2 md:gap-x-2.5',
    date: 'text-body font-bold md:text-item',
    title: 'text-item',
  },
};

const EpisodeRow = memo(function EpisodeRow({ episode, isLastViewed }: { episode: EpisodeListItem; isLastViewed: boolean }) {
  const [open, setOpen] = useState(false);
  const [hasImage, setHasImage] = useState(false);
  const { month, day } = parseDate(episode.date);
  const duration = formatDuration(episode.durationMinutes);
  const listId = `sections-${episode.id}`;
  const layout = episode.isLead ? LAYOUT.lead : LAYOUT.normal;
  // 同一天第二場起，編號是 YYMMDD-2
  const session = /-(\d+)$/.exec(episode.id)?.[1];

  return (
    <article
      className={`relative transition-colors ${layout.card} ${isLastViewed ? 'border-brand-yellow/60' : `${RULE} md:hover:border-brand-yellow/55 md:dark:hover:border-brand-yellow/55`}`}
    >
      <div className={`min-w-0 ${layout.main}`}>
        <EpisodeThumb episode={episode} shown={hasImage} onShown={setHasImage} className={layout.thumb} />
        <div className="min-w-0">
          <div className={`flex flex-wrap items-center text-meta ${MUTED} ${layout.meta}`}>
            {/* 沒有畫面時，日期已經寫在底圖上 */}
            {hasImage && (
              <>
                <span className={`font-mono tracking-tight tabular-nums text-foreground ${layout.date}`}>
                  {String(month).padStart(2, '0')}/{String(day).padStart(2, '0')}
                </span>
                <span className={episode.isLead ? '' : 'max-md:hidden'}>週{weekdayOf(episode.date)}</span>
              </>
            )}
            {session && <span>第 {session} 場</span>}
            {duration && <span className="whitespace-nowrap tabular-nums">{duration}</span>}
            {episode.sections.length > 0 && (
              <button
                type="button"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                aria-controls={open ? listId : undefined}
                aria-label={`${open ? '收合' : '展開'} ${episode.date} 的 ${episode.sections.length} 段目錄`}
                className="relative z-[1] -my-2.5 inline-flex min-h-11 cursor-pointer items-center gap-0.5 font-bold whitespace-nowrap transition-colors hover:text-brand-ochre dark:hover:text-brand-yellow"
              >
                {episode.sections.length} 段
                <ChevronDown size={16} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
              </button>
            )}
            {isLastViewed && <span className="rounded-md bg-brand-tan px-2 font-bold whitespace-nowrap text-brand-ink">上次看的</span>}
            {episode.guest && <span className={TAG}>來賓：{episode.guest}</span>}
          </div>
          <h4 className={layout.title}>
            {/* 連結鋪滿整張卡，展開鈕和話題疊在上面 */}
            <Link
              href={`/episodes/${episode.id}`}
              className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand-ochre"
            >
              <span className="sr-only">
                {month} 月 {day} 日：
              </span>
              {episode.headline.length > 0 ? <Words parts={episode.headline} /> : <span className={MUTED}>尚未整理摘要</span>}
            </Link>
          </h4>
          {episode.isLead && episode.subtitles.length > 0 && (
            <p className="mt-1 text-body text-balance break-keep text-zinc-700 max-md:hidden dark:text-zinc-300">
              {episode.subtitles.map((parts, index) => (
                <Fragment key={index}>
                  {index > 0 && '、'}
                  <span className="inline-block">
                    <Words parts={parts} />
                  </span>
                </Fragment>
              ))}
            </p>
          )}
        </div>
      </div>

      {open ? (
        <AllSections episode={episode} id={listId} />
      ) : (
        <div className="contents max-md:mt-1 max-md:block">
          <SideTopics episode={episode} half="first" />
          <SideTopics episode={episode} half="second" />
        </div>
      )}
    </article>
  );
});

/**
 * 跳到某個月。不讓瀏覽器自己處理 #：那筆歷史紀錄 Next 不認得，之後打開一集再按上一頁，
 * 網址會回首頁、畫面卻停在那一集。改用 replaceState，網址一樣複製得出去
 */
function jumpToMonth(event: MouseEvent<HTMLAnchorElement>, id: string) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  window.history.replaceState(null, '', `#${id}`);
  target.scrollIntoView({ block: 'start' });
  // 鍵盤操作時，下一次 Tab 要從這個月開始
  target.focus({ preventScroll: true });
}

/** 跳到月份：捲動時固定在上緣，標出目前看到哪個月。手機蓋過站頂那一列，不多佔一截高度 */
function MonthNav({ groups }: { groups: MonthGroup[] }) {
  const navRef = useRef<HTMLElement>(null);
  const current = useCurrentSection(groups.map((group) => `month-${group.key}`), 240);

  // 月份多到要橫向滑時，把目前的月份帶到中間
  useEffect(() => {
    const nav = navRef.current;
    const chip = nav?.children[current] as HTMLElement | undefined;
    if (nav && chip) nav.scrollLeft = chip.offsetLeft - (nav.clientWidth - chip.clientWidth) / 2;
  }, [current]);

  return (
    <nav
      ref={navRef}
      aria-label="跳到月份"
      className="sticky top-0 z-[calc(var(--z-sticky)+1)] flex gap-1 overflow-x-auto bg-background py-1 [scrollbar-width:none] max-md:-mx-6 max-md:px-3 md:top-(--header-h) md:z-10 md:-ml-3.5 md:py-2"
    >
      {groups.map((group, index) => (
        <a
          key={group.key}
          href={`#month-${group.key}`}
          onClick={(event) => jumpToMonth(event, `month-${group.key}`)}
          aria-current={index === current ? 'true' : undefined}
          className={chipClass(index === current)}
        >
          {group.year === groups[0].year ? '' : `${group.year} 年 `}
          {group.month} 月
        </a>
      ))}
    </nav>
  );
}

/** 全部紀錄：依月份分組，每月最新一集放大，其他一集一列 */
export default function EpisodeArchive({ groups, total, lastViewedId }: { groups: MonthGroup[]; total: number; lastViewedId: string | null }) {
  return (
    // scroll-mt：用鍵盤往回移動時，不要停在固定的月份列底下
    <section className="[&_article_a]:scroll-mt-36 [&_article_button]:scroll-mt-36">
      <h2 className="flex items-baseline gap-3.5 text-section">
        全部紀錄
        <span className={`text-body font-normal ${MUTED}`}>共 {total} 回</span>
      </h2>
      <MonthNav groups={groups} />

      {groups.map((group) => (
        <section key={group.key} id={`month-${group.key}`} tabIndex={-1} className="scroll-mt-16 outline-none pt-2.5 not-first-of-type:mt-7 md:scroll-mt-[calc(var(--header-h)+60px)] md:pt-4 md:not-first-of-type:mt-9">
          <h3 className="mb-2.5 flex flex-wrap items-baseline gap-x-3.5 text-section md:mb-3.5">
            {group.year} 年 {group.month} 月
            <span className={`text-meta font-normal ${MUTED}`}>
              {[`${group.episodes.length} 回`, formatDuration(group.episodes.reduce((sum, episode) => sum + (episode.durationMinutes ?? 0), 0))]
                .filter(Boolean)
                .join('・')}
            </span>
          </h3>
          {group.episodes.map((episode) => (
            <EpisodeRow key={episode.id} episode={episode} isLastViewed={episode.id === lastViewedId} />
          ))}
        </section>
      ))}
    </section>
  );
}
