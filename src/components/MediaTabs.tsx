'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { TAB_ROW, tabClass } from './PageParts';

/** 歌曲・影片底下的分頁。要多一頁就在這裡加一行 */
const TABS = [
  { href: '/songs', label: '歌曲' },
  { href: '/songs/videos', label: '影片' },
  { href: '/songs/shorts', label: 'Shorts' },
  { href: '/songs/history', label: '歷程' },
];

export default function MediaTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="歌曲・影片的分頁" className={`mt-2 ${TAB_ROW}`}>
      {TABS.map(({ href, label }) => {
        const current = pathname === href;
        return (
          <Link key={href} href={href} aria-current={current ? 'page' : undefined} className={tabClass(current)}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
