'use client';

import { extractYouTubeId, parseDate, weekdayOf } from '@/lib/format';
import { MUTED, TILE } from './PageParts';

/** YouTube 找不到影片時不是壞圖，而是回一張 120 寬的灰底圖，所以要看實際寬度 */
export const MISSING_THUMB_WIDTH = 120;

interface ThumbSource {
  date: string;
  youtubeUrl?: string;
  thumbFile?: string;
}

function thumbUrl({ thumbFile, youtubeUrl }: ThumbSource, large: boolean) {
  if (thumbFile) return `${process.env.NEXT_PUBLIC_BASE_PATH}/episode-thumbs/${thumbFile}`;
  const videoId = extractYouTubeId(youtubeUrl);
  // 不用 srcSet：瀏覽器會依倍率換算 naturalWidth，就分不出那張灰底圖
  return videoId && `https://i.ytimg.com/vi_webp/${videoId}/${large ? 'sddefault' : 'mqdefault'}.webp`;
}

/** 一集的畫面。日期底圖一直墊在下面，圖確定拿到了才蓋上去；影片下架、抓不到圖，就維持日期 */
export default function EpisodeThumb({ episode, large = false, eager = false, shown, onShown, className }: { episode: ThumbSource; large?: boolean; eager?: boolean; shown: boolean; onShown: (shown: boolean) => void; className: string }) {
  const { month, day } = parseDate(episode.date);
  const src = thumbUrl(episode, large);
  const check = (image: HTMLImageElement) => onShown(image.naturalWidth > MISSING_THUMB_WIDTH);
  return (
    <div className={`date-tile relative overflow-hidden ${TILE} ${className}`}>
      <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center">
        <b className="font-mono tabular-nums">
          {String(month).padStart(2, '0')}/{String(day).padStart(2, '0')}
        </b>
        <span className={MUTED}>週{weekdayOf(episode.date)}</span>
      </div>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element -- 靜態匯出沒有圖片最佳化伺服器
        <img
          // 圖可能在 React 接手之前就載完了，那時 onLoad 不會再觸發
          ref={(image) => {
            if (image?.complete && image.naturalWidth) check(image);
          }}
          src={src}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={(event) => check(event.currentTarget)}
          onError={() => onShown(false)}
          className={`absolute inset-0 h-full w-full object-cover ${shown ? '' : 'opacity-0'}`}
        />
      )}
    </div>
  );
}
