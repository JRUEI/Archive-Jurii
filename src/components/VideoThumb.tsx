'use client';

import { formatSeconds } from '@/lib/songs-types';
import { MISSING_THUMB_WIDTH } from './EpisodeThumb';
import { TILE } from './PageParts';

const SHAPE = {
  /** 每張發行的主圖 */
  lead: { sizes: '(min-width: 1152px) 720px, (min-width: 768px) 62vw, 100vw', large: true },
  /** 卡片：手機一欄或半欄，桌機三欄以上 */
  card: { sizes: '(min-width: 768px) 360px, 152px', large: false },
  /** 跳到發行視窗裡的小圖 */
  mini: { sizes: '(min-width: 768px) 170px, 112px', large: false },
  /** 直式短片：桌機一列六支，手機一列三支 */
  portrait: { sizes: '', large: false },
  /** 一組短片裡放大的第一支 */
  portraitLead: { sizes: '(min-width: 768px) 360px, 66vw', large: true },
};

/** 直式影片的縮圖是 4:3 或 16:9、左右補邊，裁成 9:16 剛好是完整畫面。寬度寫裁切後的 */
const portraitSources = (id: string) => `https://i.ytimg.com/vi_webp/${id}/sddefault.webp 270w, https://i.ytimg.com/vi_webp/${id}/hq720.webp 405w`;

/** 少數舊影片沒有大圖，YouTube 會回一張 120 寬的灰底圖，這時退回一定有的小圖 */
function dropMissing(image: HTMLImageElement | null) {
  if (image?.complete && image.naturalWidth && image.naturalWidth <= MISSING_THUMB_WIDTH && image.srcset) image.srcset = '';
}

/** YouTube 縮圖。直接用官方網址，新增影片不必另外存圖；捲到附近才載入 */
export default function VideoThumb({ id, sec, shape = 'card', eager, frame }: { id: string; sec?: number; shape?: keyof typeof SHAPE; eager?: boolean; /** 換掉預設的圓角和比例 */ frame?: string }) {
  const base = `https://i.ytimg.com/vi_webp/${id}`;
  const { sizes, large } = SHAPE[shape];
  const portrait = shape === 'portrait' || shape === 'portraitLead';
  return (
    <span className={`relative block overflow-hidden ${TILE} ${frame ?? `rounded-[10px] ${portrait ? 'aspect-9/16' : 'aspect-video'}`}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 靜態匯出沒有圖片最佳化伺服器 */}
      <img
        ref={dropMissing}
        onLoad={(event) => dropMissing(event.currentTarget)}
        src={`${base}/sddefault.webp`}
        srcSet={portrait ? (large ? portraitSources(id) : undefined) : `${base}/mqdefault.webp 320w, ${base}/sddefault.webp 640w${large ? `, ${base}/hq720.webp 1280w` : ''}`}
        sizes={sizes || undefined}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : undefined}
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover"
      />
      {!!sec && <span className="absolute right-1.5 bottom-1.5 rounded bg-black/80 px-1.5 text-note leading-5 tabular-nums text-white">{formatSeconds(sec)}</span>}
    </span>
  );
}

/** 成員照片：直式短片縮圖的中段就是全身照，圓框和方框都從頭頂開始取。沒有照片就寫名字的第一個字 */
export function Portrait({ id, name, className, sizes }: { id?: string; name: string; className: string; /** 放大用的時候才給，會多拿一張大圖 */ sizes?: string }) {
  return (
    <span className={`relative block shrink-0 overflow-hidden ${TILE} ${className}`}>
      {id ? (
        // eslint-disable-next-line @next/next/no-img-element -- 靜態匯出沒有圖片最佳化伺服器
        <img src={`https://i.ytimg.com/vi_webp/${id}/sddefault.webp`} srcSet={sizes && portraitSources(id)} sizes={sizes} alt="" loading="lazy" decoding="async" className="absolute inset-x-0 top-0 aspect-9/16 w-full object-cover" />
      ) : (
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-item">
          {name[0]}
        </span>
      )}
    </span>
  );
}
