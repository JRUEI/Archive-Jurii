import type { Metadata } from 'next';
import { getPortraits, getSongs } from '@/lib/songs';
import MediaPage from '@/components/MediaPage';
import SongsIndex from '@/components/SongsIndex';

export const metadata: Metadata = {
  title: '歌曲・影片 — 逢田珠里依｜SHOWROOM',
  description: '≒JOY 的單曲、專輯、配信與演唱會 DVD／BD：發行日、center、各 Type 特典、品番與 MV。',
};

export default function SongsPage() {
  return (
    <MediaPage>
      <SongsIndex {...getSongs()} portraits={getPortraits()} />
    </MediaPage>
  );
}
