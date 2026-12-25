'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { jumpTo } from '@/lib/jump';
import { useCurrentSection } from '@/lib/use-current-section';
import { ROW_LINK, RULE, SideHeading } from './PageParts';

/** 錨點落下的位置：站頂之外，手機還要讓開黏在站頂底下的那一列（52px） */
export const TOC_TARGET = 'scroll-mt-[calc(var(--header-h)+4.25rem)] outline-none md:scroll-mt-[calc(var(--header-h)+var(--space-300))]';

/** 左邊目錄、右邊內容的外框 */
export const TOC_LAYOUT = 'mt-4 md:mt-8 md:grid md:grid-cols-[220px_minmax(0,1fr)] md:items-start md:gap-x-6 min-[68.75rem]:grid-cols-[272px_minmax(0,1fr)] min-[68.75rem]:gap-x-8';

/** 一頁的目錄：桌機是左欄，跟著停住；手機是站頂底下可以橫滑的一列。children 只在左欄出現 */
export default function PageToc({ items, label, children }: { items: { id: string; label: string }[]; label: string; children?: ReactNode }) {
  const current = useCurrentSection(items.map(({ id }) => id));
  const listRef = useRef<HTMLUListElement>(null);

  // 讀到哪一段，就把那一顆帶進視線。只動這一列自己的捲軸
  useEffect(() => {
    const list = listRef.current;
    const link = list?.children[current] as HTMLElement | undefined;
    if (list && link) list.scrollLeft = link.offsetLeft - (list.clientWidth - link.offsetWidth) / 2;
  }, [current]);

  return (
    <nav
      aria-label={label}
      className={`sticky top-(--header-h) z-20 max-md:-mx-4 max-md:mb-3 max-md:border-b max-md:bg-background max-md:sm:-mx-6 md:top-[calc(var(--header-h)+var(--space-200))] md:-ml-1.5 md:max-h-[calc(100svh-var(--header-h)-var(--space-500))] md:overflow-y-auto md:px-1.5 md:[scrollbar-width:thin] ${RULE}`}
    >
      <SideHeading className="max-md:hidden">內容</SideHeading>
      <ul ref={listRef} className="relative max-md:flex max-md:gap-1 max-md:overflow-x-auto max-md:px-1 max-md:py-1 max-md:[scrollbar-width:none]">
        {items.map(({ id, label }, index) => (
          <li key={id} className="shrink-0">
            <a
              href={`#${id}`}
              onClick={(event) => jumpTo(event, id)}
              aria-current={index === current ? 'true' : undefined}
              className={`${ROW_LINK} max-md:min-h-11 max-md:items-center max-md:rounded-full max-md:px-3 max-md:py-0 max-md:whitespace-nowrap`}
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
      {children && <div className="max-md:hidden">{children}</div>}
    </nav>
  );
}
