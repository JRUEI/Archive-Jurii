'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

const DESKTOP_MEDIA = '(min-width: 64rem)';
const HIDE_THRESHOLD = 14;
const SHOW_THRESHOLD = 12;
const BOTTOM_GUARD = 8;
/** 程式主動捲動（跳時間碼、跳段落、畫面定位）後短時間內忽略上滑浮現，避免誤判為使用者手勢 */
const PROGRAMMATIC_SUPPRESS_MS = 800;

function readHeaderHeight(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--header-h');
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 53;
}

/**
 * 單集頁分頁列凍結狀態：
 * - 桌機（>= 1024px）：捲過分頁列後固定貼齊站頂 Header 下方。
 * - 手機（< 1024px）：捲過分頁列後往下滑收起、往上滑浮現，並處理 iOS 頂部負值與底部回彈防抖動。
 */
export function useStickyTabs(sentinelRef: RefObject<HTMLDivElement | null>) {
  const [stuck, setStuck] = useState(false);
  const [mobileHidden, setMobileHidden] = useState(false);

  const stuckRef = useRef(false);
  const lastYRef = useRef(0);
  const anchorYRef = useRef(0);
  const dirRef = useRef<'down' | 'up' | null>(null);
  const suppressUntilRef = useRef(0);

  const isScrolledPastTabs = useCallback(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return stuckRef.current;
    return sentinel.getBoundingClientRect().top <= readHeaderHeight() + 0.5;
  }, [sentinelRef]);

  const scrollToTabsTop = useCallback(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const headerH = readHeaderHeight();
    const targetTop = Math.max(0, Math.floor(window.scrollY + sentinel.getBoundingClientRect().top - headerH));
    suppressUntilRef.current = 0;
    window.scrollTo({ top: targetTop, behavior: 'auto' });
    const nowY = window.scrollY;
    const nowStuck = sentinel.getBoundingClientRect().top <= headerH + 0.5;
    stuckRef.current = nowStuck;
    setStuck(nowStuck);
    setMobileHidden(false);
    lastYRef.current = Math.max(0, nowY);
    anchorYRef.current = Math.max(0, nowY);
    dirRef.current = null;
  }, [sentinelRef]);

  const suppressAndHideMobile = useCallback(() => {
    suppressUntilRef.current = performance.now() + PROGRAMMATIC_SUPPRESS_MS;
    if (!window.matchMedia(DESKTOP_MEDIA).matches) {
      setMobileHidden(true);
    }
  }, []);

  const revealMobile = useCallback(() => {
    setMobileHidden(false);
  }, []);

  useEffect(() => {
    let frame = 0;

    const update = (initial = false) => {
      frame = 0;
      const sentinel = sentinelRef.current;
      if (!sentinel) return;

      const y = window.scrollY;
      const headerH = readHeaderHeight();
      const isDesktop = window.matchMedia(DESKTOP_MEDIA).matches;

      // iOS 頂部負值 overscroll 或回到頁面最頂端：視為在自然位置顯示
      if (y <= 0) {
        stuckRef.current = false;
        setStuck(false);
        setMobileHidden(false);
        lastYRef.current = 0;
        anchorYRef.current = 0;
        dirRef.current = null;
        return;
      }

      const isStuck = sentinel.getBoundingClientRect().top <= headerH + 0.5;
      stuckRef.current = isStuck;
      setStuck(isStuck);

      // 還沒捲過分頁列自然位置：原位顯示
      if (!isStuck) {
        setMobileHidden(false);
        lastYRef.current = y;
        anchorYRef.current = y;
        dirRef.current = null;
        return;
      }

      // 桌機（>= 1024px）：一律固定顯示
      if (isDesktop) {
        setMobileHidden(false);
        lastYRef.current = y;
        anchorYRef.current = y;
        dirRef.current = null;
        return;
      }

      // 初始掛載已落在分頁列下方（例如外部帶 #section-N 跳入）：先收起避免遮擋目標段落，上滑即浮現
      if (initial) {
        setMobileHidden(true);
        lastYRef.current = y;
        anchorYRef.current = y;
        dirRef.current = 'down';
        return;
      }

      // 程式主動捲動期間不觸發上滑浮現
      if (performance.now() < suppressUntilRef.current) {
        setMobileHidden(true);
        lastYRef.current = y;
        anchorYRef.current = y;
        dirRef.current = 'down';
        return;
      }

      // iOS 底部橡皮筋回彈保護：靠近頁面底部時不因回彈突然彈出分頁列
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (y >= maxScroll - BOTTOM_GUARD) {
        const delta = y - lastYRef.current;
        if (delta > 0) {
          if (dirRef.current !== 'down') {
            dirRef.current = 'down';
            anchorYRef.current = lastYRef.current;
          }
          if (y - anchorYRef.current >= HIDE_THRESHOLD) {
            setMobileHidden(true);
          }
        }
        anchorYRef.current = Math.min(anchorYRef.current, maxScroll);
        lastYRef.current = Math.min(y, maxScroll);
        return;
      }

      // 手機中段捲動：依方向累計超過門檻才切換收起／浮現
      const delta = y - lastYRef.current;
      if (delta > 0) {
        if (dirRef.current !== 'down') {
          dirRef.current = 'down';
          anchorYRef.current = lastYRef.current;
        }
        if (y - anchorYRef.current >= HIDE_THRESHOLD) {
          setMobileHidden(true);
        }
      } else if (delta < 0) {
        if (dirRef.current !== 'up') {
          dirRef.current = 'up';
          anchorYRef.current = lastYRef.current;
        }
        if (anchorYRef.current - y >= SHOW_THRESHOLD) {
          setMobileHidden(false);
        }
      }
      lastYRef.current = y;
    };

    const schedule = () => {
      frame ||= requestAnimationFrame(() => update(false));
    };

    // 使用者主動碰觸或滾輪時立刻結束程式捲動抑制，上滑手勢不必等待
    const onUserGesture = () => {
      if (suppressUntilRef.current > 0) {
        suppressUntilRef.current = 0;
        const y = Math.max(0, window.scrollY);
        lastYRef.current = y;
        anchorYRef.current = y;
        dirRef.current = null;
      }
    };

    update(true);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('touchstart', onUserGesture, { passive: true });
    window.addEventListener('wheel', onUserGesture, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('touchstart', onUserGesture);
      window.removeEventListener('wheel', onUserGesture);
    };
  }, [sentinelRef]);

  return {
    stuck,
    mobileHidden,
    isScrolledPastTabs,
    scrollToTabsTop,
    suppressAndHideMobile,
    revealMobile,
  };
}
