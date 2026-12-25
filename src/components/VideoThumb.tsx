import { formatSeconds } from '@/lib/songs-types';

const SHAPE = {
  /** 每張發行的主圖 */
  lead: { sizes: '(min-width: 1152px) 720px, (min-width: 768px) 62vw, 100vw', large: true },
  /** 卡片：手機一欄或半欄，桌機三欄以上 */
  card: { sizes: '(min-width: 768px) 360px, 152px', large: false },
  /** 跳到發行視窗裡的小圖 */
  mini: { sizes: '(min-width: 768px) 170px, 112px', large: false },
  portrait: { sizes: '', large: false },
};

/** YouTube 縮圖。直接用官方網址，新增影片不必另外存圖；捲到附近才載入 */
export default function VideoThumb({ id, sec, shape = 'card', eager }: { id: string; sec?: number; shape?: keyof typeof SHAPE; eager?: boolean }) {
  const base = `https://i.ytimg.com/vi_webp/${id}`;
  const { sizes, large } = SHAPE[shape];
  const portrait = shape === 'portrait';
  return (
    <span className={`relative block overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-800 ${portrait ? 'aspect-9/16' : 'aspect-video'}`}>
      {/* 直式影片的 sddefault 是 4:3、左右補邊，裁成 9:16 剛好是完整畫面 */}
      {/* eslint-disable-next-line @next/next/no-img-element -- 靜態匯出沒有圖片最佳化伺服器 */}
      <img
        src={`${base}/sddefault.webp`}
        srcSet={portrait ? undefined : `${base}/mqdefault.webp 320w, ${base}/sddefault.webp 640w${large ? `, ${base}/hq720.webp 1280w` : ''}`}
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
