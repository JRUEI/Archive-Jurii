'use client';

import { EpisodeData, EpisodeCard } from '@/lib/markdown';
import { motion, useScroll } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { useFocusMode } from './FocusModeProvider';
import { scrollBehavior } from '@/lib/motion';
import { timeToSeconds } from '@/lib/format';
import { useCurrentSection } from '@/lib/use-current-section';
import { ChevronDown, List, Play } from 'lucide-react';
import { MUTED, PROSE, RULE, TAG, TAG_ON_TINT } from './PageParts';

type OpenSection = (section: number) => void;

/** 段落目錄：時間＋標題。current 是目前讀到的那一段，沒傳就不標 */
function SectionToc({ cards, current, onOpen, label, className }: { cards: EpisodeCard[]; current?: number; onOpen: OpenSection; label: string; className: string }) {
  const boxRef = useRef<HTMLElement>(null);

  // 目錄比視窗高時，把目前那一段捲到中間。只動目錄自己的捲軸，不用 scrollIntoView（會連整頁一起捲）
  useEffect(() => {
    const box = boxRef.current;
    if (current === undefined || !box || box.scrollHeight <= box.clientHeight) return;
    const row = box.querySelector<HTMLElement>('[aria-current]');
    if (row) box.scrollTop = row.offsetTop - box.clientHeight / 2;
  }, [current]);

  const open = (event: MouseEvent, section: number) => {
    // 要另開分頁的點法照瀏覽器原本的來
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onOpen(section);
  };

  return (
    <nav ref={boxRef} aria-label={label} className={className}>
      {cards.map((card, index) => (
        <a
          key={index}
          href={`#section-${index + 1}`}
          onClick={(event) => open(event, index + 1)}
          aria-current={index === current ? 'true' : undefined}
          className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 rounded-lg px-2 py-1.5 text-meta text-zinc-700 transition-colors hover:bg-brand-yellow/14 hover:text-foreground focus-visible:-outline-offset-2 aria-[current]:bg-brand-yellow/14 aria-[current]:text-foreground dark:text-zinc-300 dark:hover:text-foreground dark:aria-[current]:text-foreground"
        >
          <span className={`min-w-[5ch] font-mono tabular-nums ${MUTED}`}>{card.time}</span>
          <span>{card.title}</span>
        </a>
      ))}
    </nav>
  );
}

/** 手機的目錄：貼在站頂底下的一條，寫目前讀到哪一段，點開就是整份目錄 */
function MobileToc({ cards, current, onOpen }: { cards: EpisodeCard[]; current: number; onOpen: OpenSection }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const card = cards[current];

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

  return (
    // -mt 抵掉分頁列的下邊距，這一條才會貼著分頁列
    <div ref={rootRef} className={`md:hidden sticky top-(--header-h) z-20 -mx-4 -mt-(--space-300) mb-(--space-400) border-b bg-background ${RULE}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`段落目錄，目前第 ${current + 1} 段：${card.title}`}
        className="flex min-h-13 w-full items-center gap-2.5 px-4 text-left text-body font-bold focus-visible:-outline-offset-2"
      >
        <List size={16} aria-hidden="true" className="shrink-0" />
        {card.time && <span className={`font-mono tabular-nums ${TAG}`}>{card.time}</span>}
        <span className="min-w-0 flex-1 truncate">{card.title}</span>
        <span className={`shrink-0 text-meta font-normal tabular-nums ${MUTED}`}>{current + 1} / {cards.length}</span>
        <ChevronDown size={16} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <SectionToc
          cards={cards}
          current={current}
          label="段落目錄"
          onOpen={(section) => {
            setOpen(false);
            onOpen(section);
          }}
          className={`absolute inset-x-4 top-full mt-2 max-h-[60svh] overflow-y-auto overscroll-contain rounded-2xl border bg-white p-2 shadow-xl dark:bg-zinc-900 [&>a]:py-2.5 ${RULE}`}
        />
      )}
    </div>
  );
}

function SectionBlock({ card, index, isFocusMode, onSeek }: { card: EpisodeCard, index: number, isFocusMode: boolean, onSeek?: (sec: number) => void }) {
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
  const focusClass = !isFocusMode
    ? ''
    : isActive
      ? '-mx-4 rounded-2xl bg-brand-yellow/8 px-4 pt-4 cursor-pointer md:-mx-5 md:px-5 shadow-[0_0_24px_rgba(201,162,39,0.18)]'
      : 'opacity-40 cursor-pointer';

  return (
    <section
      ref={ref}
      id={`section-${index + 1}`}
      // 手機頂端多一條目錄（52px），落點要再往下讓
      className={`scroll-mt-[calc(var(--header-h)+68px)] md:scroll-mt-[calc(var(--header-h)+var(--space-300))] mb-8 border-b pb-8 last:mb-0 last:border-b-0 last:pb-0 md:mb-(--space-500) md:pb-(--space-500) transition-[opacity,background-color] duration-500 ease-out ${RULE} ${focusClass}`}
      onClick={() => isFocusMode && ref.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })}
    >
      <div className={`flex min-h-8 items-center gap-3 text-meta ${TAG}`}>
        {card.time && (onSeek ? (
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              onSeek(timeToSeconds(card.time ?? ''));
            }}
            title="跳到逐字稿這一段，從這裡開始播"
            aria-label={`${card.time}，跳到逐字稿這一段開始播`}
            className={`-my-1.5 inline-flex min-h-11 items-center gap-1.5 font-mono tabular-nums cursor-pointer transition-colors hover:text-foreground ${MUTED}`}
          >
            <Play size={12} fill="currentColor" aria-hidden="true" className="shrink-0" />
            {card.time}
          </button>
        ) : (
          <span className={`font-mono tabular-nums ${MUTED}`}>{card.time}</span>
        ))}
        {card.tag && <span>{card.tag}</span>}
      </div>
      <h3 className="text-item">{card.title}</h3>

      <div className="mt-(--space-200) grid grid-cols-1 gap-(--space-200)">
        {card.content.map((line, lineIdx) => {
          if (line.startsWith('QUOTE:')) {
            return (
              <blockquote key={lineIdx} className={`rounded-xl bg-brand-yellow/8 px-4 py-3 ${PROSE}`}>
                {line.replace('QUOTE:', '')}
              </blockquote>
            );
          }

          const labelled = line.match(/^\*\s*\*\*(.*?)\*\*[：:]?\s*(.*)$/);
          if (labelled) {
            return (
              // 左右兩欄行高不同，用 baseline 讓小標跟內文第一行對齊
              <div key={lineIdx} className="grid gap-1 md:grid-cols-[8rem_minmax(0,1fr)] md:items-baseline md:gap-(--space-300)">
                <div className="text-body font-bold">{labelled[1]}</div>
                <div className={PROSE}>{labelled[2]}</div>
              </div>
            );
          }

          return (
            <p key={lineIdx} className={PROSE}>
              {line.replace(/^\*\s*/, '')}
            </p>
          );
        })}
      </div>
    </section>
  );
}

function LosslessText({ cards, onSeekSection, onOpenSection }: { cards: EpisodeCard[]; onSeekSection?: (sec: number) => void; onOpenSection: OpenSection }) {
  const { scrollYProgress } = useScroll();
  const { isFocusMode } = useFocusMode();
  const current = Math.min(useCurrentSection(cards.map((_, index) => `section-${index + 1}`)), Math.max(0, cards.length - 1));

  if (cards.length === 0) return <p className={PROSE}>這一集還沒有段落紀錄。</p>;

  return (
    <>
      <motion.div
        className="fixed top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-brand-yellow to-brand-brown origin-left z-[var(--z-toast)]"
        style={{ scaleX: scrollYProgress }}
      />
      <div className="w-full md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:gap-(--space-500)">
        <SectionToc
          cards={cards}
          current={current}
          onOpen={onOpenSection}
          label="段落目錄"
          className="max-md:hidden sticky top-[calc(var(--header-h)+var(--space-300))] max-h-[calc(100svh-var(--header-h)-var(--space-600))] self-start overflow-y-auto [scrollbar-width:thin]"
        />
        <MobileToc cards={cards} current={current} onOpen={onOpenSection} />
        <div className="min-w-0">
          {cards.map((card, idx) => (
            <SectionBlock key={idx} card={card} index={idx} isFocusMode={isFocusMode} onSeek={onSeekSection} />
          ))}
        </div>
      </div>
    </>
  );
}

export default function TextMode({ episode, isLossless, onSeekSection, onOpenSection }: { episode: EpisodeData, isLossless: boolean, onSeekSection?: (sec: number) => void, onOpenSection: OpenSection }) {
  if (isLossless) return <LosslessText cards={episode.cards} onSeekSection={onSeekSection} onOpenSection={onOpenSection} />;

  return (
    <div className="w-full grid gap-10 md:grid-cols-[minmax(0,1fr)_15rem] md:gap-(--space-600)">
      <div className="grid grid-cols-1 content-start gap-(--space-300)">
        {episode.summary.map((item, idx) => (
          <div key={idx} className={PROSE}>
            <ReactMarkdown>{item}</ReactMarkdown>
          </div>
        ))}
      </div>
      {episode.cards.length > 0 && (
        <aside className="md:sticky md:top-[calc(var(--header-h)+var(--space-300))] md:self-start">
          <h2 className={`mb-2 text-meta font-bold ${TAG_ON_TINT}`}>這一集的 {episode.cards.length} 段</h2>
          <SectionToc
            cards={episode.cards}
            onOpen={onOpenSection}
            label="段落目錄"
            className="-mx-2 max-md:[&>a]:py-2.5 md:max-h-[calc(100svh-var(--header-h)-5rem)] md:overflow-y-auto [scrollbar-width:thin]"
          />
        </aside>
      )}
    </div>
  );
}
