'use client';

import { useCallback, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';
import { formatSeconds } from '@/lib/songs-types';
import { parseDate, timeToSeconds, weekdayOf } from '@/lib/format';
import type { SongTalk } from '@/lib/song-pages-types';
import { setQuery } from '@/lib/use-query';
import EpisodeThumb from './EpisodeThumb';
import { Chip, ChipRow } from './MediaPage';
import { MUTED, PROSE, RULE, SOLID_BUTTON, TAG, TEXT_BUTTON } from './PageParts';

const ABOUT: Record<SongTalk['about'], string> = {
  song: '歌本身',
  mv: 'MV',
  stage: '站在台上',
  sing: '自己拿來唱',
  look: '服裝和髮型',
};

/** 段落多到這個數字，改用時間軸挑著看 */
const MANY = 6;

const CARD = `rounded-2xl border bg-white dark:bg-zinc-900 ${RULE}`;
/** 直接到那一集的那一段，跟首頁的話題同一種連結 */
const talkHref = (talk: SongTalk) => `/episodes/${talk.episode}#section-${talk.section}`;
const talkTime = (talk: SongTalk) => formatSeconds(timeToSeconds(talk.at));

function TalkDate({ talk, className = '' }: { talk: SongTalk; className?: string }) {
  const { month, day } = parseDate(talk.date);
  return (
    <span className={`font-mono tracking-tight tabular-nums ${className}`}>
      {String(month).padStart(2, '0')}/{String(day).padStart(2, '0')}
    </span>
  );
}

/* ---------- 段落少：一段一張卡 ---------- */

function TalkCard({ talk, narrow }: { talk: SongTalk; narrow: boolean }) {
  const [hasImage, setHasImage] = useState(false);
  return (
    <li className={`relative grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-3 p-4 transition-colors hover:border-brand-yellow/55 md:p-5 dark:hover:border-brand-yellow/55 ${narrow ? '' : 'md:grid-cols-[12.5rem_minmax(0,1fr)] md:gap-x-5'} ${CARD}`}>
      <EpisodeThumb episode={talk} shown={hasImage} onShown={setHasImage} className={`aspect-video rounded-[10px] ${narrow ? '' : 'md:row-span-2'}`} />
      <div className={`min-w-0 ${narrow ? '' : 'md:self-end'}`}>
        <p className="flex flex-wrap items-baseline gap-x-2.5 text-meta">
          {/* 沒有畫面時，日期已經寫在底圖上 */}
          {hasImage && <TalkDate talk={talk} className="text-body font-bold" />}
          <span className={`font-mono tracking-tight tabular-nums ${MUTED}`}>{talkTime(talk)}</span>
          <span className={TAG}>{ABOUT[talk.about]}</span>
        </p>
        <h3 className="text-item">
          <Link href={talkHref(talk)} prefetch={false} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand-ochre">
            {talk.title}
          </Link>
        </h3>
      </div>
      <p className={`${narrow ? 'col-span-2 mt-2.5' : 'max-md:col-span-2 max-md:mt-2.5 md:mt-1 md:self-start'} ${PROSE}`}>{talk.text}</p>
    </li>
  );
}

/** 三張排成一列，卡片窄，內文排在圖下面；其他時候圖在左、字在右 */
function TalkCards({ talks }: { talks: SongTalk[] }) {
  const narrow = talks.length === 3;
  return (
    <ol className={`grid gap-4 ${narrow ? 'lg:grid-cols-3' : talks.length > 1 ? 'lg:grid-cols-2' : ''}`}>
      {talks.map((talk) => (
        <TalkCard key={`${talk.episode} ${talk.at}`} talk={talk} narrow={narrow} />
      ))}
    </ol>
  );
}

/* ---------- 段落多：時間軸＋閱讀卡 ---------- */

/** 年月日換成第幾天，不經過時區 */
const dayNumber = (date: string) => {
  const { year, month, day } = parseDate(date);
  return Date.UTC(year, month - 1, day) / 86_400_000;
};

/** 每個月 1 號，從第一集那個月的下個月開始 */
function monthStarts(first: string, last: string) {
  const starts: { date: string; label: string }[] = [];
  let { year, month } = parseDate(first);
  for (;;) {
    month += 1;
    if (month > 12) [year, month] = [year + 1, 1];
    const date = `${year}-${String(month).padStart(2, '0')}-01`;
    if (date > last) return starts;
    starts.push({ date, label: `${month} 月` });
  }
}

/** 一個圓點是一段，同一天的往上疊。點圖上任何地方，選離手指最近的那一段 */
function TalkChart({ talks, episodeDates, about, current, onPick }: { talks: SongTalk[]; episodeDates: string[]; about: string | null; current: number; onPick: (index: number) => void }) {
  const [width, setWidth] = useState(0);
  // 一放上畫面就先量一次：等 ResizeObserver 才量，按上一頁回來時圖會晚一步長高，停的位置就跑掉
  const measure = useCallback((box: HTMLDivElement) => {
    setWidth(box.clientWidth);
    const observer = new ResizeObserver(() => setWidth(box.clientWidth));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const radius = width < 600 ? 6 : 9;
  const edge = radius + 4;
  const first = dayNumber(episodeDates[0]);
  const span = Math.max(1, dayNumber(episodeDates.at(-1)!) - first);
  const x = (date: string) => edge + ((dayNumber(date) - first) / span) * (width - edge * 2);
  const points: { x: number; y: number }[] = [];
  for (const talk of talks) {
    const point = { x: x(talk.date), y: -radius - 6 };
    // 日子太近的往上疊，圓點不會互相蓋住
    while (points.some((other) => Math.hypot(other.x - point.x, other.y - point.y) < radius * 2 + 1)) point.y -= radius * 2 + 1;
    points.push(point);
  }
  const height = Math.max(80, ...points.map((point) => radius + 6 - point.y));
  // 月份多到擠在一起時跳著標
  const labels: { date: string; label: string }[] = [];
  for (const month of monthStarts(episodeDates[0], episodeDates.at(-1)!)) {
    const previous = labels.at(-1);
    if (x(month.date) <= width - 40 && (!previous || x(month.date) - x(previous.date) >= 48)) labels.push(month);
  }

  const pick = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const [px, py] = [event.clientX - box.left, event.clientY - box.top - height];
    const distances = points.map((point, index) => (about && talks[index].about !== about ? Infinity : Math.hypot(point.x - px, point.y - py)));
    onPick(distances.indexOf(Math.min(...distances)));
  };

  return (
    // 寬度量到之前先留好高度，下面的字才不會跳
    <div ref={measure} className="min-h-28">
      {width > 0 && (
        // 鍵盤和讀螢幕的人用下面的上一段、下一段，或展開全部
        <svg aria-hidden="true" width={width} height={height + 32} viewBox={`0 ${-height} ${width} ${height + 32}`} onClick={pick} className="block cursor-pointer">
          <path d={`M0 0H${width}`} className="stroke-zinc-300 dark:stroke-zinc-700" strokeWidth="2" />
          {[...new Set(episodeDates)].map((date) => (
            <path key={date} d={`M${x(date)} 0v6`} className="stroke-zinc-400 dark:stroke-zinc-600" strokeWidth="1.5" />
          ))}
          {labels.map(({ date, label }) => (
            <text key={date} x={x(date)} y="26" className="fill-muted text-note">
              {label}
            </text>
          ))}
          {points.map((point, index) => {
            const dim = about && talks[index].about !== about;
            return (
              <circle
                key={index}
                cx={point.x}
                cy={point.y}
                r={index === current ? radius + 2.5 : radius}
                strokeWidth="1.5"
                className={`stroke-white dark:stroke-zinc-900 ${index === current ? 'fill-brand-brown dark:fill-foreground' : dim ? 'fill-zinc-200 dark:fill-zinc-700' : 'fill-brand-yellow'}`}
              />
            );
          })}
        </svg>
      )}
    </div>
  );
}

function TalkReader({ talk, position, total, onStep }: { talk: SongTalk; position: number; total: number; onStep: (step: number) => void }) {
  const [hasImage, setHasImage] = useState(false);
  const step = `${TEXT_BUTTON} min-w-11 bg-zinc-100 disabled:cursor-default disabled:opacity-40 dark:bg-zinc-800`;
  return (
    <div className={`mt-3 grid gap-x-7 border-t pt-4 md:grid-cols-[17.5rem_minmax(0,1fr)] md:pt-6 ${RULE}`}>
      {/* 換一集時圖整張重來，前一集的才不會留著 */}
      <EpisodeThumb key={talk.episode} episode={talk} shown={hasImage} onShown={setHasImage} className="aspect-video rounded-[10px] max-md:hidden" />
      <div className="flex min-w-0 flex-col">
        <div aria-live="polite">
          <p className="flex flex-wrap items-baseline gap-x-3 text-meta">
            <TalkDate talk={talk} className={`text-item font-bold md:text-section ${hasImage ? '' : 'md:hidden'}`} />
            <span className={`${MUTED} ${hasImage ? '' : 'md:hidden'}`}>週{weekdayOf(talk.date)}</span>
            <span className={TAG}>{ABOUT[talk.about]}</span>
          </p>
          <h3 className="mt-0.5 text-item">{talk.title}</h3>
          <p className={`mt-1 min-h-[3lh] max-w-[36em] md:min-h-[2lh] ${PROSE}`}>{talk.text}</p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 md:mt-auto md:pt-3">
          <Link href={talkHref(talk)} prefetch={false} className={SOLID_BUTTON}>
            看這一段 <span className="font-mono tracking-tight tabular-nums">{talkTime(talk)}</span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <span className={`text-meta tabular-nums ${MUTED}`}>
              {position + 1}／{total}
            </span>
            <button type="button" aria-label="上一段" disabled={position === 0} onClick={() => onStep(-1)} className={step}>
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
            <button type="button" aria-label="下一段" disabled={position === total - 1} onClick={() => onStep(1)} className={step}>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 選中的段落、分類、有沒有展開都記在網址上，看完那一集按上一頁才回得到原位 */
function TalkExplorer({ talks, episodeDates, params }: { talks: SongTalk[]; episodeDates: string[]; params: URLSearchParams }) {
  const about = Object.keys(ABOUT).find((key) => key === params.get('about')) ?? null;
  const visible = talks.map((_, index) => index).filter((index) => !about || talks[index].about === about);
  const asked = Number(params.get('talk') ?? 0) - 1;
  const current = visible.includes(asked) ? asked : visible[0];
  const position = visible.indexOf(current);
  const open = params.get('all') === '1';
  const pick = (index: number) => setQuery({ talk: String(index + 1) }, 'replace');
  const counts = Object.entries(ABOUT).map(([key, label]) => ({ key, label, count: talks.filter((talk) => talk.about === key).length }));

  return (
    <div className={`p-4 md:p-6 ${CARD}`}>
      <ChipRow label="聊的是哪一面">
        <Chip on={!about} count={talks.length} onClick={() => setQuery({ about: undefined }, 'replace')}>
          全部
        </Chip>
        {counts.filter(({ count }) => count > 0).map(({ key, label, count }) => (
          <Chip key={key} on={about === key} count={count} onClick={() => setQuery({ about: about === key ? undefined : key }, 'replace')}>
            {label}
          </Chip>
        ))}
      </ChipRow>
      <div className="mt-3">
        <TalkChart talks={talks} episodeDates={episodeDates} about={about} current={current} onPick={pick} />
      </div>
      <TalkReader talk={talks[current]} position={position} total={visible.length} onStep={(step) => pick(visible[position + step])} />
      <div className={`mt-4 border-t pt-2 -mb-2 md:-mb-3 ${RULE}`}>
        <button type="button" aria-expanded={open} aria-controls={open ? 'all-talks' : undefined} onClick={() => setQuery({ all: open ? undefined : '1' }, 'replace')} className={`${TEXT_BUTTON} -ml-3`}>
          {open ? '收起全部' : `列出全部 ${talks.length} 段`}
          <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && (
          <ol id="all-talks" className="pb-3 md:columns-2 md:gap-x-10">
            {talks.map((talk) => (
              <li key={`${talk.episode} ${talk.at}`} className="break-inside-avoid">
                <Link href={talkHref(talk)} prefetch={false} className="-mx-1.5 flex min-h-11 items-baseline gap-2.5 rounded-md px-1.5 py-2 text-meta text-zinc-700 transition-colors hover:bg-brand-yellow/12 hover:text-foreground dark:text-zinc-300">
                  <TalkDate talk={talk} className="shrink-0 font-bold" />
                  <span className={`min-w-[4.1em] shrink-0 text-right font-mono tracking-tight tabular-nums max-md:hidden ${MUTED}`}>{talkTime(talk)}</span>
                  <span className="min-w-0">{talk.title}</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

export default function SongTalks({ talks, episodeDates, params }: { talks: SongTalk[]; episodeDates: string[]; params: URLSearchParams }) {
  return talks.length < MANY ? <TalkCards talks={talks} /> : <TalkExplorer talks={talks} episodeDates={episodeDates} params={params} />;
}
