'use client';

import { useEffect, useRef } from 'react';
import { jumpTo } from '@/lib/jump';
import { useCurrentSection } from '@/lib/use-current-section';
import { chipClass } from './PageParts';

/** 跳到月份或年份：捲動時固定在上緣，標出目前看到哪裡。手機蓋過站頂那一列，不多佔一截高度 */
export default function JumpNav({ label, items, className }: { label: string; items: { id: string; label: string }[]; className: string }) {
  const navRef = useRef<HTMLElement>(null);
  const current = useCurrentSection(items.map(({ id }) => id), 240);

  // 多到要橫向滑時，把目前的那顆帶到中間
  useEffect(() => {
    const nav = navRef.current;
    const chip = nav?.children[current] as HTMLElement | undefined;
    if (nav && chip) nav.scrollLeft = chip.offsetLeft - (nav.clientWidth - chip.clientWidth) / 2;
  }, [current]);

  return (
    <nav
      ref={navRef}
      aria-label={label}
      className={`sticky top-0 z-[calc(var(--z-sticky)+1)] flex gap-1 overflow-x-auto bg-background py-1 [scrollbar-width:none] md:top-(--header-h) md:z-10 md:-ml-3.5 md:py-2 ${className}`}
    >
      {items.map((item, index) => (
        <a
          key={item.id}
          href={`#${item.id}`}
          onClick={(event) => jumpTo(event, item.id)}
          aria-current={index === current ? 'true' : undefined}
          className={chipClass(index === current)}
        >
          {item.label}
        </a>
      ))}
    </nav>
  );
}
