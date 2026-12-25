import type { Metadata } from 'next';
import { getHistory } from '@/lib/song-pages';
import CenterBoard from '@/components/CenterBoard';
import MediaPage from '@/components/MediaPage';
import SongHistory from '@/components/SongHistory';

export const metadata: Metadata = {
  title: '歷程 — 逢田珠里依｜SHOWROOM',
  description: '≒JOY 從團名公布到現在：每首歌的 center 是誰、珠里依什麼時候第一次站上去，中間經過哪些舞台。',
};

export default function HistoryPage() {
  const { items, ...centers } = getHistory();
  return (
    <MediaPage>
      <CenterBoard {...centers} />
      <SongHistory items={items} />
    </MediaPage>
  );
}
