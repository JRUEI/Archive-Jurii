'use client';

import type { EpisodeCard, EpisodeData, EpisodeHead } from '@/lib/markdown';
import { motion, useScroll } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { useEffect, useRef, useState } from 'react';
import { useFocusMode } from './FocusModeProvider';
import { scrollBehavior } from '@/lib/motion';
import { clock, timeToSeconds } from '@/lib/format';
import { useCurrentSection } from '@/lib/use-current-section';
import { Play } from 'lucide-react';
import { CARD, MUTED, PROSE, RULE, TAG } from './PageParts';
import SectionToc, { MobileToc, SectionHalf } from './SectionToc';

interface TextModeProps {
  episode: EpisodeData;
  head: EpisodeHead;
  /** 影片看得到：時間碼是「從這裡開始播」；看不到就只是跳到那一段的逐字稿 */
  canPlay: boolean;
  onSeekSection?: (seconds: number) => void;
  onOpenSection: (section: number) => void;
}

/** 一段裡的一條：小標＋內文、一句原話，或只有內文。wide 是整列都給它 */
function Line({ line, wide }: { line: string; wide: boolean }) {
  const span = wide ? 'min-[68.75rem]:col-span-2' : '';
  if (line.startsWith('QUOTE:')) {
    return <blockquote className={`border-l-[3px] border-brand-yellow pl-3 min-[68.75rem]:col-span-2 ${PROSE}`}>{line.replace('QUOTE:', '')}</blockquote>;
  }
  const labelled = line.match(/^\*\s*\*\*(.*?)\*\*[：:]?\s*(.*)$/);
  if (labelled) {
    return (
      <div className={span}>
        <h4 className="text-body font-bold">{labelled[1]}</h4>
        <p className={PROSE}>{labelled[2]}</p>
      </div>
    );
  }
  return <p className={`min-[68.75rem]:col-span-2 ${PROSE}`}>{line.replace(/^\*\s*/, '')}</p>;
}

function SectionBlock({ card, index, isMain, isFocusMode, canPlay, onSeek }: { card: EpisodeCard; index: number; isMain: boolean; isFocusMode: boolean; canPlay: boolean; onSeek?: (seconds: number) => void }) {
  const ref = useRef<HTMLElement>(null);
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    if (!isFocusMode) return;

    const observer = new IntersectionObserver(([entry]) => {
      setIsActive(entry.isIntersecting);
    }, { rootMargin: '-30% 0px -40% 0px', threshold: 0 });

    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [isFocusMode]);

  // 發光特效：畫面中間那一段亮起來，其他變淡
  const focusClass = !isFocusMode ? '' : isActive ? 'cursor-pointer !border-brand-yellow/60 shadow-[0_0_24px_rgba(201,162,39,0.18)]' : 'opacity-40 cursor-pointer';
  const time = clock(card.time);
  // 單數條時，最後一條不要只佔半邊
  const labels = card.content.filter((line) => /^\*\s*\*\*/.test(line));
  const loner = labels.length % 2 ? labels.at(-1) : undefined;

  return (
    <section
      ref={ref}
      id={`section-${index + 1}`}
      // 手機頂端多一條目錄（52px），桌機頂端多凍結分頁列（48px），落點都要往下讓
      className={`scroll-mt-[calc(var(--header-h)+62px)] px-4 pt-3.5 pb-4.5 transition-[opacity,border-color] duration-500 ease-out md:scroll-mt-[calc(var(--header-h)+var(--space-200))] lg:scroll-mt-[calc(var(--episode-sticky-h,var(--header-h))+var(--space-200))] md:px-7 md:pt-5 md:pb-6 ${CARD} ${focusClass}`}
      onClick={() => isFocusMode && ref.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })}
    >
      <div className={`flex min-h-6 items-center gap-3 text-meta ${TAG}`}>
        {card.time && (onSeek ? (
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              onSeek(timeToSeconds(card.time ?? ''));
            }}
            title={canPlay ? '跳到逐字稿這一段，從這裡開始播' : '跳到逐字稿這一段'}
            aria-label={canPlay ? `${time}，跳到逐字稿這一段開始播` : `${time}，看這一段的逐字稿`}
            className={`-my-2.5 -ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 font-mono tracking-tight tabular-nums cursor-pointer transition-colors hover:text-foreground ${MUTED}`}
          >
            {canPlay && <Play size={12} fill="currentColor" aria-hidden="true" className="shrink-0" />}
            {time}
          </button>
        ) : (
          <span className={`font-mono tracking-tight tabular-nums ${MUTED}`}>{time}</span>
        ))}
        {card.tag && <span>{card.tag}</span>}
      </div>
      <h3 className={`mt-1 ${isMain ? 'text-section' : 'text-item'}`}>{card.title}</h3>
      {card.brief && <p className="mt-1.5 text-body leading-reading">{card.brief}</p>}

      {card.content.length > 0 && (
        <div className={`mt-(--space-200) grid grid-cols-1 gap-x-8 gap-y-4 border-t pt-(--space-200) min-[68.75rem]:grid-cols-2 ${RULE}`}>
          {card.content.map((line, lineIdx) => (
            <Line key={lineIdx} line={line} wide={line === loner} />
          ))}
        </div>
      )}
    </section>
  );
}

function LosslessText({ episode, head, canPlay, onSeekSection, onOpenSection }: TextModeProps) {
  const { cards } = episode;
  const { scrollYProgress } = useScroll();
  const { isFocusMode } = useFocusMode();
  const current = Math.min(useCurrentSection(cards.map((_, index) => `section-${index + 1}`)), Math.max(0, cards.length - 1));

  if (cards.length === 0) return <p className={PROSE}>這一集還沒有段落紀錄。</p>;

  const toc = { sections: cards, endSeconds: head.endSeconds, main: head.mainSections, current, onOpen: onOpenSection };
  return (
    <>
      <motion.div
        className="fixed top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-brand-yellow to-brand-brown origin-left z-[var(--z-toast)]"
        style={{ scaleX: scrollYProgress }}
      />
      <div className="md:grid md:grid-cols-[220px_minmax(0,1fr)] md:gap-x-6 min-[68.75rem]:grid-cols-[272px_minmax(0,1fr)] min-[68.75rem]:gap-x-8">
        <SectionToc className="max-md:hidden md:-ml-1.5" {...toc} />
        {/* -mt 抵掉分頁列的下邊距，這一條才會貼著分頁列 */}
        <MobileToc className="-mt-(--space-300) mb-3 md:hidden" {...toc} />
        <div className="grid min-w-0 grid-cols-1 gap-2.5 md:gap-3">
          {cards.map((card, idx) => (
            <SectionBlock key={idx} card={card} index={idx} isMain={head.mainSections.includes(idx)} isFocusMode={isFocusMode} canPlay={canPlay} onSeek={onSeekSection} />
          ))}
        </div>
      </div>
    </>
  );
}

/** 精簡總結：中間總結，左右是前半、後半的段落。窄一點時段落移到下面，還是左右兩欄 */
function SummaryText({ episode, head, onOpenSection }: TextModeProps) {
  const toc = { sections: episode.cards, endSeconds: head.endSeconds, main: head.mainSections, onOpen: onOpenSection };
  return (
    <div className="grid grid-cols-1 items-start gap-7 md:grid-cols-2 md:gap-x-9 min-[68.75rem]:grid-cols-[minmax(0,1fr)_500px_minmax(0,1fr)]">
      <div className="grid grid-cols-1 gap-5 md:col-span-2 md:mx-auto md:max-w-[640px] min-[68.75rem]:col-span-1 min-[68.75rem]:col-start-2 min-[68.75rem]:row-start-1">
        {episode.summary.map((item, idx) => (
          <div key={idx} className={`${PROSE} first:text-foreground dark:first:text-foreground`}>
            <ReactMarkdown>{item}</ReactMarkdown>
          </div>
        ))}
      </div>
      <SectionHalf half="first" className="min-[68.75rem]:col-start-1 min-[68.75rem]:row-start-1" {...toc} />
      <SectionHalf half="second" className="min-[68.75rem]:col-start-3 min-[68.75rem]:row-start-1" {...toc} />
    </div>
  );
}

export default function TextMode({ isLossless, ...props }: TextModeProps & { isLossless: boolean }) {
  return isLossless ? <LosslessText {...props} /> : <SummaryText {...props} />;
}
