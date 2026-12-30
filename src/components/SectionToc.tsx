'use client';

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ChevronDown, List } from 'lucide-react';
import { clock, halfRange, splitHalves } from '@/lib/format';
import { MUTED, ROW_LINK, RULE, SideHeading, TAG } from './PageParts';

/* 單集的段落目錄：總結左右兩欄、段落紀錄左欄、逐字稿右欄、手機頂端那一條，都用這裡的零件 */

interface TocData {
  sections: { title: string; time?: string }[];
  endSeconds: number;
  /** 重點話題是第幾段（從 0 起算），字加粗 */
  main?: number[];
  /** 目前讀到、播到第幾段，沒傳就不標 */
  current?: number;
  /** section 從 1 起算 */
  onOpen: (section: number) => void;
  /** 錨點名稱，網址寫成 #section-3、#lines-3 */
  anchor?: string;
}

function TocRow({ index, stacked, sections, endSeconds, main, current, onOpen, anchor = 'section' }: TocData & { index: number; stacked?: boolean }) {
  const { title, time } = sections[index];
  const open = (event: MouseEvent) => {
    // 要另開分頁的點法照瀏覽器原本的來
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onOpen(index + 1);
  };
  return (
    <li>
      <a
        href={`#${anchor}-${index + 1}`}
        onClick={open}
        aria-current={index === current ? 'true' : undefined}
        className={`${ROW_LINK} ${stacked ? 'flex-col py-1.5' : ''}`}
      >
        {time && (
          <span className={`shrink-0 font-mono font-normal tracking-tight tabular-nums ${MUTED} ${stacked ? '' : `min-w-[3em] md:text-right ${endSeconds >= 3600 ? 'min-w-[4.1em]' : ''}`}`}>
            {clock(time)}
          </span>
        )}
        <span className={`min-w-0 ${main?.includes(index) ? 'font-bold text-foreground' : ''}`}>{title}</span>
      </a>
    </li>
  );
}

/** 前半或後半的段落 */
export function SectionHalf({ half, className = '', ...toc }: TocData & { half: 'first' | 'second'; className?: string }) {
  const rows = splitHalves(toc.sections, toc.endSeconds)[half];
  if (rows.length === 0) return null;
  return (
    <div className={className}>
      <SideHeading note={toc.endSeconds > 0 && halfRange(half, toc.endSeconds)}>{half === 'first' ? '前半' : '後半'}</SideHeading>
      <ol>
        {rows.map(({ index }) => (
          <TocRow key={index} index={index} {...toc} />
        ))}
      </ol>
    </div>
  );
}

/** 有自己捲軸的目錄框，目前那一段會捲到中間 */
function TocBox({ label, current, className, children }: { label: string; current?: number; className: string; children: ReactNode }) {
  const boxRef = useRef<HTMLElement>(null);

  // 只動目錄自己的捲軸，不用 scrollIntoView（會連整頁一起捲）
  useEffect(() => {
    const box = boxRef.current;
    if (current === undefined || !box || box.scrollHeight <= box.clientHeight) return;
    const row = box.querySelector<HTMLElement>('[aria-current]');
    if (row) box.scrollTop = row.offsetTop - box.clientHeight / 2;
  }, [current]);

  return (
    <nav ref={boxRef} aria-label={label} className={`overflow-y-auto [scrollbar-width:thin] ${className}`}>
      {children}
    </nav>
  );
}

/** 跟著頁面停在站頂（與凍結分頁列）底下，最多一個視窗高 */
const STICKY =
  'sticky top-[calc(var(--header-h)+var(--episode-tabs-offset,0px)+var(--space-200))] max-h-[calc(100svh-var(--header-h)-var(--episode-tabs-offset,0px)-var(--space-500))] self-start px-1.5 transition-[top] duration-200 ease-out';

/** 段落紀錄左欄：前半、後半兩組 */
export default function SectionToc({ className = '', ...toc }: TocData & { className?: string }) {
  return (
    <TocBox label="段落目錄" current={toc.current} className={`${STICKY} ${className}`}>
      <SectionHalf half="first" {...toc} />
      <SectionHalf half="second" className="mt-(--space-200)" {...toc} />
    </TocBox>
  );
}

/** 逐字稿右欄：欄位窄，時間寫在標題上面 */
export function SideToc({ className = '', ...toc }: TocData & { className?: string }) {
  if (toc.sections.length === 0) return null;
  return (
    <TocBox label="跳到段落" current={toc.current} className={`${STICKY} ${className}`}>
      <SideHeading note={`${toc.sections.length} 段`}>段落</SideHeading>
      <ol>
        {toc.sections.map((_, index) => (
          <TocRow key={index} index={index} stacked {...toc} />
        ))}
      </ol>
    </TocBox>
  );
}

/** 手機的目錄：貼在站頂底下的一條，寫目前讀到哪一段，點開就是整份目錄 */
export function MobileToc({ className = '', ...toc }: TocData & { current: number; className?: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { sections, current, onOpen } = toc;
  const section = sections[current];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const pick = (index: number) => {
    setOpen(false);
    onOpen(index);
  };

  return (
    <div ref={rootRef} className={`sticky top-[calc(var(--header-h)+var(--episode-tabs-offset,0px))] z-20 -mx-4 border-b bg-background transition-[top] duration-200 ease-out sm:-mx-6 ${RULE} ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`段落目錄，目前第 ${current + 1} 段：${section.title}`}
        className="flex min-h-13 w-full cursor-pointer items-center gap-2.5 px-4 text-left text-meta font-bold focus-visible:-outline-offset-2 sm:px-6"
      >
        <List size={16} aria-hidden="true" className="shrink-0" />
        {section.time && <span className={`font-mono tracking-tight tabular-nums ${TAG}`}>{clock(section.time)}</span>}
        <span className="min-w-0 flex-1 truncate">{section.title}</span>
        <ChevronDown size={16} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <TocBox
          label="段落目錄"
          current={current}
          className={`absolute inset-x-0 top-full max-h-[60svh] overscroll-contain border-b bg-white px-4 py-3 shadow-xl dark:bg-zinc-900 sm:px-6 [&_a]:py-2.5 ${RULE}`}
        >
          <SectionHalf half="first" {...toc} onOpen={pick} />
          <SectionHalf half="second" className="mt-(--space-200)" {...toc} onOpen={pick} />
        </TocBox>
      )}
    </div>
  );
}
