'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { EpisodeData } from '@/lib/markdown';
import { formatDuration } from '@/lib/format';
import dynamic from 'next/dynamic';
import TextMode from './TextMode';

const CardMode = dynamic(() => import('./CardMode'), { 
  ssr: false, 
  loading: () => <div className="w-full h-[500px] flex items-center justify-center text-zinc-500">載入中...</div> 
});
import { LayoutGrid, AlignLeft } from 'lucide-react';

import TranscriptMode from './TranscriptMode';

/** 網址列的 #：伺服器端當作空字串，這樣不會跟 hydration 打架 */
function subscribeToHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export default function EpisodeViewer({ episode }: { episode: EpisodeData }) {
  const hash = useSyncExternalStore(
    subscribeToHash,
    () => window.location.hash,
    () => '',
  );
  // 從首頁卡片的簡述點進來時網址會帶 #section-N：預設就開在段落紀錄，捲到那一段。
  // 不能用 ^ 錨定開頭：Next 16 的路由快取會記住第一次進這集時的 #hash，之後再點會接成
  // `#section-5#section-3`，所以只認結尾那一個
  const anchoredSection = /#section-(\d+)$/.exec(hash)?.[1] ?? null;

  // 使用者自己按過分頁就以他按的為準，沒按過才看網址
  const [pickedView, setPickedView] = useState<'summary' | 'lossless' | 'transcript' | null>(null);
  const viewType = pickedView ?? (anchoredSection ? 'lossless' : 'summary');
  // 逐字稿看過一次就不卸載，切去別的分頁只是藏起來：卸載會連 YouTube 播放器一起銷毀，播到一半的聲音就斷了
  const [transcriptVisited, setTranscriptVisited] = useState(false);
  const setViewType = (view: 'summary' | 'lossless' | 'transcript') => {
    if (view === 'transcript') setTranscriptVisited(true);
    setPickedView(view);
  };
  const [isCardMode, setIsCardMode] = useState(false);

  // 段落紀錄點時間碼 → 切到逐字稿、跳到那一秒開播。n 遞增，同一段連點也會再跳一次
  const [seekRequest, setSeekRequest] = useState<{ sec: number; n: number } | null>(null);
  const canJumpToTranscript = !!episode.youtubeUrl && (episode.transcript?.length ?? 0) > 0;
  const jumpToTranscript = canJumpToTranscript
    ? (sec: number) => {
        setViewType('transcript');
        setSeekRequest(prev => ({ sec, n: (prev?.n ?? 0) + 1 }));
      }
    : undefined;

  useEffect(() => {
    if (!anchoredSection) return;
    // 直接落點，不用滑的：從首頁點進來本來就等同開新頁，捲個五千像素只是拖時間
    document.getElementById(`section-${anchoredSection}`)?.scrollIntoView({ block: 'start' });
  }, [anchoredSection]);

  return (
    <div className="max-w-4xl mx-auto py-10 lg:pt-(--space-600) px-4">
      {/* Header：lg 以下置中；lg 以上回次、標題、日期靠同一條左緣，原片連結放右側 */}
      <header className="mb-6 flex flex-col items-center w-full lg:mb-(--space-400) lg:flex-row lg:items-end lg:justify-between lg:gap-(--space-300)">
        <div className="contents lg:block lg:min-w-0 lg:flex-1">
        <div className="flex flex-wrap justify-center gap-3 mb-5 lg:justify-start lg:gap-(--space-100) lg:mb-(--space-150)">
          <span className="px-6 py-2 lg:px-3 lg:py-1 bg-brand-yellow/10 dark:bg-zinc-800 text-brand-brown dark:text-brand-yellow rounded-full text-lg lg:text-sm font-bold tracking-wider">
            {episode.episodeLabel || `第 ${episode.episodeNumber} 回`}
          </span>
          {episode.guest && (
            <span className="px-6 py-2 lg:px-3 lg:py-1 rounded-full text-lg lg:text-sm font-bold tracking-wider shadow-sm lg:shadow-none bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
              來賓：{episode.guest}
            </span>
          )}
        </div>
        <h1 className="text-3xl md:text-4xl font-bold mb-6 lg:mb-(--space-100) text-center lg:text-left leading-tight">{episode.title}</h1>
        
        <div className="w-full max-w-2xl lg:max-w-none flex items-center justify-center lg:justify-start gap-4">
          {/* 左側漸層線條 */}
          <div className="lg:hidden h-[1px] flex-1 bg-gradient-to-r from-transparent to-brand-yellow/50"></div>
          {/* 日期 (置中) */}
          <p className="text-zinc-500 dark:text-zinc-400 text-sm font-medium whitespace-nowrap tracking-wider">
            {episode.date} 配信
            {episode.durationMinutes ? `・${formatDuration(episode.durationMinutes)}` : ''}
          </p>
          {/* 右側漸層線條 */}
          <div className="h-[1px] flex-1 lg:max-w-40 bg-gradient-to-l from-transparent to-brand-yellow/50"></div>
        </div>
        </div>

        {/* YouTube Link（lg 以上；窄螢幕用下面工具列那一塊） */}
        {episode.youtubeUrl && (
          <a
            href={episode.youtubeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden lg:flex shrink-0 min-h-12 items-center gap-(--space-100) pl-4 pr-1.5 rounded-xl bg-red-100 dark:bg-red-500/20 hover:bg-red-200 dark:hover:bg-red-500/30 border border-red-200 dark:border-red-500/30 transition-colors"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="w-5 h-5 shrink-0 text-red-500">
              <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
            </svg>
            <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100 whitespace-nowrap">YouTube 收聽</span>
            <span className="ml-auto px-3 text-sm font-bold text-red-700 dark:text-red-300 whitespace-nowrap">前往</span>
          </a>
        )}
      </header>

      {/* Toolbar Area */}
      <div className="w-full flex flex-col lg:flex-row gap-4 mb-6">
        {/* YouTube Link */}
        {episode.youtubeUrl && (
          <div className="lg:hidden flex-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:px-5 flex items-center justify-between shadow-sm transition-colors">
            <div className="flex items-center gap-3">
              <div className="bg-red-500/10 text-red-500 p-2.5 rounded-full flex-shrink-0">
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                </svg>
              </div>
              <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-100 whitespace-nowrap">YouTube 收聽</h3>
            </div>
            <a 
              href={episode.youtubeUrl} 
              target="_blank" 
              rel="noopener noreferrer"
              className="px-4 py-2 bg-red-100 dark:bg-red-500/20 hover:bg-red-200 dark:hover:bg-red-500/30 text-red-700 dark:text-red-400 font-bold rounded-xl transition-colors text-sm whitespace-nowrap ml-2 flex-shrink-0 shadow-sm border border-red-200 dark:border-red-500/30"
            >
              前往
            </a>
          </div>
        )}

        {/* Control Panel：lg 以上分頁自己就有底色，外面不再包一層框 */}
        <div className="flex-[1.7] relative z-10 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:px-5 flex flex-col sm:flex-row justify-between items-center gap-2 shadow-sm overflow-x-auto lg:p-0 lg:border-0 lg:rounded-none lg:bg-transparent dark:lg:bg-transparent lg:shadow-none lg:overflow-visible">
          
          {/* Content Toggle */}
          <div className="flex w-full sm:w-auto bg-zinc-100 dark:bg-zinc-950 dark:lg:bg-zinc-900 p-1.5 lg:p-1 rounded-xl shrink-0 min-w-min">
            <button
              onClick={() => setViewType('summary')}
              aria-pressed={viewType === 'summary'}
              className={`flex-1 sm:flex-none px-3 sm:px-4 lg:px-5 py-2 lg:min-h-11 rounded-lg font-bold transition-all text-sm border ${viewType === 'summary' ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm border-transparent dark:border-zinc-700/50' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
            >
              精簡總結
            </button>
            <button
              onClick={() => setViewType('lossless')}
              aria-pressed={viewType === 'lossless'}
              className={`flex-1 sm:flex-none px-3 sm:px-4 lg:px-5 py-2 lg:min-h-11 rounded-lg font-bold transition-all text-sm border ${viewType === 'lossless' ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm border-transparent dark:border-zinc-700/50' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
            >
              段落紀錄
            </button>
            <button
              onClick={() => setViewType('transcript')}
              aria-pressed={viewType === 'transcript'}
              className={`flex-1 sm:flex-none px-3 sm:px-4 lg:px-5 py-2 lg:min-h-11 rounded-lg font-bold transition-all text-sm border ${viewType === 'transcript' ? 'bg-brand-yellow/15 dark:bg-brand-yellow/20 text-brand-brown dark:text-brand-yellow shadow-sm border-transparent dark:border-brand-yellow/20' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
            >
              逐字稿
            </button>
          </div>

          {/* Mode Toggle */}
          {/* 逐字稿沒有圖卡／文字之分，整組直接藏起來（display:none 連 Tab 順序也一併拿掉） */}
          <div
            className={`w-full sm:w-auto bg-zinc-100 dark:bg-zinc-950 dark:lg:bg-zinc-900 p-1.5 lg:p-1 rounded-xl shrink-0 min-w-min ${viewType === 'transcript' ? 'hidden' : 'flex'}`}
          >
            <button
              onClick={() => setIsCardMode(true)}
              aria-pressed={isCardMode}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 sm:px-4 lg:px-5 py-2 lg:min-h-11 rounded-lg font-bold transition-all text-sm border ${isCardMode ? 'bg-brand-yellow/15 dark:bg-brand-yellow/20 text-brand-brown dark:text-brand-yellow shadow-sm border-transparent dark:border-brand-yellow/20' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
            >
              <LayoutGrid size={18} strokeWidth={2.5} className="shrink-0" />
              <span className="whitespace-nowrap">圖卡</span>
            </button>
            <button
              onClick={() => setIsCardMode(false)}
              aria-pressed={!isCardMode}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 sm:px-4 lg:px-5 py-2 lg:min-h-11 rounded-lg font-bold transition-all text-sm border ${!isCardMode ? 'bg-brand-yellow/15 dark:bg-brand-yellow/20 text-brand-brown dark:text-brand-yellow shadow-sm border-transparent dark:border-brand-yellow/20' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
            >
              <AlignLeft size={18} strokeWidth={2.5} className="shrink-0" />
              <span className="whitespace-nowrap">文字</span>
            </button>
          </div>
        </div>
      </div>

      {/* Content Area */}
      <div className="w-full flex justify-center">
        {transcriptVisited && (
          <TranscriptMode
            episode={episode}
            active={viewType === 'transcript'}
            onReturn={() => setViewType('transcript')}
            seekRequest={seekRequest}
          />
        )}
        {viewType !== 'transcript' &&
          (isCardMode ? (
            <CardMode key={viewType} episode={episode} isLossless={viewType === 'lossless'} onSeekSection={jumpToTranscript} />
          ) : (
            <TextMode episode={episode} isLossless={viewType === 'lossless'} onSeekSection={jumpToTranscript} />
          ))}
      </div>
    </div>
  );
}
