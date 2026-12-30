'use client';

import { memo, useEffect, useMemo } from 'react';
import { LockKeyhole } from 'lucide-react';
import type { EpisodeCard } from '@/lib/markdown';
import { formatSeconds } from '@/lib/songs-types';
import { useCurrentSection } from '@/lib/use-current-section';
import { MUTED, TAG, TILE } from './PageParts';
import { MobileToc, SideToc } from './SectionToc';
import { groupBySection, highlightText, type NumberedLine } from './TranscriptList';

const Lines = memo(function Lines({ lines, keyword, long }: { lines: NumberedLine[]; keyword: string; long: boolean }) {
  return (
    <ul className="gap-x-8 md:columns-2">
      {lines.map((line) => (
        <li key={line.index} className={`grid break-inside-avoid gap-3 py-[7px] text-body ${long ? 'grid-cols-[4.25rem_minmax(0,1fr)]' : 'grid-cols-[3.5rem_minmax(0,1fr)]'}`}>
          <span className={`flex h-7 items-center font-mono text-meta tracking-tight tabular-nums ${MUTED}`}>{formatSeconds(Math.floor(line.seconds))}</span>
          <span>{highlightText(line.text, keyword)}</span>
        </li>
      ))}
    </ul>
  );
});

const NOTICE = {
  hidden: ['這支直播在 YouTube 上沒有公開', '沒辦法邊聽邊看，逐字稿完整保留在下面。'],
  blocked: ['這支影片只能在 YouTube 上播放', '請用上面的「YouTube 收聽」打開，逐字稿在下面對照。'],
  none: ['這一集沒有直播影片', '逐字稿完整保留在下面。'],
};

/** 影片不能在站內播的集數：逐字稿直接攤在頁面上，照段落分開，寬的畫面一段排兩欄 */
export default function TranscriptText({
  lines,
  sectionOf,
  cards,
  endSeconds,
  keyword,
  search,
  video,
  active,
  jump,
  onProgrammaticScroll,
}: {
  lines: NumberedLine[];
  sectionOf: number[];
  cards: EpisodeCard[];
  endSeconds: number;
  keyword: string;
  search: React.ReactNode;
  /** 為什麼不能邊聽邊看：沒有公開、公開了但不准在別的網站播、根本沒有影片 */
  video: keyof typeof NOTICE;
  active: boolean;
  /** 從段落紀錄或圖卡點時間碼過來，要落在第幾段（從 0 起算） */
  jump?: { section: number; n: number } | null;
  onProgrammaticScroll?: () => void;
}) {
  const groups = useMemo(() => groupBySection(lines, sectionOf), [lines, sectionOf]);
  const current = Math.min(useCurrentSection(cards.map((_, index) => `lines-${index + 1}`)), Math.max(0, cards.length - 1));

  useEffect(() => {
    if (!jump) return;
    onProgrammaticScroll?.();
    document.getElementById(`lines-${jump.section + 1}`)?.scrollIntoView({ block: 'start' });
  }, [jump, onProgrammaticScroll]);

  // 搜尋時沒有結果的段落不在畫面上，目錄跟著收起來
  const toc = !keyword && active && cards.length > 0 && {
    sections: cards,
    endSeconds,
    current,
    anchor: 'lines',
    onOpen: (section: number) => {
      onProgrammaticScroll?.();
      document.getElementById(`lines-${section}`)?.scrollIntoView({ block: 'start' });
    },
  };

  return (
    <div className="grid grid-cols-1 items-start gap-x-7 min-[68.75rem]:grid-cols-[minmax(0,864px)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className={`flex items-center gap-5 rounded-2xl p-4 md:px-6 md:py-5 ${TILE}`}>
          <LockKeyhole size={28} aria-hidden="true" className="shrink-0 max-md:hidden" />
          <p className="text-meta">
            <b className="block text-body">{NOTICE[video][0]}</b>
            {NOTICE[video][1]}
          </p>
        </div>
        <div className="mt-3.5 mb-1">{search}</div>
        {toc && <MobileToc className="min-[68.75rem]:hidden" {...toc} />}
        <div id="transcript-lines" className="scroll-mt-[calc(var(--episode-sticky-h,var(--header-h))+var(--space-200))]">
          {groups.map(({ section, lines: rows }, index) => {
            const card = cards[section];
            return (
              <section key={`${section}-${index}`} id={card && `lines-${section + 1}`} className="scroll-mt-[calc(var(--header-h)+40px)] pt-6 lg:scroll-mt-[calc(var(--episode-sticky-h,var(--header-h))+40px)] min-[68.75rem]:scroll-mt-(--episode-sticky-h)">
                {card && (
                  <h3 className="mb-1.5 text-body font-bold">
                    {card.tag && <span className={`mr-2.5 font-normal ${TAG}`}>{card.tag}</span>}
                    {card.title}
                  </h3>
                )}
                <Lines lines={rows} keyword={keyword} long={endSeconds >= 3600} />
              </section>
            );
          })}
          {lines.length === 0 && <p className={`py-12 text-center text-body ${MUTED}`}>沒有找到「{keyword}」，換個詞試試。</p>}
        </div>
      </div>
      {toc && <SideToc className="max-[68.75rem]:hidden" {...toc} />}
    </div>
  );
}
