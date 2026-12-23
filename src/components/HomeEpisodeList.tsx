'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { formatDuration } from '@/lib/format';
import type { EpisodeListItem, EpisodeSection } from '@/lib/markdown';
import { useHomeLayout } from './HomeLayoutProvider';
import { readStoredBoolean, readStoredString, useHydrated, writeStoredBoolean, writeStoredString } from '@/lib/client-state';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
const NO_SUMMARY = '尚未整理摘要';

type MonthGroup = {
  key: string;
  year: number;
  month: number;
  episodes: EpisodeListItem[];
};

// 「2026-08-05」→ { year, month, day }，不經過 Date 以免受時區影響。
function parseDate(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return { year, month, day };
}

function weekdayOf(date: string) {
  const { year, month, day } = parseDate(date);
  return WEEKDAYS[new Date(year, month - 1, day).getDay()];
}

function monthDay(date: string) {
  const { month, day } = parseDate(date);
  return `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
}

// 節目已依日期新到舊排好，照順序切成一個個月份即可。
function groupByMonth(episodes: EpisodeListItem[]): MonthGroup[] {
  const groups: MonthGroup[] = [];

  for (const episode of episodes) {
    const { year, month } = parseDate(episode.date);
    const key = `${year}-${month}`;
    const current = groups[groups.length - 1];

    if (current && current.key === key) {
      current.episodes.push(episode);
    } else {
      groups.push({ key, year, month, episodes: [episode] });
    }
  }

  return groups;
}

function SectionTitle({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    // 標題跟旁註字級不同，文字走 baseline，色條另外置中
    <h2 className="text-2xl lg:text-[32px] lg:leading-9 font-bold mb-(--space-300) lg:mb-(--space-400) flex items-baseline gap-(--space-150)">
      <span className="w-1 h-5 lg:h-7 bg-brand-yellow rounded-full self-center" />
      {children}
      {note && <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">{note}</span>}
    </h2>
  );
}

/** 段落目錄：無損還原的每個 ### 標題，limit 之後收成「還有 N 段」 */
function SectionList({ sections, limit }: { sections: EpisodeSection[]; limit?: number }) {
  const shown = limit ? sections.slice(0, limit) : sections;
  const rest = sections.length - shown.length;

  return (
    <ul className="grid gap-x-8 gap-y-0.5 sm:grid-cols-2">
      {shown.map((section, index) => (
        <li key={`${section.tag}-${index}`} className="text-sm leading-[1.7] text-zinc-600 dark:text-zinc-400">
          {/* 標籤占固定寬度，標題的左緣才會對齊；四個字的標籤少見，讓它超出去 */}
          {section.tag && (
            <span className="inline-block min-w-[3.5em] font-mono text-sm text-brand-ochre dark:text-brand-yellow mr-2">
              {section.tag}
            </span>
          )}
          {section.title}
        </li>
      ))}
      {rest > 0 && (
        <li className="text-sm leading-[1.7] text-zinc-500 dark:text-zinc-400">還有 {rest} 段</li>
      )}
    </ul>
  );
}

/** 目錄一頁最多幾列。再多就換頁，讓每一列都留得下兩行標題 */
const SECTION_ROWS = 8;

/** 段落多的回次怎麼切頁：頁數先算出來，再把段落平均分到每一頁 */
function sectionPaging(total: number) {
  const columns = total > SECTION_ROWS ? 2 : 1;
  const pages = Math.max(1, Math.ceil(total / (columns * SECTION_ROWS)));
  const perPage = Math.ceil(total / pages);
  return { columns, rows: Math.ceil(perPage / columns), perPage, pages };
}

/** 卡片「目錄」那一面：標籤占固定寬度讓標題對齊，一欄讀完再換下一欄，列高平分整個固定框 */
function SectionIndex({
  sections,
  page,
  onSelect,
  onHover,
}: {
  sections: EpisodeSection[];
  page: number;
  onSelect: (index: number) => void;
  onHover: (index: number | null) => void;
}) {
  const { columns, rows, perPage } = sectionPaging(sections.length);
  const start = page * perPage;
  const visible = sections.slice(start, start + perPage);

  return (
    // 手機寬度切兩欄，標題一行只剩四五個字，所以 sm 以下一律單欄往下排
    <ol
      className="h-full grid gap-x-(--space-400) sm:grid-flow-col sm:grid-cols-(--cols) sm:grid-rows-(--rows)"
      style={
        {
          '--cols': `repeat(${columns}, minmax(0, 1fr))`,
          '--rows': `repeat(${rows}, minmax(0, 1fr))`,
        } as React.CSSProperties
      }
    >
      {visible.map((section, index) => {
        const absolute = start + index;
        // 標題折成兩行時，標籤要貼齊第一行，不是浮在兩行中間
        const body = (
          <span className="min-w-0 flex items-baseline gap-2.5">
            {section.tag && (
              <span className="shrink-0 min-w-[3.5em] font-mono text-sm text-brand-ochre dark:text-brand-yellow">
                {section.tag}
              </span>
            )}
            <span className="min-w-0 line-clamp-2">{section.title}</span>
          </span>
        );

        return (
          // 列與列靠固定列高隔開，不畫分隔線；lg 以下卡片不定高，min-h-11 同時當觸控高度
          <li
            key={`${absolute}-${section.tag}`}
            className="flex min-w-0 min-h-11 lg:min-h-0 text-base leading-snug text-zinc-700 dark:text-zinc-200"
          >
            {/* 還沒寫簡述的段落點開也沒東西看，就讓它留在底層的整卡連結上 */}
            {section.brief ? (
              <button
                type="button"
                onClick={() => onSelect(absolute)}
                onMouseEnter={() => onHover(absolute)}
                onMouseLeave={() => onHover(null)}
                className="group/row relative z-10 flex-1 min-w-0 flex items-center gap-2.5 text-left px-2 -mx-2 lg:my-0.5 rounded-md hover:bg-brand-yellow/10 dark:hover:bg-zinc-800/60 transition-colors"
              >
                {body}
                <ChevronRight
                  size={14}
                  className="ml-auto shrink-0 opacity-0 group-hover/row:opacity-70 text-brand-ochre dark:text-brand-yellow transition-opacity"
                />
              </button>
            ) : (
              <div className="flex-1 min-w-0 flex items-center gap-2.5">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * 講話密度：一回一條細帶，柱子越高那一刻講得越密。只是目錄的輔助，不點也能讀完目錄。
 * 一段一顆按鈕包住自己那幾根柱子：滑過或點開的那一段亮起來，點了跟點目錄那一列一樣打開簡述
 */
function SpeechStrip({
  wave,
  sections,
  active,
  onHover,
  onOpen,
}: {
  wave: string;
  sections: EpisodeSection[];
  active: number | null;
  onHover: (index: number | null) => void;
  onOpen: (index: number) => void;
}) {
  return (
    // 只是目錄的另一種看法，讀螢幕的人用目錄就夠了，這條不必再唸一遍
    <div aria-hidden className="relative z-10 mt-1 h-6 sm:h-7 flex gap-0.5" onMouseLeave={() => onHover(null)}>
      {sections.map((section, index) => {
        const from = index === 0 ? 0 : (section.bar ?? wave.length);
        const to = sections[index + 1]?.bar ?? wave.length;
        if (to <= from) return null;
        return (
          <button
            key={index}
            type="button"
            tabIndex={-1}
            title={[section.time, section.tag, section.title].filter(Boolean).join(' ')}
            onMouseEnter={() => onHover(index)}
            onClick={section.brief ? () => onOpen(index) : undefined}
            className={`min-w-0 h-full flex items-center sm:gap-px ${section.brief ? '' : 'cursor-default'}`}
            style={{ flex: `${to - from} 1 0` }}
          >
            {[...wave.slice(from, to)].map((level, bar) => (
              <span
                key={bar}
                className={`flex-1 min-w-0 sm:rounded-[1px] transition-colors ${
                  index === active ? 'bg-brand-yellow' : 'bg-zinc-200 dark:bg-zinc-700'
                }`}
                style={{ height: `${Math.max(8, (Number(level) / 9) * 100)}%` }}
              />
            ))}
          </button>
        );
      })}
    </div>
  );
}

/** 「11 段 · 207 句」，缺哪一項就少哪一項。時長另外靠右自成一欄，才能上下比 */
function metaOf(episode: EpisodeListItem) {
  return [
    episode.sections.length ? `${episode.sections.length} 段` : '',
    episode.lineCount ? `${episode.lineCount} 句` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** 找前／後一個有簡述的段落索引；找不到回傳 null */
function findAdjacentBrief(sections: EpisodeSection[], from: number, delta: -1 | 1): number | null {
  for (let i = from + delta; i >= 0 && i < sections.length; i += delta) {
    if (sections[i].brief) return i;
  }
  return null;
}

/** 預覽：月曆點到哪一天，這裡就換成那一集。卡片大小固定，目錄與簡述在裡面換面 */
function EpisodePreview({ episode }: { episode: EpisodeListItem }) {
  const duration = formatDuration(episode.durationMinutes);
  const hasSections = episode.sections.length > 0;
  const [page, setPage] = useState(0);
  // null＝在看目錄，數字＝點開了第幾段
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  // 滑鼠停在哪一段（目錄那一列或波形上），波形跟著亮
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const { pages, perPage } = sectionPaging(episode.sections.length);

  // 換集數時收回目錄的第一頁
  const [lastId, setLastId] = useState(episode.id);
  if (lastId !== episode.id) {
    setLastId(episode.id);
    setOpenIndex(null);
    setHoverIndex(null);
    setPage(0);
  }

  // 從波形點開的段落可能不在目前這一頁，翻過去，回目錄時才會停在那一段旁邊
  const openAt = (index: number) => {
    setOpenIndex(index);
    setHoverIndex(null);
    setPage(Math.floor(index / perPage));
  };

  const openSection = openIndex === null ? undefined : episode.sections[openIndex];
  const prevBrief = openIndex === null ? null : findAdjacentBrief(episode.sections, openIndex, -1);
  const nextBrief = openIndex === null ? null : findAdjacentBrief(episode.sections, openIndex, 1);

  return (
    <div className="group relative h-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-(--space-300) shadow-sm flex flex-col hover:border-brand-yellow/60 dark:hover:border-brand-yellow/50 transition-colors">
      {/* 整張卡片可點：連結鋪滿底層，頁籤靠 z-10 浮在上面 */}
      <Link
        href={`/episodes/${episode.id}`}
        aria-label={`看 ${episode.date} 這一回`}
        className="absolute inset-0 rounded-2xl"
      />

      {/* 手機寬度放不下一整列，時長換到日期下一行，不要把「週日」擠成兩行 */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 mb-(--space-200)">
        <div className="flex items-baseline gap-3 font-mono text-2xl md:text-[32px] md:leading-9 font-bold tracking-tight">
          <span className="tabular-nums">{episode.date.replace(/-/g, '/')}</span>
          <span>週{weekdayOf(episode.date)}</span>
        </div>
        {duration && (
          <span className="shrink-0 inline-flex items-center gap-1.5 tabular-nums text-sm text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
            <Clock size={14} />
            {duration}
          </span>
        )}
      </div>

      {hasSections && episode.wave && (
        <SpeechStrip
          wave={episode.wave}
          sections={episode.sections}
          active={hoverIndex ?? openIndex}
          onHover={setHoverIndex}
          onOpen={openAt}
        />
      )}

      {/* 這一列點開某一段時整條都是「回目錄」，不只箭頭；沒點開就放翻頁鈕。
          目錄只有一頁時沒東西可放，整列不畫，免得波形底下空一塊；卡片在 lg 以上定高，框一樣不會跳 */}
      {hasSections &&
        (openSection ? (
          // 底線與間距留在外框，浮影只包住那一行字，才會上下置中
          <div className="flex mt-(--space-100) min-h-11">
            <button
              type="button"
              onClick={() => setOpenIndex(null)}
              aria-label="回目錄"
              title="回目錄"
              className="relative z-10 flex-1 min-w-0 flex items-center gap-2 px-2 -mx-2 rounded-md text-left hover:bg-brand-yellow/10 dark:hover:bg-zinc-800 transition-colors"
            >
              <span className="shrink-0 flex text-brand-ochre dark:text-brand-yellow">
                <ChevronLeft size={16} />
              </span>
              {/* 標籤是 mono、標題是內文字體，行高不同，置中會錯位，改用 baseline 對齊。標籤都是中文字，跟標題同一套字體，字級也要一樣，差 1px 上緣就會高低不齊 */}
              <span className="min-w-0 flex items-baseline gap-2">
                {openSection.tag && (
                  <span className="shrink-0 font-mono text-base text-brand-ochre dark:text-brand-yellow">
                    {openSection.tag}
                  </span>
                )}
                <span className="min-w-0 truncate text-base text-zinc-600 dark:text-zinc-300">
                  {openSection.title}
                </span>
              </span>
            </button>
          </div>
        ) : (
          pages > 1 && (
            <div className="flex items-center mt-(--space-100) min-h-11">
              <div className="relative z-10 ml-auto flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  aria-label="上一頁目錄"
                  className="w-11 h-11 inline-flex items-center justify-center rounded-md disabled:opacity-30 enabled:hover:text-brand-ochre dark:enabled:hover:text-brand-yellow transition-colors"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="font-mono tabular-nums text-sm">
                  {page + 1}/{pages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(pages - 1, p + 1))}
                  disabled={page === pages - 1}
                  aria-label="下一頁目錄"
                  className="w-11 h-11 inline-flex items-center justify-center rounded-md disabled:opacity-30 enabled:hover:text-brand-ochre dark:enabled:hover:text-brand-yellow transition-colors"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )
        ))}

      {/* 這一格的高度由 flex-1 決定，跟裝什麼無關：目錄、單段簡述、沒逐字稿的告示都吃同一個框 */}
      {/* 上下留白要對稱：不然 hover 底色的下緣圓角會壓在裁切邊界上，看起來像被切掉 */}
      <div className="flex-1 min-h-0 grid [grid-template-rows:minmax(0,1fr)] py-4">
        {/* 裡面的列用 px-2 -mx-2 讓底色往外長，裁切框要跟著讓開同樣寬度，
            否則左側 8px 會被 overflow-hidden 切掉。px 再把內容推回原位置 */}
        <div className="[grid-area:1/1] min-h-0 overflow-hidden -mx-2 px-2">
          {!hasSections ? (
            <p className="text-base leading-[1.85] text-zinc-500 dark:text-zinc-400 italic">
              {NO_SUMMARY}
              <span className="block not-italic text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                逐字稿還沒補上，點進去可以先看原片。
              </span>
            </p>
          ) : openSection ? (
            <SectionBrief
              href={`/episodes/${episode.id}#section-${(openIndex ?? 0) + 1}`}
              section={openSection}
              index={openIndex ?? 0}
              total={episode.sections.length}
              onPrev={prevBrief === null ? undefined : () => openAt(prevBrief)}
              onNext={nextBrief === null ? undefined : () => openAt(nextBrief)}
            />
          ) : (
            <SectionIndex sections={episode.sections} page={page} onSelect={openAt} onHover={setHoverIndex} />
          )}
        </div>
      </div>

      {/* 回次跟箭頭一起釘在底部，中間用一條橫槓跟內容隔開；上方留白比卡片下緣小一階，讓這一列貼近它所屬的卡片底 */}
      <div className="mt-auto pt-(--space-200) border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-4">
        <div className="min-w-0 flex items-center gap-3 text-sm text-zinc-500 dark:text-zinc-400">
          <span className="shrink-0 font-bold">{episode.episodeLabel || `第 ${episode.episodeNumber} 回`}</span>
          {episode.guest && <span className="truncate">來賓：{episode.guest}</span>}
        </div>
        <ArrowRight
          size={18}
          className="shrink-0 text-zinc-500 dark:text-zinc-400 group-hover:text-brand-ochre dark:group-hover:text-brand-yellow group-hover:translate-x-0.5 transition-all"
        />
      </div>
    </div>
  );
}

/** 點開目錄某一段之後的那一面：簡述區可點進該段，段號與前後段切換鈕釘在框底 */
function SectionBrief({
  href,
  section,
  index,
  total,
  onPrev,
  onNext,
}: {
  href: string;
  section: EpisodeSection;
  index: number;
  total: number;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const showNav = Boolean(onPrev || onNext);
  const navButton =
    'w-11 h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 inline-flex items-center justify-center transition-[color,background-color,border-color,transform] enabled:hover:bg-brand-brown enabled:hover:text-brand-cream enabled:hover:border-transparent dark:enabled:hover:bg-brand-tan dark:enabled:hover:text-brand-ink enabled:active:scale-95 disabled:opacity-30';

  return (
    <div className="h-full min-h-0 flex flex-col">
      {/* 簡述整片是自己的連結：點它直接落到該段落，點卡片其他地方還是照舊進整集。
          手機不定高，留 min-h-48 讓連點換段時下方按鈕不跟著行數上下跳動 */}
      <Link
        href={href}
        aria-label={`看「${section.title}」這一段`}
        className="relative z-10 flex-1 min-h-48 lg:min-h-0 flex items-center px-2 py-3 -mx-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
      >
        <p className="max-w-[34em] text-xl leading-[1.8] text-zinc-600 dark:text-zinc-300">{section.brief}</p>
      </Link>
      {/* 移出 Link 外並抬到 z-10：按鈕不巢狀進連結，點偏在按鈕旁也不會穿透到底層整卡連結跳頁。
          pb-1 留出 4px，避免外框 overflow-hidden 裁掉 focus-visible 框線 */}
      <div className="relative z-10 pt-3 pb-1 flex items-center justify-between gap-3">
        <span className="min-w-0 truncate font-mono tabular-nums text-xs text-zinc-500 dark:text-zinc-400">
          第 {index + 1} 段 / 共 {total} 段{section.time && ` · ${section.time}`}
        </span>
        {showNav && (
          <div className="shrink-0 flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              disabled={!onPrev}
              aria-label="上一段"
              title="上一段"
              className={navButton}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!onNext}
              aria-label="下一段"
              title="下一段"
              className={navButton}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** 月曆：一次只顯示一個月，點有播的日子就換預覽 */
function MonthCalendar({
  group,
  selectedId,
  onSelect,
  onStep,
  canPrev,
  canNext,
}: {
  group: MonthGroup;
  selectedId: string;
  onSelect: (id: string) => void;
  onStep: (delta: number) => void;
  canPrev: boolean;
  canNext: boolean;
}) {
  // 同一天可能開多場直播（YYMMDD 與 YYMMDD-2）：收成陣列，點月曆格可輪流切換
  const byDay = new Map<number, EpisodeListItem[]>();
  for (const episode of group.episodes) {
    const day = parseDate(episode.date).day;
    const list = byDay.get(day);
    if (list) list.push(episode);
    else byDay.set(day, [episode]);
  }

  const firstWeekday = new Date(group.year, group.month - 1, 1).getDay();
  const daysInMonth = new Date(group.year, group.month, 0).getDate();
  // 一律補滿 6 週，切換月份時卡片高度才不會跳
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  // 44px 可點，但不畫框也不鋪底：箭頭剛好落在「日」「六」兩欄的中線上，不跟月份搶
  const stepButton = 'w-11 h-11 rounded-lg text-zinc-500 dark:text-zinc-400 inline-flex items-center justify-center transition-colors enabled:hover:bg-brand-brown enabled:hover:text-brand-cream dark:enabled:hover:bg-brand-tan dark:enabled:hover:text-brand-ink disabled:opacity-30';

  return (
    // 格子高度跟著寬度走，卡片太寬格子就變巨大，lg 以下限成一張手機月曆的寬度
    <div className="h-full min-h-0 w-full max-w-md lg:max-w-none mx-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-sm flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-(--space-100)">
        <button type="button" onClick={() => onStep(-1)} disabled={!canPrev} className={stepButton} aria-label="上個月">
          <ChevronLeft size={16} />
        </button>
        <div className="flex items-baseline gap-2">
          <span className="font-bold">
            {group.year} 年 {group.month} 月
          </span>
          <span className="font-mono tabular-nums text-xs text-zinc-500 dark:text-zinc-400">
            {group.episodes.length} 回
          </span>
        </div>
        <button type="button" onClick={() => onStep(1)} disabled={!canNext} className={stepButton} aria-label="下個月">
          <ChevronRight size={16} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-0.5 mb-1">
        {WEEKDAYS.map((weekday) => (
          <div key={weekday} className="text-center text-xs text-zinc-500 dark:text-zinc-400">
            {weekday}
          </div>
        ))}
      </div>

      {/* 格子比例固定，高度不跟著視窗變形；正方形看起來會偏高，壓 6% 才像方的。
          手機格子只有 44px 寬，維持正方形才按得準 */}
      <div className="grid grid-cols-7 gap-0.5 shrink-0 [&>*]:aspect-square sm:[&>*]:aspect-[16/15]">
        {cells.map((day, index) => {
          if (day === null) return <div key={`blank-${index}`} />;

          const dayEpisodes = byDay.get(day);
          if (!dayEpisodes || dayEpisodes.length === 0) {
            return (
              <div
                key={day}
                className="flex items-center justify-center rounded-lg font-mono tabular-nums text-sm text-zinc-500 dark:text-zinc-400"
              >
                {day}
              </div>
            );
          }

          const activeIdx = dayEpisodes.findIndex((ep) => ep.id === selectedId);
          const isSelected = activeIdx >= 0;
          const nextEpisode = isSelected
            ? dayEpisodes[(activeIdx + 1) % dayEpisodes.length]
            : dayEpisodes[0];
          const primary = isSelected ? dayEpisodes[activeIdx] : dayEpisodes[0];
          const dayTitle =
            dayEpisodes.length > 1
              ? `${primary.date}（共 ${dayEpisodes.length} 回，點擊切換）`
              : `${primary.date}　${primary.episodeLabel || `第 ${primary.episodeNumber} 回`}`;
          return (
            <button
              key={day}
              type="button"
              onClick={() => onSelect(nextEpisode.id)}
              aria-pressed={isSelected}
              title={dayTitle}
              className={`relative flex items-center justify-center rounded-lg font-mono tabular-nums text-sm font-bold transition-colors ${
                isSelected
                  ? 'bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink'
                  : 'bg-brand-yellow/10 dark:bg-brand-yellow/12 text-brand-brown dark:text-brand-yellow hover:bg-brand-yellow/25 dark:hover:bg-brand-yellow/25'
              }`}
            >
              {day}
              {dayEpisodes.length > 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-1 w-1 h-1 rounded-full ${
                    isSelected ? 'bg-brand-cream dark:bg-brand-ink' : 'bg-brand-yellow'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* 圖例緊跟著格子，看格子時順便看得到；放到最底下會被月概況隔開 */}
      <div className="mt-(--space-100) flex items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded bg-brand-yellow/25" />
          有直播
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded bg-brand-brown dark:bg-brand-tan" />
          目前選取
        </span>
      </div>

      <MonthDigest group={group} selectedId={selectedId} onSelect={onSelect} />
    </div>
  );
}

/** 長條旁邊的時長：未滿一小時只寫分鐘，超過寫「1:05」，右對齊後位數自己會排好 */
function clockOf(minutes: number | undefined) {
  if (!minutes) return '';
  if (minutes < 60) return `${minutes}`;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

const DIGEST_OPEN_STORAGE_KEY = 'jurii-digest-open';
/** 長條共用同一把固定尺（2 小時封頂）：1 小時刻度永遠停在正中央，不被極端長集壓縮全站 */
const DIGEST_SCALE_MINUTES = 120;

/** 月曆底下的該月概況：一回一條，長度就是直播長度 */
function MonthDigest({
  group,
  selectedId,
  onSelect,
}: {
  group: MonthGroup;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const totalMinutes = group.episodes.reduce((sum, episode) => sum + (episode.durationMinutes ?? 0), 0);
  const totalSections = group.episodes.reduce((sum, episode) => sum + episode.sections.length, 0);
  // 手機預設收起來，免得要多滑一大段才看得到預覽；展開過就記住。
  // SSR 一律當作收起，掛載後才採用儲存值，不然 hydration 對不起來
  const mounted = useHydrated();
  const [storedOpen, setStoredOpen] = useState(() => readStoredBoolean(DIGEST_OPEN_STORAGE_KEY, false));
  const open = mounted && storedOpen;
  const toggle = () => {
    setStoredOpen(!open);
    writeStoredBoolean(DIGEST_OPEN_STORAGE_KEY, !open);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col mt-(--space-150) pt-1 lg:pt-(--space-150) border-t border-zinc-100 dark:border-zinc-800">
      {/* lg 以下卡片不定高，月曆底下再接一整串長條會把預覽推出螢幕，所以這一列當成收折鈕；lg 以上永遠展開 */}
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className={`w-full min-h-11 lg:min-h-0 flex items-center justify-between gap-2 text-left tabular-nums text-xs leading-none text-zinc-500 dark:text-zinc-400 lg:pointer-events-none lg:mb-(--space-100)`}
      >
        <span>
          {[
            `${group.episodes.length} 回`,
            totalMinutes > 0 ? formatDuration(totalMinutes) : '',
            totalSections > 0 ? `${totalSections} 段` : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
        <ChevronDown size={14} className={`shrink-0 lg:hidden transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {/* 手機展開時一條 44px 好按；lg 以上長條想要 28px，位置不夠就一起壓扁；回數少的月份從上面排起，空白留在底下，不讓長條浮在半空 */}
      <div className={`flex-1 min-h-0 overflow-y-auto -mr-1 pr-1 flex-col lg:flex ${open ? 'flex' : 'hidden'}`}>
        {[...group.episodes].reverse().map((episode) => {
          const minutes = episode.durationMinutes ?? 0;
          const isSelected = episode.id === selectedId;
          const isOverCap = minutes > DIGEST_SCALE_MINUTES;
          const widthPct = minutes > 0 ? Math.max(6, Math.min(100, (minutes / DIGEST_SCALE_MINUTES) * 100)) : 0;
          const baseTitle = `${episode.date}　${episode.episodeLabel || `第 ${episode.episodeNumber} 回`}`;
          const rowTitle = isOverCap ? `${baseTitle}（實長 ${formatDuration(minutes)}，超過 2 小時基準）` : baseTitle;
          return (
            <button
              key={episode.id}
              type="button"
              onClick={() => onSelect(episode.id)}
              aria-pressed={isSelected}
              title={rowTitle}
              className="group w-full flex-none h-11 lg:h-auto lg:flex-[0_1_28px] lg:min-h-[16px] flex items-center gap-3"
            >
              <span
                className={`w-7 shrink-0 text-left font-mono tabular-nums text-xs transition-colors ${
                  isSelected
                    ? 'text-brand-ochre dark:text-brand-yellow'
                    : 'text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200'
                }`}
              >
                {monthDay(episode.date).slice(3)}
              </span>
              <span className="relative flex-1 h-[6px] rounded-full bg-zinc-100 dark:bg-zinc-800">
                {isOverCap ? (
                  /* 超過 2 小時：填滿軌道並在尾端以斜切斷開＋延伸尖端標示破表 */
                  <span className="relative flex items-center w-full h-full">
                    <span
                      className={`h-full w-[89%] rounded-l-full rounded-r-[1px] transition-colors ${
                        isSelected
                          ? 'bg-brand-brown dark:bg-brand-tan'
                          : 'bg-brand-yellow/40 group-hover:bg-brand-yellow/70'
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className="z-10 shrink-0 w-[3px] h-[10px] -mx-px skew-x-[-20deg] bg-white dark:bg-zinc-900"
                    />
                    <span
                      className={`h-full flex-1 -mr-[3px] rounded-l-[1px] rounded-r-full transition-colors ${
                        isSelected
                          ? 'bg-brand-brown dark:bg-brand-tan'
                          : 'bg-brand-ochre/90 dark:bg-brand-yellow/90 group-hover:bg-brand-ochre dark:group-hover:bg-brand-yellow'
                      }`}
                    />
                  </span>
                ) : (
                  <span
                    className={`block h-full rounded-full transition-colors ${
                      isSelected
                        ? 'bg-brand-brown dark:bg-brand-tan'
                        : 'bg-brand-yellow/40 group-hover:bg-brand-yellow/70'
                    }`}
                    style={{ width: `${widthPct}%` }}
                  />
                )}
                {/* 一小時的刻度，永遠停在正中央，不看數字也知道誰過線了 */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-[-2px] bottom-[-2px] w-px bg-zinc-300 dark:bg-zinc-600"
                />
              </span>
              <span
                className={`w-9 shrink-0 text-right font-mono tabular-nums text-xs transition-colors ${
                  isSelected
                    ? 'text-brand-ochre dark:text-brand-yellow'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {clockOf(minutes)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** 全部紀錄：一集一列，點列去那一回，點箭頭在原地展開段落目錄 */
function EpisodeRow({ episode, isSelected }: { episode: EpisodeListItem; isSelected: boolean }) {
  // 滑過去就展開；點箭頭可以釘住，觸控裝置沒有 hover 時也用得到
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const hasSections = episode.sections.length > 0;
  const hasTopics = episode.topics.length > 0;
  const meta = metaOf(episode);
  const duration = formatDuration(episode.durationMinutes);
  const open = hasSections && (hovered || pinned);
  // 亮色選取列有淡金底，zinc-500 疊上去只剩 4.3:1，深一階才過 4.5
  const muted = `${isSelected ? 'text-zinc-600' : 'text-zinc-500'} dark:text-zinc-400`;

  return (
    // 列與列靠留白分開，不畫線。左右負邊距讓選取底色往外長，文字左緣才會跟月份標題同一條線
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`-mx-(--space-100) sm:-mx-(--space-150) px-(--space-100) sm:px-(--space-150) rounded-xl transition-colors ${
        isSelected
          ? 'bg-brand-yellow/10 dark:bg-zinc-900 shadow-[inset_2px_0_0_var(--color-brand-brown)] dark:shadow-[inset_2px_0_0_var(--color-brand-tan)]'
          : 'hover:bg-brand-yellow/5 dark:hover:bg-zinc-900'
      }`}
    >
      <div className="flex items-center gap-(--space-100)">
        {/* 桌機三欄：日期｜話題（底下是次要資訊）｜時長。
            手機：日期、次要資訊、時長同一行，話題換到下面，只放兩個、一行一個，太長就截斷 */}
        <Link
          href={`/episodes/${episode.id}`}
          className="flex-1 min-w-0 grid grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[5rem_minmax(0,1fr)_auto] items-baseline gap-x-(--space-100) gap-y-(--space-050) py-(--space-150) rounded-xl"
        >
          <span className="col-start-1 row-start-1 font-mono tabular-nums text-sm sm:text-base text-zinc-600 dark:text-zinc-300">
            {monthDay(episode.date)}
            <span className={`ml-1 text-xs ${muted}`}>{weekdayOf(episode.date)}</span>
          </span>

          {hasTopics && (
            <span className="row-start-2 col-span-3 sm:row-start-1 sm:col-start-2 sm:col-span-1 min-w-0 flex flex-col sm:flex-row text-base font-medium text-zinc-900 dark:text-zinc-50">
              {episode.topics.map((topic, index) => (
                <span
                  key={topic}
                  className={`min-w-0 truncate ${index > 0 ? "sm:before:content-['／'] sm:before:text-zinc-400 dark:sm:before:text-zinc-500" : ''} ${index > 1 ? 'hidden sm:block' : ''}`}
                >
                  {topic}
                </span>
              ))}
            </span>
          )}

          <span
            className={`col-start-2 row-start-1 ${hasTopics ? 'sm:row-start-2' : ''} min-w-0 flex flex-wrap items-baseline gap-x-(--space-100) text-xs tabular-nums ${muted}`}
          >
            <span className="shrink-0">{episode.episodeLabel || `第 ${episode.episodeNumber} 回`}</span>
            {episode.guest && (
              <span className="shrink-0 font-bold text-brand-brown dark:text-brand-yellow">
                來賓：{episode.guest}
              </span>
            )}
            <span>{meta || (duration ? '' : NO_SUMMARY)}</span>
          </span>

          {duration && (
            <span className={`col-start-3 row-start-1 text-right whitespace-nowrap tabular-nums text-xs sm:text-sm ${muted}`}>
              {duration}
            </span>
          )}
        </Link>

        {hasSections && (
          <button
            type="button"
            onClick={() => setPinned((value) => !value)}
            onFocus={() => setHovered(true)}
            onBlur={() => setHovered(false)}
            aria-expanded={open}
            aria-label={open ? '收合段落目錄' : '展開段落目錄'}
            className="shrink-0 w-11 h-11 -mr-(--space-100) rounded-lg inline-flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-brand-ochre dark:hover:text-brand-yellow hover:bg-brand-yellow/10 dark:hover:bg-zinc-800 transition-colors"
          >
            <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      {/* 縮排＝日期欄 5rem＋欄距，段落目錄的左緣對齊話題 */}
      {open && (
        <div className="pb-(--space-200) sm:pl-[calc(5rem+var(--space-100))]">
          <SectionList sections={episode.sections} />
        </div>
      )}
    </div>
  );
}

const SELECTED_STORAGE_KEY = 'jurii-selected-episode';

export default function HomeEpisodeList({ episodes }: { episodes: EpisodeListItem[] }) {
  const { showCalendar } = useHomeLayout();

  const groups = groupByMonth(episodes);
  // 月曆由舊到新排，箭頭往右＝往後翻
  const months = [...groups].reverse();
  const latest = episodes[0];

  // 上次點的日期。SSR 跟首次 client render 一律當作沒有，掛載後才採用，
  // 不然 hydration 對不起來。集數被刪掉時 find 找不到，自動退回最新一集。
  const mounted = useHydrated();
  const [storedId] = useState(() => readStoredString(SELECTED_STORAGE_KEY));
  const [pickedId, setPickedId] = useState<string | null>(null);
  // 箭頭翻月只改月曆顯示的月份，不動選取；選新的一集就把它清掉
  const [steppedMonth, setSteppedMonth] = useState<number | null>(null);

  if (episodes.length === 0) return null;

  const selected =
    episodes.find((episode) => episode.id === (pickedId ?? (mounted ? storedId : null))) ?? latest;

  const handleSelect = (id: string) => {
    setPickedId(id);
    setSteppedMonth(null);
    writeStoredString(SELECTED_STORAGE_KEY, id);
  };

  // 沒翻頁的話，月曆就停在選取那一集所在的月份
  const selectedDate = parseDate(selected.date);
  const selectedMonth = months.findIndex(
    (group) => group.year === selectedDate.year && group.month === selectedDate.month,
  );
  const monthIndex = steppedMonth ?? (selectedMonth >= 0 ? selectedMonth : months.length - 1);
  const currentMonth = months[Math.min(monthIndex, months.length - 1)];

  return (
    <div className="mb-20 flex flex-col gap-(--space-600)">
      {/* 卡片高度寫死：目錄與簡述在同一個框裡換面，框不跟著內容變形 */}
      {showCalendar && (
        <section className="grid gap-4 lg:h-[calc(100svh-7.75rem)] lg:min-h-[34rem] lg:max-h-[44rem] lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_24rem] items-stretch">
          <div className="order-2 lg:order-1 min-h-0">
            <EpisodePreview episode={selected} />
          </div>
          <div className="order-1 lg:order-2 min-h-0">
            <MonthCalendar
              group={currentMonth}
              selectedId={selected.id}
              onSelect={handleSelect}
              onStep={(delta) => setSteppedMonth(monthIndex + delta)}
              canPrev={monthIndex > 0}
              canNext={monthIndex < months.length - 1}
            />
          </div>
        </section>
      )}

      <section>
        <SectionTitle note={`共 ${episodes.length} 回`}>全部紀錄</SectionTitle>
        <div className="flex flex-col gap-(--space-500) lg:gap-(--space-600)">
          {groups.map((group) => (
            // 寬螢幕把月份移到左欄並跟著捲動，往下翻時隨時知道在哪個月；窄螢幕月份疊在上面
            <div key={group.key} className="lg:grid lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-x-(--space-400)">
              <div className="lg:sticky lg:top-24 lg:self-start flex lg:flex-col items-baseline gap-x-(--space-150) gap-y-(--space-050) mb-(--space-100) lg:mb-0 lg:pt-2">
                <span className="text-xl lg:text-2xl font-bold whitespace-nowrap">
                  {group.year} 年 {group.month} 月
                </span>
                <span className="font-mono tabular-nums text-sm text-zinc-500 dark:text-zinc-400">
                  {group.episodes.length} 回
                </span>
              </div>
              <div className="min-w-0">
              {group.episodes.map((episode) => (
                <EpisodeRow
                  key={episode.id}
                  episode={episode}
                  isSelected={showCalendar && episode.id === selected.id}
                />
              ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
