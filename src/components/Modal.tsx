'use client';

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';

/** 對話框外殼。用瀏覽器內建的 dialog：焦點不會跑到後面的頁面，Esc 可關，關掉後焦點回到原本的按鈕 */
export default function Modal({ label, onClose, className, style, children }: { label: string; onClose: () => void; className: string; style?: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const unmounting = useRef(false);

  // 用 layout effect：收尾要在元素移除之前跑，瀏覽器才會把焦點還給原本的按鈕
  useLayoutEffect(() => {
    const dialog = ref.current!;
    unmounting.current = false;
    const root = document.documentElement;
    // 後面的頁面不跟著捲；桌機的捲軸消失時補回同樣寬度，版面才不會跳
    const gap = window.innerWidth - root.clientWidth;
    const before = { overflow: root.style.overflow, padding: root.style.paddingRight };
    dialog.showModal();
    // 預設焦點會落在第一個可操作的東西，播放視窗就會掉進 YouTube 裡，Esc 傳不出來
    dialog.focus();
    root.style.overflow = 'hidden';
    if (gap) root.style.paddingRight = `${gap}px`;
    return () => {
      unmounting.current = true;
      root.style.overflow = before.overflow;
      root.style.paddingRight = before.padding;
      dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // 連按 Esc 時瀏覽器會跳過 cancel 直接關；我們自己收掉的不算
      onClose={() => {
        if (!unmounting.current) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      style={style}
      className={`text-foreground outline-none overscroll-contain backdrop:bg-black/70 ${className}`}
    >
      {children}
    </dialog>
  );
}
