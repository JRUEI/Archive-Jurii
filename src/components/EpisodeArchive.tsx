'use client';

import { memo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { formatDuration, parseDate, weekdayOf } from '@/lib/format';
import type { EpisodeListItem } from '@/lib/markdown';
import { chipClass, MUTED, RULE, SectionHeading, TAG, TEXT_BUTTON } from './PageParts';

export type MonthGroup = {
  key: string;
  year: number;
  month: number;
  episodes: EpisodeListItem[];
};

const WAVE_HEIGHT = 20;

/** 講話密度縮成一條細帶。一集近百根柱子，畫成一條 path 而不是近百個元素，41 集一起上來才不會拖慢 */
function SpeechWave({ wave }: { wave: string }) {
  const bars = [...wave]
    .map((level, index) => {
      const height = Math.max(2, (Number(level) / 9) * WAVE_HEIGHT);
      return `M${index} ${(WAVE_HEIGHT - height) / 2}h.72v${height}h-.72z`;
    })
    .join('');
  return (
    <svg
      viewBox={`0 0 ${wave.length} ${WAVE_HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="my-2 block h-3.5 w-full fill-zinc-300 dark:fill-zinc-700 md:my-3 md:h-5"
    >
      <path d={bars} />
    </svg>
  );
}

/** 一列「標籤 標題」。標籤占固定寬度，標題左緣才會對齊 */
function TopicRow({ tag, title, small, className = '' }: { tag?: string; title: string; small?: boolean; className?: string }) {
  return (
    <li className={`flex items-baseline gap-2.5 ${small ? 'text-meta text-zinc-700 dark:text-zinc-300' : 'text-body'} ${className}`}>
      {tag && <span className={`min-w-[3.5em] shrink-0 text-meta ${TAG}`}>{tag}</span>}
      <span className={`min-w-0 ${small ? '' : 'truncate'}`}>{title}</span>
    </li>
  );
}

/** 一集一張卡：整張點進去看，右下（手機右上）的「N 段」在原地展開目錄 */
const EpisodeTile = memo(function EpisodeTile({ episode, isSelected }: { episode: EpisodeListItem; isSelected: boolean }) {
  const [open, setOpen] = useState(false);
  const { month, day } = parseDate(episode.date);
  const duration = formatDuration(episode.durationMinutes);
  const listId = `sections-${episode.id}`;
  // 話題是從段落標題挑出來的，回頭找同名的段落就有標籤
  const topics = episode.topics.map((title) => ({ title, tag: episode.sections.find((section) => section.title === title)?.tag }));

  return (
    <article
      className={`relative rounded-2xl border bg-white px-5 pt-3.5 pb-4 transition-colors dark:bg-zinc-900 md:px-6 md:pt-5 md:pb-2 ${
        isSelected ? 'border-brand-yellow/60' : 'border-zinc-200 hover:border-brand-yellow/55 dark:border-zinc-800 dark:hover:border-brand-yellow/55'
      }`}
    >
      {/* 連結鋪滿整張卡，展開鈕疊在上面 */}
      <Link href={`/episodes/${episode.id}`} aria-label={`看 ${episode.date} 這一回`} className="absolute inset-0 rounded-2xl" />

      <div className={`flex flex-wrap items-baseline gap-x-3.5 pr-[4.75rem] text-meta md:pr-0 ${MUTED}`}>
        <span>
          <span className="mr-1.5 font-mono text-item tabular-nums text-foreground">
            {String(month).padStart(2, '0')}/{String(day).padStart(2, '0')}
          </span>
          週{weekdayOf(episode.date)}
        </span>
        {episode.guest && <span className={TAG}>來賓：{episode.guest}</span>}
        {duration && <span className="whitespace-nowrap tabular-nums md:ml-auto">{duration}</span>}
      </div>

      {episode.wave && <SpeechWave wave={episode.wave} />}

      {topics.length > 0 ? (
        <ul className="grid grid-cols-1 gap-1 md:gap-2">
          {topics.map((topic, index) => (
            <TopicRow key={topic.title} {...topic} className={index > 1 ? 'max-md:hidden' : ''} />
          ))}
        </ul>
      ) : (
        <p className={`my-2 text-meta ${MUTED}`}>尚未整理摘要</p>
      )}

      <div className={`flex items-center justify-between text-meta max-md:absolute max-md:top-1.5 max-md:right-5 md:mt-2 md:min-h-11 ${MUTED}`}>
        <span className="max-md:hidden">{episode.episodeLabel || `第 ${episode.episodeNumber} 回`}</span>
        {episode.sections.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-label={`${open ? '收合' : '展開'} ${episode.date} 的 ${episode.sections.length} 段目錄`}
            className={`${TEXT_BUTTON} relative z-[1] -mr-3`}
          >
            {episode.sections.length} 段
            <ChevronDown size={16} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      {open && (
        <ul id={listId} className={`mt-3 grid grid-cols-1 gap-x-4 gap-y-1 border-t pt-3 md:mt-1 md:mb-3 md:grid-cols-2 ${RULE}`}>
          {episode.sections.map((section, index) => (
            <TopicRow key={`${section.tag}-${index}`} tag={section.tag} title={section.title} small />
          ))}
        </ul>
      )}
    </article>
  );
});

/** 全部紀錄：依月份分組的卡片，桌機兩欄、手機一欄 */
export default function EpisodeArchive({ groups, total, selectedId }: { groups: MonthGroup[]; total: number; selectedId?: string }) {
  const latestYear = groups[0].year;
  return (
    <section>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <SectionHeading note={`共 ${total} 回`}>全部紀錄</SectionHeading>
        {/* 手機月份一多就橫向滑，鋪到螢幕邊才看得出右邊還有 */}
        <nav aria-label="跳到月份" className="flex gap-1 overflow-x-auto [scrollbar-width:none] max-md:-mx-6 max-md:w-[calc(100%+3rem)] max-md:px-6 md:ml-auto">
          {groups.map((group, index) => (
            // 看得到這一排的時候，底下就是最新的月份
            <a key={group.key} href={`#month-${group.key}`} className={chipClass(index === 0)}>
              {group.year === latestYear ? '' : `${group.year} 年 `}
              {group.month} 月
            </a>
          ))}
        </nav>
      </div>

      {groups.map((group) => (
        <section key={group.key} id={`month-${group.key}`} className="scroll-mt-[calc(var(--header-h)+var(--space-200))] mt-6 md:mt-(--space-400)">
          <h3 className="mb-4 flex items-baseline gap-3 text-item">
            {group.year} 年 {group.month} 月
            <span className={`text-meta font-normal ${MUTED}`}>
              {[`${group.episodes.length} 回`, formatDuration(group.episodes.reduce((sum, episode) => sum + (episode.durationMinutes ?? 0), 0))]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </h3>
          <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 md:gap-4">
            {group.episodes.map((episode) => (
              <EpisodeTile key={episode.id} episode={episode} isSelected={episode.id === selectedId} />
            ))}
          </div>
        </section>
      ))}
    </section>
  );
}
