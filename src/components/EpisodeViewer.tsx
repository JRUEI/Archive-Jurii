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
import { LayoutGrid, AlignLeft, ArrowUpRight } from 'lucide-react';

import TranscriptMode from './TranscriptMode';

/** 網址列的 #：伺服器端當作空字串，這樣不會跟 hydration 打架 */
function subscribeToHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

const VIEW_TABS = [
  { view: 'summary', label: '精簡總結' },
  { view: 'lossless', label: '段落紀錄' },
  { view: 'transcript', label: '逐字稿' },
] as const;

const DISPLAY_MODES = [
  { card: true, label: '圖卡', Icon: LayoutGrid },
  { card: false, label: '文字', Icon: AlignLeft },
] as const;

/** 標題裡有沒有寫這一集的日期（2026/12/16、2026-12-16、2026年12月16日、12/16 都算）。沒有的話資訊行要補上日期 */
function titleHasDate(title: string, date: string) {
  const [, month, day] = date.split('-').map(Number);
  if (!month || !day) return true; // 沒有日期可補
  // 不用 lookbehind：iOS 16.4 以前的瀏覽器會直接報語法錯誤
  return new RegExp(`(?:^|\\D)0?${month}[/.月-]0?${day}(?!\\d)`).test(title);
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

  const episodeLabel = episode.episodeLabel || (episode.episodeNumber ? `第 ${episode.episodeNumber} 回` : '');

  return (
    <div className="max-w-4xl mx-auto py-10 lg:pt-(--space-600) px-4">
      {/* Header：lg 以下置中；lg 以上標題、資訊行、分頁列靠同一條左緣 */}
      <header className="mb-6 flex flex-col items-center w-full lg:mb-(--space-200) lg:items-start">
        <div className="lg:hidden flex flex-wrap justify-center gap-3 mb-5">
          <span className="px-6 py-2 bg-brand-yellow/10 dark:bg-zinc-800 text-brand-brown dark:text-brand-yellow rounded-full text-lg font-bold tracking-wider">
            {episode.episodeLabel || `第 ${episode.episodeNumber} 回`}
          </span>
          {episode.guest && (
            <span className="px-6 py-2 rounded-full text-lg font-bold tracking-wider shadow-sm bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
              來賓：{episode.guest}
            </span>
          )}
        </div>
        <h1 className="text-3xl md:text-4xl font-bold mb-6 lg:mb-(--space-100) text-center lg:text-left leading-tight">{episode.title}</h1>
        
        <div className="lg:hidden w-full max-w-2xl flex items-center justify-center gap-4">
          {/* 左側漸層線條 */}
          <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-brand-yellow/50"></div>
          {/* 日期 (置中) */}
          <p className="text-zinc-500 dark:text-zinc-400 text-sm font-medium whitespace-nowrap tracking-wider">
            {episode.date} 配信
            {episode.durationMinutes ? `・${formatDuration(episode.durationMinutes)}` : ''}
          </p>
          {/* 右側漸層線條 */}
          <div className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-brand-yellow/50"></div>
        </div>

        {/* 資訊行 */}
        <div className="hidden lg:flex flex-wrap items-center gap-x-(--space-200) min-h-11 text-sm text-zinc-600 dark:text-zinc-400">
          {episodeLabel && (
            <span className="font-bold text-brand-ochre dark:text-brand-yellow whitespace-nowrap">{episodeLabel}</span>
          )}
          {episode.guest && <span>來賓：{episode.guest}</span>}
          {!titleHasDate(episode.title, episode.date) && (
            <span className="tabular-nums whitespace-nowrap">{episode.date} 配信</span>
          )}
          {!!episode.durationMinutes && (
            <span className="tabular-nums whitespace-nowrap">{formatDuration(episode.durationMinutes)}</span>
          )}
          {episode.youtubeUrl && (
            <a
              href={episode.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex min-h-11 items-center gap-(--space-100) font-bold text-foreground hover:text-brand-ochre dark:hover:text-brand-yellow whitespace-nowrap transition-colors"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="w-5 h-5 shrink-0 text-red-500">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
              </svg>
              YouTube 收聽
              {/* 用圖示不用「↗」字元：iOS 會把那個字元畫成 emoji */}
              <ArrowUpRight size={16} aria-hidden="true" className="shrink-0 text-zinc-500 dark:text-zinc-400 group-hover:text-current" />
            </a>
          )}
        </div>
      </header>

      {/* Toolbar Area（lg 以下） */}
      <div className="lg:hidden w-full flex flex-col gap-4 mb-6">
        {/* YouTube Link */}
        {episode.youtubeUrl && (
          <div className="flex-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:px-5 flex items-center justify-between shadow-sm transition-colors">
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

        {/* Control Panel */}
        <div className="flex-[1.7] relative z-10 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:px-5 flex flex-col sm:flex-row justify-between items-center gap-2 shadow-sm overflow-x-auto">
          
          {/* Content Toggle */}
          <div className="flex w-full sm:w-auto bg-zinc-100 dark:bg-zinc-950 p-1.5 rounded-xl shrink-0 min-w-min">
            <button
              onClick={() => setViewType('summary')}
              aria-pressed={viewType === 'summary'}
              className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 rounded-lg font-bold transition-all text-sm border ${viewType === 'summary' ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm border-transparent dark:border-zinc-700/50' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
            >
              精簡總結
            </button>
            <button
              onClick={() => setViewType('lossless')}
              aria-pressed={viewType === 'lossless'}
              className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 rounded-lg font-bold transition-all text-sm border ${viewType === 'lossless' ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm border-transparent dark:border-zinc-700/50' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
            >
              段落紀錄
            </button>
            <button
              onClick={() => setViewType('transcript')}
              aria-pressed={viewType === 'transcript'}
              className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 rounded-lg font-bold transition-all text-sm border ${viewType === 'transcript' ? 'bg-brand-yellow/15 dark:bg-brand-yellow/20 text-brand-brown dark:text-brand-yellow shadow-sm border-transparent dark:border-brand-yellow/20' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
            >
              逐字稿
            </button>
          </div>

          {/* Mode Toggle */}
          {/* 逐字稿沒有圖卡／文字之分，整組直接藏起來（display:none 連 Tab 順序也一併拿掉） */}
          <div
            className={`w-full sm:w-auto bg-zinc-100 dark:bg-zinc-950 p-1.5 rounded-xl shrink-0 min-w-min ${viewType === 'transcript' ? 'hidden' : 'flex'}`}
          >
            <button
              onClick={() => setIsCardMode(true)}
              aria-pressed={isCardMode}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg font-bold transition-all text-sm border ${isCardMode ? 'bg-brand-yellow/15 dark:bg-brand-yellow/20 text-brand-brown dark:text-brand-yellow shadow-sm border-transparent dark:border-brand-yellow/20' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
            >
              <LayoutGrid size={18} strokeWidth={2.5} className="shrink-0" />
              <span className="whitespace-nowrap">圖卡</span>
            </button>
            <button
              onClick={() => setIsCardMode(false)}
              aria-pressed={!isCardMode}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg font-bold transition-all text-sm border ${!isCardMode ? 'bg-brand-yellow/15 dark:bg-brand-yellow/20 text-brand-brown dark:text-brand-yellow shadow-sm border-transparent dark:border-brand-yellow/20' : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'}`}
            >
              <AlignLeft size={18} strokeWidth={2.5} className="shrink-0" />
              <span className="whitespace-nowrap">文字</span>
            </button>
          </div>
        </div>
      </div>

      {/* 分頁列（lg 以上）：細線貫穿內容寬度，選中的分頁用 -mb-px 讓金色底線壓在細線上 */}
      <div className="hidden lg:flex w-full items-end justify-between gap-(--space-300) mb-(--space-300) border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex gap-(--space-300)">
          {VIEW_TABS.map(({ view, label }) => (
            <button
              key={view}
              onClick={() => setViewType(view)}
              aria-pressed={viewType === view}
              className={`-mb-px min-h-12 border-b-2 text-base whitespace-nowrap transition-colors ${viewType === view ? 'border-brand-yellow font-bold text-foreground' : 'border-transparent font-medium text-zinc-600 dark:text-zinc-400 hover:text-foreground'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 逐字稿沒有圖卡／文字之分，整組直接藏起來（display:none 連 Tab 順序也一併拿掉） */}
        <div className={`-mb-px gap-(--space-200) ${viewType === 'transcript' ? 'hidden' : 'flex'}`}>
          {DISPLAY_MODES.map(({ card, label, Icon }) => (
            <button
              key={label}
              onClick={() => setIsCardMode(card)}
              aria-pressed={isCardMode === card}
              className={`flex min-h-12 items-center gap-1.5 text-sm font-medium transition-colors ${isCardMode === card ? 'text-foreground' : 'text-zinc-500 dark:text-zinc-400 hover:text-foreground'}`}
            >
              <Icon size={16} strokeWidth={2.5} className="shrink-0" />
              <span className="whitespace-nowrap">{label}</span>
            </button>
          ))}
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
