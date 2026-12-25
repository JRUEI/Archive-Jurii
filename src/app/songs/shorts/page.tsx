import type { Metadata } from 'next';
import { getVideos } from '@/lib/songs';
import MediaPage from '@/components/MediaPage';
import VideosIndex from '@/components/VideosIndex';

export const metadata: Metadata = {
  title: 'Shorts — 逢田珠里依｜SHOWROOM',
  description: '≒JOY 官方頻道的 Shorts，預設列出逢田珠里依的短片，可切換其他成員。',
};

export default function ShortsPage() {
  return (
    <MediaPage>
      <VideosIndex kind="short" {...getVideos('short')} />
    </MediaPage>
  );
}
