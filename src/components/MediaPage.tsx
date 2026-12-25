'use client';

import { Suspense, useEffect, useRef, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { notifyQueryChange, restoreStashedQuery } from '@/lib/use-query';
import MediaTabs from './MediaTabs';
import { BrowsePage, chipClass, MUTED } from './PageParts';

/** 站內連結只換 ? 後面時不會重新掛載頁面，靠這裡通知 */
export function QuerySync() {
  const params = useSearchParams();
  useEffect(restoreStashedQuery, []);
  useEffect(notifyQueryChange, [params]);
  return null;
}

/** 歌曲、影片、Shorts、歷程四頁共用的外框：頁標題＋分頁列 */
export default function MediaPage({ children }: { children: ReactNode }) {
  return (
    <BrowsePage>
      <Suspense>
        <QuerySync />
      </Suspense>
      <h1 className="text-title">歌曲・影片</h1>
      <MediaTabs />
      {children}
    </BrowsePage>
  );
}

/** 手機排成一列往左滑，右緣淡出表示後面還有；桌機折行 */
export function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const lastPicked = useRef<Element | null>(null);
  // 選中的那顆如果在畫面外（用網址開進來、按上一頁），捲到看得見的地方
  useEffect(() => {
    const row = ref.current!;
    const picked = row.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (picked && picked !== lastPicked.current) {
      const box = row.getBoundingClientRect();
      const chip = picked.getBoundingClientRect();
      if (chip.left < box.left || chip.right > box.right - 40) row.scrollLeft += chip.left - box.left - (box.width - chip.width) / 2;
    }
    lastPicked.current = picked;
  });
  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      className="flex gap-0.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] max-md:-mx-4 max-md:pr-10 max-md:pl-0.5 max-md:[mask-image:linear-gradient(to_left,transparent,black_2.5rem)] max-md:sm:-mx-6 max-md:sm:pl-2.5 md:-ml-3.5 md:flex-wrap"
    >
      {children}
    </div>
  );
}

/** 篩選用的切換鈕，右邊帶筆數 */
export function Chip({ on, count, onClick, children, label }: { on: boolean; count?: number; onClick: () => void; children: ReactNode; label?: string }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} onClick={onClick} className={`${chipClass(on)} gap-1.5`}>
      {children}
      {count !== undefined && <span className={`font-normal tabular-nums ${on ? '' : MUTED}`}>{count}</span>}
    </button>
  );
}
