import type { MouseEvent } from 'react';

/**
 * 跳到同一頁的某個錨點。不讓瀏覽器自己處理 #：那筆歷史紀錄 Next 不認得，之後打開別頁再按上一頁，
 * 網址會回來、畫面卻停在那一頁。改用 replaceState，網址一樣複製得出去
 */
export function jumpTo(event: MouseEvent<HTMLAnchorElement>, id: string) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  window.history.replaceState(null, '', `#${id}`);
  target.scrollIntoView({ block: 'start' });
  // 鍵盤操作時，下一次 Tab 要從這裡開始
  target.focus({ preventScroll: true });
}
