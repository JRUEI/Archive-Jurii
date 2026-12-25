'use client';

import { Suspense, useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { notifyQueryChange, restoreStashedQuery } from '@/lib/use-query';
import { BrowsePage, chipClass, MUTED } from './PageParts';

const TABS = [
  { href: '/songs', label: '歌曲' },
  { href: '/songs/videos', label: '影片' },
  { href: '/songs/shorts', label: 'Shorts' },
];

/** 站內連結只換 ? 後面時不會重新掛載頁面，靠這裡通知 */
function QuerySync() {
  const params = useSearchParams();
  useEffect(restoreStashedQuery, []);
  useEffect(notifyQueryChange, [params]);
  return null;
}

/** 歌曲、影片、Shorts 三頁共用的外框：頁標題＋分頁列 */
export default function MediaPage({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <BrowsePage>
      <Suspense>
        <QuerySync />
      </Suspense>
      <h1 className="text-title">歌曲・影片</h1>
      {/* 底線跟文字同寬、左緣對齊標題；點擊範圍由 before 往左右各多 8px */}
      <nav aria-label="歌曲・影片的分頁" className="mt-2 flex gap-6 border-b border-zinc-200 dark:border-zinc-800">
        {TABS.map(({ href, label }) => {
          const current = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={current ? 'page' : undefined}
              className={`relative -mb-px inline-flex min-h-12 items-center border-b-2 text-body whitespace-nowrap transition-colors before:absolute before:-inset-x-2 before:inset-y-0 ${
                current ? 'border-brand-yellow font-bold text-foreground' : `border-transparent font-medium hover:text-foreground ${MUTED}`
              }`}
            >
              {label}
            </Link>
          );
        })}
      </nav>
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
      className="flex gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] max-md:-mx-4 max-md:pr-10 max-md:pl-4 max-md:[mask-image:linear-gradient(to_left,transparent,black_2.5rem)] max-md:sm:-mx-6 max-md:sm:pl-6 md:flex-wrap"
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
