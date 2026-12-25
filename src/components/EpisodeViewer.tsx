'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { EpisodeData } from '@/lib/markdown';
import { formatDuration } from '@/lib/format';
import { LAST_OPENED_KEY, readStoredBoolean, useHydrated, writeStoredBoolean, writeStoredString } from '@/lib/client-state';
import { scrollBehavior } from '@/lib/motion';
import dynamic from 'next/dynamic';
import TextMode from './TextMode';

const CardMode = dynamic(() => import('./CardMode'), { 
  ssr: false, 
  loading: () => <div className="w-full h-[500px] flex items-center justify-center text-muted">載入中...</div> 
});
import { LayoutGrid, AlignLeft, ArrowDown, ArrowUpRight } from 'lucide-react';

import TranscriptMode from './TranscriptMode';

/** 影片下方的逐字稿要不要顯示。不沿用舊的「即時字幕群」那個 key：那是關掉四句的小卡，不是關掉整份逐字稿 */
const TRANSCRIPT_LIST_STORAGE_KEY = 'jurii-transcript-list';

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

  // 點目錄：切到段落紀錄（文字）、落在那一段，網址也換成那一段的，複製出去就能直接開到這裡。
  // 用 replaceState，連點好幾段也不會在返回鍵裡塞一串紀錄
  const [sectionRequest, setSectionRequest] = useState<{ section: number; n: number } | null>(null);
  const openSection = (section: number) => {
    setViewType('lossless');
    setIsCardMode(false);
    setSectionRequest(prev => ({ section, n: (prev?.n ?? 0) + 1 }));
    window.history.replaceState(null, '', `#section-${section}`);
  };
  useEffect(() => {
    if (sectionRequest) document.getElementById(`section-${sectionRequest.section}`)?.scrollIntoView({ block: 'start' });
  }, [sectionRequest]);

  // 影片很高，第一眼看不到底下的逐字稿：分頁列右邊放一顆按鈕寫明有幾句，按了直接捲過去
  const lineCount = episode.transcript?.length ?? 0;
  const hydrated = useHydrated();
  const [storedShowList, setStoredShowList] = useState(() => readStoredBoolean(TRANSCRIPT_LIST_STORAGE_KEY, true));
  const showList = hydrated ? storedShowList : true;
  const changeShowList = (on: boolean) => {
    setStoredShowList(on);
    writeStoredBoolean(TRANSCRIPT_LIST_STORAGE_KEY, on);
  };
  const goToLines = () => {
    changeShowList(true);
    // 逐字稿可能剛從隱藏打開，等它畫出來再捲
    setTimeout(() => document.getElementById('transcript-lines')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }), 0);
  };

  useEffect(() => {
    if (!anchoredSection) return;
    // 直接落點，不用滑的：從首頁點進來本來就等同開新頁，捲個五千像素只是拖時間
    document.getElementById(`section-${anchoredSection}`)?.scrollIntoView({ block: 'start' });
  }, [anchoredSection]);

  // 首頁列表的「上次看的」
  useEffect(() => writeStoredString(LAST_OPENED_KEY, episode.id), [episode.id]);

  const episodeLabel = episode.episodeLabel || (episode.episodeNumber ? `第 ${episode.episodeNumber} 回` : '');

  return (
    <div className="max-w-4xl mx-auto py-10 lg:pt-(--space-600) px-4">
      {/* Header：標題、資訊行、分頁列靠同一條左緣 */}
      <header className="mb-(--space-200)">
        <h1 className="text-title mb-(--space-100)">{episode.title}</h1>
        {/* 資訊行 */}
        <div className="flex flex-wrap items-center gap-x-(--space-200) min-h-11 text-meta text-muted">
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
              <ArrowUpRight size={16} aria-hidden="true" className="shrink-0 text-muted group-hover:text-current" />
            </a>
          )}
        </div>
      </header>

      {/* 分頁列：細線貫穿內容寬度，選中的分頁用 -mb-px 讓金色底線壓在細線上 */}
      <div className="flex w-full items-end justify-between gap-(--space-200) mb-(--space-300) border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex gap-(--space-200) sm:gap-(--space-300)">
          {VIEW_TABS.map(({ view, label }) => (
            <button
              key={view}
              onClick={() => setViewType(view)}
              aria-pressed={viewType === view}
              className={`-mb-px min-h-12 border-b-2 text-body whitespace-nowrap transition-colors ${viewType === view ? 'border-brand-yellow font-bold text-foreground' : 'border-transparent font-medium text-muted hover:text-foreground'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 逐字稿沒有圖卡／文字之分，整組直接藏起來（display:none 連 Tab 順序也一併拿掉） */}
        {/* 手機只留圖示：點擊範圍 44px，用負邊距把圖示的線條推到內容右緣；按鈕會貼到螢幕邊，焦點框改畫在內側才不會被切掉 */}
        <div className={`-mb-px -mr-[14px] sm:mr-0 sm:gap-(--space-200) ${viewType === 'transcript' ? 'hidden' : 'flex'}`}>
          {DISPLAY_MODES.map(({ card, label, Icon }) => (
            <button
              key={label}
              onClick={() => setIsCardMode(card)}
              aria-pressed={isCardMode === card}
              className={`flex min-h-12 min-w-11 sm:min-w-0 items-center justify-center gap-1.5 max-sm:focus-visible:-outline-offset-2 text-meta font-medium transition-colors ${isCardMode === card ? 'text-foreground' : 'text-muted hover:text-foreground'}`}
            >
              <Icon strokeWidth={2.5} className="shrink-0 size-[18px] sm:size-4" />
              <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">{label}</span>
            </button>
          ))}
        </div>

        {viewType === 'transcript' && lineCount > 0 && (
          <button
            type="button"
            onClick={goToLines}
            aria-label={`捲到下方的完整逐字稿，共 ${lineCount} 句`}
            className="-mb-px inline-flex min-h-12 items-center gap-1.5 whitespace-nowrap text-meta font-bold text-brand-ochre dark:text-brand-yellow hover:text-foreground dark:hover:text-foreground transition-colors"
          >
            <span className="max-sm:hidden">完整逐字稿</span>
            <span className="tabular-nums">{lineCount} 句</span>
            <ArrowDown size={16} aria-hidden="true" className="shrink-0" />
          </button>
        )}
      </div>

      {/* Content Area */}
      <div className="w-full flex justify-center">
        {transcriptVisited && (
          <TranscriptMode
            episode={episode}
            active={viewType === 'transcript'}
            onReturn={() => setViewType('transcript')}
            seekRequest={seekRequest}
            showList={showList}
            onShowListChange={changeShowList}
          />
        )}
        {viewType !== 'transcript' &&
          (isCardMode ? (
            <CardMode key={viewType} episode={episode} isLossless={viewType === 'lossless'} onSeekSection={jumpToTranscript} />
          ) : (
            <TextMode episode={episode} isLossless={viewType === 'lossless'} onSeekSection={jumpToTranscript} onOpenSection={openSection} />
          ))}
      </div>
    </div>
  );
}
