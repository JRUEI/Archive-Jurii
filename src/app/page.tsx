import { getAllEpisodeListItems } from '@/lib/markdown';
import HomeEpisodeList from '@/components/HomeEpisodeList';

export default function Home() {
  const episodes = getAllEpisodeListItems();

  return (
    <div className="max-w-6xl mx-auto px-(--space-200) sm:px-(--space-300) py-(--space-300) sm:py-(--space-400)">
      <HomeEpisodeList episodes={episodes} />
    </div>
  );
}
