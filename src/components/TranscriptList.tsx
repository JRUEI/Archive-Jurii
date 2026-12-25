'use client';

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { Crosshair } from 'lucide-react';
import type { EpisodeCard, TranscriptLine } from '@/lib/markdown';
import { timeToSeconds } from '@/lib/format';
import { formatSeconds } from '@/lib/songs-types';
import { prefersReducedMotion } from '@/lib/motion';
import { MUTED, SOLID_BUTTON, TAG } from './PageParts';

export type NumberedLine = TranscriptLine & { index: number };

/** 每一句屬於第幾個段落（cards 的索引），第一段之前或沒有時間碼時是 -1 */
export function sectionOfLines(lines: NumberedLine[], cards: EpisodeCard[]): number[] {
  const timed = cards.flatMap((card, index) => (card.time ? [{ index, start: timeToSeconds(card.time) }] : []));
  let next = 0;
  let current = -1;
  return lines.map((line) => {
    // 段落時間碼是整秒，第一句可能晚零點幾秒才開口，放寬一秒
    while (next < timed.length && timed[next].start <= line.seconds + 1) current = timed[next++].index;
    return current;
  });
}

/** 照段落分組，每組是連著的幾句 */
export function groupBySection(lines: NumberedLine[], sectionOf: number[]) {
  const result: { section: number; lines: NumberedLine[] }[] = [];
  for (const line of lines) {
    const section = sectionOf[line.index] ?? -1;
    const last = result.at(-1);
    if (last && last.section === section) last.lines.push(line);
    else result.push({ section, lines: [line] });
  }
  return result;
}

interface SharedProps {
  keyword: string;
  showTime: boolean;
  onSeek: (line: NumberedLine) => void;
}

const Row = memo(function Row({ line, isActive, isTabStop, keyword, showTime, onSeek }: SharedProps & { line: NumberedLine; isActive: boolean; isTabStop: boolean }) {
  return (
    <button
      type="button"
      data-line={line.index}
      // 上千句不能都排進 Tab 順序：只有一句停得到，進去之後用上下鍵移動
      tabIndex={isTabStop ? 0 : -1}
      aria-current={isActive ? 'true' : undefined}
      onClick={() => onSeek(line)}
      title="從這一句開始播"
      // 相鄰的幾句一起亮時接成一整塊，只有頭尾留圓角
      className="group flex w-full scroll-mt-14 items-start gap-3 rounded-[10px] px-2 py-2 text-left text-body text-zinc-700 cursor-pointer hover:bg-zinc-100 focus-visible:-outline-offset-2 aria-[current]:bg-brand-yellow/14 aria-[current]:text-foreground dark:text-zinc-300 dark:hover:bg-zinc-800/60 dark:aria-[current]:bg-brand-yellow/14 dark:aria-[current]:text-foreground md:px-3 [[aria-current]+&[aria-current]]:rounded-t-none [&[aria-current]:has(+[aria-current])]:rounded-b-none"
    >
      {/* 時間欄寬＝整集最長的時間字數，各列文字左緣才切齊；高度＝內文一行，時間在裡面置中對到第一行 */}
      <span
        className={`${showTime ? 'flex h-6 w-(--time-w) shrink-0 items-center' : 'sr-only'} font-mono text-meta tabular-nums group-aria-[current]:text-brand-brown dark:group-aria-[current]:text-brand-yellow ${MUTED}`}
      >
        {formatSeconds(Math.floor(line.seconds))}
      </span>
      <span className="min-w-0 flex-1">{highlightText(line.text, keyword)}</span>
    </button>
  );
});

/** 一個段落的句子。from／to 是這一段裡亮起來的範圍（含頭不含尾），沒有就都是 -1，段落才不用跟著重畫 */
const Section = memo(function Section({ card, lines, from, to, tabStop, ...shared }: SharedProps & { card?: EpisodeCard; lines: NumberedLine[]; from: number; to: number; tabStop: number }) {
  return (
    <section>
      {card && (
        <h3 data-heading className="sticky top-0 z-[1] flex items-baseline gap-3 bg-(--list-bg) px-2 pt-4 pb-2 text-body font-bold md:px-3">
          {card.tag && <span className={`shrink-0 text-meta font-normal ${TAG}`}>{card.tag}</span>}
          <span className="min-w-0">{card.title}</span>
        </h3>
      )}
      {lines.map((line) => (
        <Row key={line.index} line={line} isActive={line.index >= from && line.index < to} isTabStop={line.index === tabStop} {...shared} />
      ))}
    </section>
  );
});

/**
 * 完整逐字稿：有自己捲軸的一個框，播放時跟著走。
 * 只動框自己的 scrollTop，不用 scrollIntoView：那會連整頁一起捲，正在看影片或往下讀的人會被拉走。
 * 使用者自己捲過就停止跟隨，按「跟上播放」才接回去
 */
export default function TranscriptList({
  lines,
  sectionOf,
  cards,
  keyword,
  activeIndex,
  groupSize,
  visible,
  follow,
  onFollowChange,
  showTime,
  align = 'top',
  onSeek,
  className = '',
}: {
  /** 搜尋過濾後的句子 */
  lines: NumberedLine[];
  /** 全部句子的段落索引，用 line.index 查 */
  sectionOf: number[];
  cards: EpisodeCard[];
  keyword: string;
  activeIndex: number;
  /** 一起亮幾句；兩句以上時目前這句排第二，留一句看得到剛剛講了什麼 */
  groupSize: number;
  /** 藏起來時（別的分頁、抽屜關著）量不到位置，不捲 */
  visible: boolean;
  follow: boolean;
  onFollowChange: (follow: boolean) => void;
  showTime: boolean;
  /** 播放中的句子停在框的上緣（下面好預讀）還是正中間 */
  align?: 'top' | 'center';
  onSeek: (line: NumberedLine) => void;
  className?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  /** 我們自己最後一次把框捲到哪裡。scrollTop 跟它對不上，就是使用者動的 */
  const expected = useRef(0);
  const frame = useRef(0);

  const from = activeIndex < 0 ? -1 : Math.max(0, activeIndex - (groupSize >= 2 ? 1 : 0));
  const to = from < 0 ? -1 : from + groupSize;

  const groups = useMemo(() => groupBySection(lines, sectionOf), [lines, sectionOf]);

  const locate = useCallback(() => {
    const box = boxRef.current;
    const row = box?.querySelector<HTMLElement>(`[data-line="${from}"]`);
    if (!box || !row || box.clientHeight === 0) return;
    const heading = row.parentElement?.querySelector<HTMLElement>('[data-heading]');
    const top =
      align === 'center'
        ? row.offsetTop - (box.clientHeight - row.offsetHeight) / 2
        : row.offsetTop - (heading?.offsetHeight ?? 0);
    const goal = Math.max(0, Math.min(top, box.scrollHeight - box.clientHeight));

    const moveTo = (value: number) => {
      box.scrollTop = value;
      expected.current = box.scrollTop;
    };
    cancelAnimationFrame(frame.current);
    const start = box.scrollTop;
    const distance = goal - start;
    // 跳得遠就直接到，滑過幾百句只是眼花。自己一格一格捲（不用 behavior:'smooth'），才分得出是誰在捲
    if (prefersReducedMotion() || Math.abs(distance) > box.clientHeight) {
      moveTo(goal);
      return;
    }
    const begin = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - begin) / 280));
      moveTo(start + distance * (1 - (1 - progress) ** 3));
      if (progress < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, [from, align]);

  // 搜尋、開關時間、切回分頁都會改變內容高度，瀏覽器會自己夾住 scrollTop；那不是使用者捲的
  useLayoutEffect(() => {
    if (boxRef.current) expected.current = boxRef.current.scrollTop;
  }, [lines, showTime, visible]);

  useEffect(() => {
    if (visible && follow && !keyword && from >= 0) locate();
  }, [visible, follow, keyword, from, showTime, locate]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const handleScroll = () => {
    const box = boxRef.current;
    if (!box || !visible || Math.abs(box.scrollTop - expected.current) <= 2) return;
    cancelAnimationFrame(frame.current);
    if (follow) onFollowChange(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-line]')];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    event.preventDefault();
    const target = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: rows.length - 1 }[event.key] ?? at;
    rows[Math.max(0, Math.min(rows.length - 1, target))].focus();
  };

  // 播放中的那一句不在搜尋結果裡時，退回第一句
  const tabStop = activeIndex >= 0 && lines.some((line) => line.index === activeIndex) ? activeIndex : (lines[0]?.index ?? -1);
  const timeWidth = Math.max(5, ...lines.slice(-1).map((line) => formatSeconds(Math.floor(line.seconds)).length));

  return (
    <div className={`relative ${className}`} style={{ '--time-w': `${timeWidth}ch` } as CSSProperties}>
      <div
        ref={boxRef}
        role="group"
        aria-label="完整逐字稿"
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        // overflow-anchor 關掉：視窗變寬變窄時瀏覽器會偷偷補捲，會被當成使用者捲的
        className="relative h-full overflow-y-auto pb-4 [overflow-anchor:none] [scrollbar-width:thin]"
      >
        {groups.map((group, index) => {
          const first = group.lines[0].index;
          const last = group.lines[group.lines.length - 1].index;
          const lit = from >= 0 && from <= last && to > first;
          return (
            <Section
              key={`${group.section}-${index}`}
              card={group.section >= 0 ? cards[group.section] : undefined}
              lines={group.lines}
              from={lit ? from : -1}
              to={lit ? to : -1}
              tabStop={tabStop >= first && tabStop <= last ? tabStop : -1}
              keyword={keyword}
              showTime={showTime}
              onSeek={onSeek}
            />
          );
        })}
        {lines.length === 0 && (
          <p className={`py-12 text-center text-body ${MUTED}`}>沒有找到「{keyword}」，換個詞試試。</p>
        )}
      </div>

      {!follow && activeIndex >= 0 && !keyword && (
        <button
          type="button"
          onClick={() => onFollowChange(true)}
          className={`absolute bottom-4 left-1/2 z-[2] -translate-x-1/2 shadow-xl ${SOLID_BUTTON}`}
          title="捲回正在播的那一句，之後跟著播放走"
        >
          <Crosshair size={16} aria-hidden="true" className="shrink-0" />
          跟上播放
        </button>
      )}
    </div>
  );
}

/** 關鍵字高亮 */
export function highlightText(text: string, keyword: string) {
  if (!keyword.trim()) return text;
  const parts = text.split(new RegExp(`(${keyword.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')})`, 'gi'));
  return parts.map((part, i) =>
    part.toLowerCase() === keyword.toLowerCase() ? (
      <mark key={i} className="bg-brand-yellow/30 text-brand-brown dark:text-brand-cream px-1 rounded font-bold">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}
