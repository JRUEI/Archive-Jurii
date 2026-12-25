'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import Link from 'next/link';
import type { CenterRow, HistorySong } from '@/lib/song-pages-types';
import { MUTED, RULE, SOLID_BUTTON } from './PageParts';
import SongPicture from './SongPicture';
import { SHADE } from './SongTile';

/** 縮圖跟浮層之間的距離、浮層離畫面邊緣的距離 */
const GAP = 14;
const EDGE = 8;

/** 浮層與縮圖標籤用的同一份說明 */
function describe(name: string, song: HistorySong, isFirst: boolean) {
  const others = song.centers.filter((center) => center !== name);
  return {
    plain: [song.date, ...song.releases],
    strong: [isFirst && `${name}第一次當 center`, others.length > 0 && `和${others.join('、')}一起當 center`].filter((line) => line !== false),
  };
}

/** 站頂那一列目前蓋到哪裡（手機捲動後會收起來） */
function headerBottom() {
  return Math.max(0, document.querySelector('header')?.getBoundingClientRect().bottom ?? 0);
}

/** 浮在縮圖上方的大圖，不佔版面。放不下就放下面，再放不下才蓋住縮圖 */
function Preview({ song, name, isFirst, anchor, board }: { song: HistorySong; name: string; isFirst: boolean; anchor: HTMLElement; board: HTMLElement }) {
  const ref = useRef<HTMLDivElement>(null);
  const { plain, strong } = describe(name, song, isFirst);

  useLayoutEffect(() => {
    const box = ref.current!;
    const place = () => {
      const origin = board.getBoundingClientRect();
      const thumb = anchor.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = box;
      const { clientWidth, clientHeight } = document.documentElement;
      const top = headerBottom() + EDGE;
      const above = thumb.top - GAP - height;
      const below = thumb.bottom + GAP;
      const y = above >= top ? above : below + height <= clientHeight - EDGE ? below : Math.max(top, Math.min(clientHeight - height - EDGE, above));
      const middle = thumb.left + thumb.width / 2;
      const x = Math.max(EDGE + 4, Math.min(clientWidth - width - EDGE - 4, middle - width / 2));
      box.style.left = `${x - origin.left}px`;
      box.style.top = `${y - origin.top}px`;
      box.style.transformOrigin = `${middle - x}px ${thumb.top + thumb.height / 2 - y}px`;
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor, board]);

  return (
    <div
      ref={ref}
      className={`absolute z-20 w-[min(21.25rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border bg-white shadow-2xl transition-[opacity,scale] duration-150 motion-reduce:transition-none dark:bg-zinc-900 starting:scale-75 starting:opacity-0 [@media(max-height:31rem)]:grid [@media(max-height:31rem)]:w-[min(34rem,calc(100vw-1.5rem))] [@media(max-height:31rem)]:grid-cols-2 [@media(min-width:40rem)_and_(max-height:54rem)]:grid [@media(min-width:40rem)_and_(max-height:54rem)]:w-[34rem] [@media(min-width:40rem)_and_(max-height:54rem)]:grid-cols-2 ${RULE}`}
    >
      <div className="relative aspect-video min-h-full w-full overflow-hidden bg-zinc-200 dark:bg-zinc-800">{song.video && <SongPicture id={song.video} size="card" eager />}</div>
      <div className="px-4 pt-3 pb-4">
        <p className="text-item">{song.title}</p>
        {plain.map((line, index) => (
          <p key={line} className={`text-meta ${MUTED} ${index === 0 ? 'font-mono tracking-tight tabular-nums' : ''}`}>
            {line}
          </p>
        ))}
        {strong.map((line) => (
          <p key={line} className="text-meta font-bold">
            {line}
          </p>
        ))}
        <Link href={`/songs/${song.slug}`} prefetch={false} tabIndex={-1} className={`${SOLID_BUTTON} mt-3 w-full`}>
          看這首歌
        </Link>
      </div>
    </div>
  );
}

interface Opened {
  key: string;
  anchor: HTMLElement;
}

/** 整塊共用的浮層狀態：同一時間只開一張 */
interface PreviewControl {
  opened?: Opened;
  board: HTMLElement | null;
  onOpen: (key: string, anchor: HTMLElement, delay: number) => void;
  onClose: (delay: number) => void;
}

/** 一張縮圖。滑鼠滑過或鍵盤移到就放大，點下去直接進單曲頁；手指點一下先放大，再點「看這首歌」才進去 */
function Thumb({ row, index, control: { opened, board, onOpen, onClose }, className }: { row: CenterRow; index: number; control: PreviewControl; className: string }) {
  const song = row.songs[index];
  const key = `${row.name}/${song.slug}`;
  const anchor = opened?.key === key ? opened.anchor : undefined;
  const linkRef = useRef<HTMLAnchorElement>(null);
  const pointer = useRef('');
  const isFirst = index === 0;
  const { plain, strong } = describe(row.name, song, isFirst);
  const badge = isFirst && row.songs.length > 1 ? '第一次' : song.centers.length > 1 ? '雙人' : undefined;
  const open = (delay: number) => onOpen(key, linkRef.current!, delay);
  const hover = (event: PointerEvent, action: () => void) => {
    // 觸控裝置有時會補送滑鼠事件，用裝置能不能滑過再擋一次
    if (event.pointerType === 'mouse' && window.matchMedia('(hover: hover)').matches) action();
  };
  return (
    // 浮層是 li 的子元素，滑鼠從縮圖移到浮層上不算離開
    <li className={className} onPointerEnter={(event) => hover(event, () => open(90))} onPointerLeave={(event) => hover(event, () => onClose(160))}>
      <Link
        ref={linkRef}
        href={`/songs/${song.slug}`}
        prefetch={false}
        aria-label={[song.title, ...plain, ...strong].join('，')}
        onPointerDown={(event) => {
          pointer.current = event.pointerType;
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(':focus-visible')) open(0);
        }}
        onBlur={(event) => {
          // 點浮層裡的按鈕也會讓縮圖失去焦點，那時不能關
          if (event.relatedTarget && !event.currentTarget.parentElement!.contains(event.relatedTarget)) onClose(0);
        }}
        onClick={(event: MouseEvent) => {
          const byFinger = pointer.current === 'touch' || pointer.current === 'pen';
          pointer.current = '';
          if (!byFinger) return;
          event.preventDefault();
          open(0);
        }}
        className={`relative block aspect-square w-full overflow-hidden rounded-[10px] bg-zinc-200 dark:bg-zinc-800 ${anchor ? 'outline-3 outline-offset-1 outline-brand-yellow' : ''}`}
      >
        {song.video && <SongPicture id={song.video} size="tiny" />}
        {badge && (
          <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 text-center text-note font-bold ${badge === '第一次' ? 'bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink' : 'bg-black/80 text-white'}`}>
            {badge}
          </span>
        )}
      </Link>
      {anchor && board && <Preview song={song} name={row.name} isFirst={isFirst} anchor={anchor} board={board} />}
    </li>
  );
}

function Caption({ row }: { row: CenterRow }) {
  const [first] = row.songs;
  const others = first.centers.filter((name) => name !== row.name);
  const many = row.songs.length > 1;
  return (
    <p className="min-w-0 text-meta">
      <span className="inline-block">
        {many && '第一次：'}
        <b>〈{first.title}〉</b>
      </span>{' '}
      <span className={`inline-block ${MUTED}`}>
        {first.date}
        {others.length > 0 && `，和${others.join('、')}一起`}
      </span>
    </p>
  );
}

function Row({ row, wide, control }: { row: CenterRow; wide?: boolean; control: PreviewControl }) {
  const count = row.songs.length;
  return (
    <li className={`grid grid-cols-[3.75rem_minmax(0,1fr)] items-center gap-x-3 py-3 lg:grid-cols-[6.5rem_minmax(0,1fr)] lg:gap-x-4 ${row.isHost ? `-mx-2.5 px-2.5 rounded-2xl bg-brand-yellow/8` : `border-t ${RULE}`}`}>
      <div className={count > 5 ? 'max-md:self-start' : ''}>
        <b className="block text-body">{row.name}</b>
        {count > 0 && (
          <span className={`text-meta whitespace-nowrap ${MUTED}`}>
            <span className="mr-1 font-mono text-figure text-foreground">{count}</span>次
          </span>
        )}
      </div>
      {count > 0 ? (
        <div className={wide ? 'min-w-0' : 'flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5'}>
          <ol className={wide ? 'grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap' : 'flex gap-1.5'}>
            {row.songs.map((song, index) => (
              <Thumb key={song.slug} row={row} index={index} control={control} className={wide ? 'sm:w-[3.875rem]' : 'w-14 sm:w-[3.875rem]'} />
            ))}
          </ol>
          <div className={wide ? 'mt-1.5' : 'min-w-0 flex-1 basis-32'}>
            <Caption row={row} />
          </div>
        </div>
      ) : (
        <p className={`text-meta ${MUTED}`}>
          還沒當過 center
          {row.units.length > 0 && (
            <>
              <br />
              唱過{row.units.map(({ title, size }) => ` ${size} 人小隊曲〈${title}〉`).join('、')}
            </>
          )}
        </p>
      )}
    </li>
  );
}

const quote = (titles: string[]) => titles.map((title) => `〈${title}〉`).join('');

/** 誰當過 center：一人一列，縮圖排多長就是當過幾次 */
export default function CenterBoard({ centers, shared, unverified }: { centers: CenterRow[]; shared: string[]; unverified: string[] }) {
  const [board, setBoard] = useState<HTMLElement | null>(null);
  const [opened, setOpened] = useState<Opened>();
  const timer = useRef<number>(undefined);

  const onOpen = useCallback((key: string, anchor: HTMLElement, delay: number) => {
    window.clearTimeout(timer.current);
    if (!delay) setOpened({ key, anchor });
    else timer.current = window.setTimeout(() => setOpened({ key, anchor }), delay);
  }, []);
  const onClose = useCallback((delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpened(undefined), delay);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!opened) return;
    const close = () => onClose(0);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const onDown = (event: globalThis.PointerEvent) => {
      if (!opened.anchor.parentElement?.contains(event.target as Node)) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [opened, onClose]);

  const control = { opened, board, onOpen, onClose };
  const often = centers.filter((row) => row.songs.length > 2);
  const rest = centers.filter((row) => row.songs.length <= 2);
  const host = centers.find((row) => row.isHost);
  const latest = host?.songs.at(-1);

  return (
    <section ref={setBoard} aria-labelledby="centers" className="relative mt-8 md:mt-(--space-500) [&_a]:scroll-mt-36">
      <h2 id="centers" className="mb-3 text-section">誰當過 center</h2>
      <div className="grid gap-x-10 lg:grid-cols-2 lg:items-start">
        {host && latest && (
          <Link
            href={`/songs/${latest.slug}`}
            prefetch={false}
            className={`relative mb-5 block aspect-video overflow-hidden rounded-2xl bg-zinc-200 outline-3 outline-brand-yellow lg:order-3 lg:my-4 lg:aspect-auto lg:min-h-96 lg:self-stretch dark:bg-zinc-800 ${SHADE}`}
          >
            {latest.video && <SongPicture id={latest.video} size="big" eager />}
            <span className="absolute inset-x-0 bottom-0 z-10 block p-4 text-white md:p-6">
              <span className="flex items-baseline gap-x-3">
                <b className="text-title">{host.name}</b>
                <b className="text-body">{host.songs.length > 1 ? `第 ${host.songs.length} 次當 center` : '第一次當 center'}</b>
              </span>
              <span className="mt-1 -ml-[0.5em] block text-item">〈{latest.title}〉</span>
              <span className="font-mono text-meta tracking-tight tabular-nums">{latest.date}</span>
            </span>
          </Link>
        )}
        <ol className="lg:order-1 lg:col-span-2">
          {often.map((row) => (
            <Row key={row.name} row={row} wide control={control} />
          ))}
        </ol>
        <ol className="lg:order-2">
          {rest.map((row) => (
            <Row key={row.name} row={row} control={control} />
          ))}
        </ol>
      </div>
      <p className={`mt-4 text-meta leading-reading ${MUTED}`}>
        {shared.length > 0 && <>{quote(shared)}由兩個人一起當 center，兩人都算一次。</>}
        {unverified.length > 0 && <>{quote(unverified)}官方沒寫是誰，先不算。</>}
      </p>
    </section>
  );
}
