import type { Metadata } from 'next';
import { getVideos } from '@/lib/songs';
import MediaPage from '@/components/MediaPage';
import VideosIndex from '@/components/VideosIndex';

export const metadata: Metadata = {
  title: '影片 — 逢田珠里依｜SHOWROOM',
  description: '≒JOY 官方頻道的 MV、舞蹈版、現場演出、紀錄片、綜藝企劃與幕後花絮，依種類整理。',
};

export default function VideosPage() {
  return (
    <MediaPage>
      <VideosIndex kind="long" {...getVideos('long')} />
    </MediaPage>
  );
}
