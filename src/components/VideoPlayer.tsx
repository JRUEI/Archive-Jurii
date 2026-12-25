'use client';

import { type MouseEvent, type ReactNode } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { queryHref, setQuery } from '@/lib/use-query';
import Modal from './Modal';
import { MUTED, TEXT_BUTTON } from './PageParts';

export interface PlayingVideo {
  id: string;
  title: string;
  meta: string;
  portrait?: boolean;
}

/** 點縮圖或「播放」都走這裡：在站內開播放視窗，網址多一個 v。按住 Ctrl／⌘ 點則照瀏覽器慣例開新分頁 */
export function PlayLink({ id, params, label, className, children }: { id: string; params: URLSearchParams; label?: string; className?: string; children: ReactNode }) {
  const open = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    // Safari 點連結不會給焦點，先給它，播放視窗關掉時才回得來
    event.currentTarget.focus({ preventScroll: true });
    setQuery({ v: id }, 'push', { player: true });
  };
  return (
    <a href={queryHref(params, { v: id })} onClick={open} aria-haspopup="dialog" aria-label={label} className={className}>
      {children}
    </a>
  );
}

let goingBack = false;

function closePlayer() {
  // 退回上一步要一點時間，這段期間連點「關閉」不能退兩步
  if (goingBack) return;
  // 從這一頁點開的，關掉就是退回上一步；直接用網址開進來的，只把 v 拿掉
  if (window.history.state?.player) {
    goingBack = true;
    window.addEventListener('popstate', () => { goingBack = false; }, { once: true });
    window.history.back();
  } else setQuery({ v: undefined }, 'replace');
}

/** 播放視窗。播放器只在點了之後才載入，一次一個，關掉就移除 */
export default function VideoPlayer({ video }: { video: PlayingVideo | undefined }) {
  if (!video) return null;
  const watchUrl = video.portrait ? `https://www.youtube.com/shorts/${video.id}` : `https://www.youtube.com/watch?v=${video.id}`;
  return (
    <Modal
      key={video.id}
      label={`播放：${video.title}`}
      onClose={closePlayer}
      className={`m-auto max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-2xl bg-white p-3 dark:bg-zinc-900 ${
        // 寬度同時受高度限制，橫拿手機時影片和按鈕才都看得到；直式影片在橫拿時改成左右排
        video.portrait
          ? 'w-[min(calc(100vw-1rem),max(17rem,calc((100dvh-8.5rem)*9/16)))] [@media(max-height:31rem)]:flex [@media(max-height:31rem)]:w-[32rem] [@media(max-height:31rem)]:gap-3'
          : 'w-[min(calc(100vw-1rem),64rem,max(20rem,calc((100dvh-8.5rem)*16/9)))]'
      }`}
    >
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&playsinline=1&rel=0`}
        title={video.title}
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen
        className={`block w-full rounded-lg bg-black ${video.portrait ? 'aspect-9/16 [@media(max-height:31rem)]:h-[calc(100dvh-2.5rem)] [@media(max-height:31rem)]:w-auto' : 'aspect-video'}`}
      />
      <div className="mt-2 flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4">
        <div className="min-w-0 flex-1 basis-48 px-1">
          <p className="line-clamp-2 text-body font-bold">{video.title}</p>
          <p className={`text-meta ${MUTED}`}>{video.meta}</p>
        </div>
        <div className="ml-auto flex">
          <a href={watchUrl} target="_blank" rel="noopener noreferrer" className={TEXT_BUTTON}>
            YouTube
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
          <button type="button" onClick={closePlayer} className={TEXT_BUTTON}>
            <X size={16} aria-hidden="true" />
            關閉
          </button>
        </div>
      </div>
    </Modal>
  );
}
