'use client';

import { useEffect, useState } from 'react';

/** 捲到第幾段了：頂端越過 line（離視窗上緣幾 px）的最後一段。給目錄標示目前位置用 */
export function useCurrentSection(ids: string[], line = 160): number {
  const [current, setCurrent] = useState(0);
  const key = ids.join('|');

  useEffect(() => {
    const elements = key.split('|').map((id) => document.getElementById(id));
    let frame = 0;
    const read = () => {
      frame = 0;
      let index = 0;
      elements.forEach((element, n) => {
        if (element && element.getBoundingClientRect().top <= line) index = n;
      });
      // 最後一段太短時，捲到底也碰不到判定線
      const { scrollHeight } = document.documentElement;
      if (window.scrollY > 0 && window.scrollY + window.innerHeight >= scrollHeight - 2) index = elements.length - 1;
      setCurrent(index);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [key, line]);

  return current;
}
