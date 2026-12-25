'use client';

import { useState } from 'react';

/** YouTube 沒有這個尺寸時不是壞圖，而是回一張 120 寬的灰底圖 */
const MISSING_WIDTH = 120;

const SIZES = {
  /** 手機半欄、桌機三分之一欄 */
  card: '(min-width: 1024px) 360px, 50vw',
  /** 桌機 62px、手機約 60px 的方格 */
  tiny: undefined,
  big: undefined,
};

/** 一首歌的影片畫面，鋪滿外層（外層要有 relative 和 overflow-hidden）。捲到附近才載入 */
export default function SongPicture({ id, size, frame, eager }: { id: string; size: keyof typeof SIZES; frame?: 1 | 2; eager?: boolean }) {
  const [noLarge, setNoLarge] = useState(false);
  const base = `https://i.ytimg.com/vi_webp/${id}`;
  const small = `${base}/${frame ? `mq${frame}` : 'mqdefault'}.webp`;
  const medium = `${base}/${frame ? `sd${frame}` : 'sddefault'}.webp`;
  const large = size === 'big' && !noLarge;
  const check = (image: HTMLImageElement) => {
    if (large && image.naturalWidth <= MISSING_WIDTH) setNoLarge(true);
  };
  return (
    // eslint-disable-next-line @next/next/no-img-element -- 靜態匯出沒有圖片最佳化伺服器
    <img
      // 圖可能在 React 接手之前就載完了，那時 onLoad 不會再觸發
      ref={(image) => {
        if (image?.complete && image.naturalWidth) check(image);
      }}
      src={large ? `${base}/${frame ? `maxres${frame}` : 'hq720'}.webp` : size === 'tiny' ? small : medium}
      srcSet={size === 'card' ? `${small} 320w, ${medium} 640w` : undefined}
      sizes={SIZES[size]}
      alt=""
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : undefined}
      decoding="async"
      onLoad={(event) => check(event.currentTarget)}
      onError={() => setNoLarge(true)}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}
