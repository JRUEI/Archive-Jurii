'use client';

import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { EpisodeCard, EpisodeData } from '@/lib/markdown';
import {
  readStoredNumber,
  readStoredString,
  useHydrated,
  writeStoredNumber,
  writeStoredString,
} from '@/lib/client-state';
import { clock, extractYouTubeId, timeToSeconds } from '@/lib/format';
import { formatSeconds } from '@/lib/songs-types';
import { scrollBehavior } from '@/lib/motion';
import {
  buildSubtitleRows,
  DEFAULT_SUBTITLE_STATE,
  parseSubtitleState,
  SUBTITLE_STORAGE_KEY,
  type SubtitleState,
} from '@/lib/subtitle';
import { useStageCapture } from '@/lib/stage-capture';
import { Search, Play, X, FileText, Crosshair, LayoutList, PanelRight, Pin, ChevronDown, RectangleHorizontal, Camera, Check } from 'lucide-react';
import SubtitleOverlay from './SubtitleOverlay';
import SubtitleToolbar, { BAR_BTN, LABEL } from './SubtitleToolbar';
import TranscriptList, { highlightText, sectionOfLines, type NumberedLine } from './TranscriptList';
import { MUTED, TEXT_BUTTON } from './PageParts';
import { SideToc } from './SectionToc';
import TranscriptText from './TranscriptText';

const GROUP_SIZE_STORAGE_KEY = 'jurii-transcript-group-size';
const DEFAULT_GROUP_SIZE = 4;
const GROUP_TIME_STORAGE_KEY = 'jurii-transcript-group-time';

/** 抽屜的釘選鈕與「回逐字稿」 */
const SOLID_ACCENT =
  'bg-brand-brown text-brand-cream dark:bg-brand-tan dark:text-brand-ink';
/** 實心強調按鈕的 hover：只換底色，不放大。亮色主題變深、深色主題變亮，字的對比都夠 */
const SOLID_ACCENT_HOVER =
  'transition hover:bg-brand-ink dark:hover:bg-brand-cream';
/** 淡底強調，用在標籤與次要按鈕 */
const SOFT_ACCENT =
  'bg-brand-yellow/10 text-brand-brown dark:text-brand-yellow border border-brand-yellow/25';

/* YouTube IFrame API 只用到這幾支，就不整包型別拉進來了 */
interface YouTubePlayer {
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  playVideo: () => void;
  getCurrentTime: () => number;
  destroy: () => void;
  /** 沒有文件、但嵌入播放器有：關掉原生字幕模組。缺了就當沒這個功能 */
  unloadModule?: (name: string) => void;
}

interface YouTubePlayerOptions {
  videoId: string;
  playerVars: Record<string, number>;
  events: {
    onReady: () => void;
    onError: (event: { data: number }) => void;
    onStateChange: (event: { data: number }) => void;
  };
}

declare global {
  interface Window {
    YT?: {
      Player: new (elementId: string, options: YouTubePlayerOptions) => YouTubePlayer;
      PlayerState: { PLAYING: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

/** 影片能不能在站內播：hidden＝沒有公開，blocked＝公開了但不准在別的網站播 */
export type VideoState = 'ok' | 'hidden' | 'blocked';

/** 播放器回報「找不到影片」「不准嵌入」的代碼 */
const UNAVAILABLE_ERRORS = [100, 101, 150];

export default function TranscriptMode({
  episode,
  endSeconds,
  videoState,
  onVideoBlocked,
  active = true,
  onReturn,
  returnRequest = 0,
  onProgrammaticScroll,
  seekRequest,
  showList,
  onShowListChange,
}: {
  episode: EpisodeData;
  endSeconds: number;
  /** 不是 ok 就不載入播放器，逐字稿攤在頁面上 */
  videoState: VideoState;
  onVideoBlocked: () => void;
  /** 不在逐字稿分頁時為 false：整塊藏起來但不卸載（卸載會銷毀播放器、聲音就斷了），並在角落浮出「回逐字稿」鈕 */
  active?: boolean;
  onReturn?: () => void;
  /** 按角落「回逐字稿」鈕時遞增，捲到播放器舞台 */
  returnRequest?: number;
  /** 程式主動捲動前呼叫，避免手機分頁列誤判為上滑而浮現 */
  onProgrammaticScroll?: () => void;
  /** 段落紀錄點時間碼丟過來的跳轉要求；n 每次遞增，同一秒連點也會再觸發 */
  seekRequest?: { sec: number; section: number; n: number } | null;
  /** 影片下方的完整逐字稿要不要顯示；狀態在上層，分頁列那顆「N 句」按鈕也會用到 */
  showList: boolean;
  onShowListChange: (on: boolean) => void;
}) {
  const videoId = videoState !== 'ok' ? null : extractYouTubeId(episode.youtubeUrl);

  const [activeIndex, setActiveIndex] = useState<number>(-1);
  // 跟不跟著播放走：頁面上的逐字稿與抽屜各記各的，使用者自己捲過就變 false
  const [listFollow, setListFollow] = useState<boolean>(true);
  // 從段落紀錄或圖卡點時間碼跳過來，也要重新跟著走
  const [handledSeek, setHandledSeek] = useState(seekRequest?.n);
  if (seekRequest && seekRequest.n !== handledSeek) {
    setHandledSeek(seekRequest.n);
    setListFollow(true);
  }
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [, setIsPlayerReady] = useState<boolean>(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  // 抽屜裡也有上千句，第一次打開才畫；之後留著，關上的動畫才不會先變空白
  const [drawerVisited, setDrawerVisited] = useState<boolean>(false);
  const openDrawer = () => {
    setDrawerVisited(true);
    setAutoScroll(true);
    setIsDrawerOpen(true);
  };
  const [landscape, setLandscape] = useState<boolean>(false);

  // 抽屜分頁：逐字稿 ↔ 段落紀錄（點段落的時間碼可跳到該段開始的地方）
  const [drawerTab, setDrawerTab] = useState<'lines' | 'sections'>('lines');
  // 釘選中的段落：切回逐字稿分頁時固定在搜尋框下方，一次只釘一段
  const [pinnedCard, setPinnedCard] = useState<number | null>(null);
  const [isPinExpanded, setIsPinExpanded] = useState<boolean>(true);
  const [openCards, setOpenCards] = useState<ReadonlySet<number>>(() => new Set());

  const toggleCard = useCallback((idx: number) => {
    setOpenCards(prev => {
      const next = new Set(prev);
      if (!next.delete(idx)) next.add(idx);
      return next;
    });
  }, []);

  const togglePin = useCallback((idx: number) => {
    setPinnedCard(prev => (prev === idx ? null : idx));
    setIsPinExpanded(true);
  }, []);

  // 播放中一起標亮幾句（預設 4 句，可選 1~5 句，純狀態調整，絕不中斷或重啟影片）
  const [storedGroupSize, setStoredGroupSize] = useState(() =>
    readStoredNumber(GROUP_SIZE_STORAGE_KEY, DEFAULT_GROUP_SIZE, 1, 5),
  );
  const hydrated = useHydrated();
  // 伺服器不知道使用者存了什麼，所以水合前一律先照預設值畫，避免對不起來
  const groupSize = hydrated ? storedGroupSize : DEFAULT_GROUP_SIZE;

  const handleSetGroupSize = useCallback((num: number) => {
    setStoredGroupSize(num);
    writeStoredNumber(GROUP_SIZE_STORAGE_KEY, num);
  }, []);

  // 逐字稿每句前面的時間，記住上次選擇，沒選過就顯示
  const [storedShowTime, setStoredShowTime] = useState(() => readStoredString(GROUP_TIME_STORAGE_KEY) !== '0');
  const showTime = hydrated ? storedShowTime : true;
  const handleShowTimeChange = (on: boolean) => {
    setStoredShowTime(on);
    writeStoredString(GROUP_TIME_STORAGE_KEY, on ? '1' : '0');
  };

  // 影片上的字幕：開關、樣式、快捷、延遲整包存在同一個 key。水合前一律用預設（預設是關）
  const [storedSubtitle, setStoredSubtitle] = useState(() =>
    parseSubtitleState(readStoredString(SUBTITLE_STORAGE_KEY)),
  );
  const subtitle = hydrated ? storedSubtitle : DEFAULT_SUBTITLE_STATE;
  const handleSubtitleChange = (patch: Partial<SubtitleState>) => {
    const next = { ...subtitle, ...patch };
    setStoredSubtitle(next);
    writeStoredString(SUBTITLE_STORAGE_KEY, JSON.stringify(next));
  };

  const playerRef = useRef<YouTubePlayer | null>(null);
  const theaterRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const drawerRef = useRef<HTMLElement>(null);
  // 截圖檔名：標題（去掉不能當檔名的字元）＋按下去那一刻的分秒
  const shot = useStageCapture(theaterRef, () => {
    const sec = Math.floor(playerRef.current?.getCurrentTime?.() ?? 0);
    const title = episode.title.replace(/[\\/:*?"<>|]/g, '-').trim() || 'jurii';
    return `${title}-${Math.floor(sec / 60)}m${String(sec % 60).padStart(2, '0')}s`;
  });
  // 播放器 onReady 之前 seekTo／playVideo 都沒用：第一次從段落紀錄跳過來時播放器還沒生出來，先記著，ready 了再跳
  const playerReadyRef = useRef(false);
  const pendingSeekRef = useRef<number | null>(seekRequest?.sec ?? null);

  // 畫面定位：影片貼到站頂（桌機含凍結分頁列）底下，下面剛好接工具列與逐字稿。
  // 視窗矮到逐字稿露不出三句時再往下捲一點，寧可切掉影片上緣（時間軸在下緣，一定看得到）
  const scrollToTheaterView = useCallback(() => {
    onProgrammaticScroll?.();
    const playerEl = document.getElementById('transcript-player-stage');
    const listEl = document.getElementById('transcript-list-box');
    if (!playerEl) {
      document.getElementById('transcript-lines')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
      return;
    }
    const playerTop = window.scrollY + playerEl.getBoundingClientRect().top;
    const margin = parseFloat(getComputedStyle(playerEl).scrollMarginTop);
    let top = playerTop - margin;
    if (listEl) {
      const listTop = window.scrollY + listEl.getBoundingClientRect().top;
      const showList = listTop + Math.min(168, listEl.offsetHeight) - window.innerHeight;
      // 手機橫拿時影片比畫面還高，兩個塞不下：至少留半個畫面給影片下緣（字幕在那裡）
      const keepVideo = top + playerEl.offsetHeight - (window.innerHeight - margin) / 2;
      top = Math.max(top, Math.min(showList, keepVideo));
    }
    window.scrollTo({ top: Math.max(0, top), behavior: scrollBehavior() });
  }, [onProgrammaticScroll]);

  // 按角落的「回逐字稿」鈕回來時，落在播放器與逐字稿；手動按上方分頁列則交由上層回分頁頂端
  useEffect(() => {
    if (returnRequest > 0 && active && videoId) scrollToTheaterView();
  }, [returnRequest, active, videoId, scrollToTheaterView]);

  // 加上列序號。seconds 在 markdown.ts 就解析好了（含 0.1 秒小數），這裡不能拿 time 重算：time 是整秒，會把小數洗掉
  const parsedLines = useMemo(() => {
    return (episode.transcript || []).map((line, idx) => ({ ...line, index: idx }));
  }, [episode.transcript]);

  const subtitleRows = useMemo(() => buildSubtitleRows(parsedLines), [parsedLines]);

  const sectionOf = useMemo(() => sectionOfLines(parsedLines, episode.cards ?? []), [parsedLines, episode.cards]);
  const filteredLines = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase();
    return kw ? parsedLines.filter(line => line.text.toLowerCase().includes(kw)) : parsedLines;
  }, [parsedLines, searchKeyword]);

  // 二分查找當前秒數落在哪一句話
  const findActiveIndex = useCallback(
    (time: number): number => {
      if (parsedLines.length === 0) return -1;
      let low = 0;
      let high = parsedLines.length - 1;
      let result = -1;

      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        if (parsedLines[mid].seconds <= time) {
          result = mid;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }
      return result;
    },
    [parsedLines],
  );

  const onVideoBlockedRef = useRef(onVideoBlocked);
  useEffect(() => {
    onVideoBlockedRef.current = onVideoBlocked;
  }, [onVideoBlocked]);

  const findActiveIndexRef = useRef(findActiveIndex);
  useEffect(() => {
    findActiveIndexRef.current = findActiveIndex;
  }, [findActiveIndex]);

  // 跳轉至特定秒數並播放
  const seekTo = useCallback((sec: number, targetIdx?: number) => {
    const player = playerRef.current;
    if (player) {
      player.seekTo(sec, true);
      player.playVideo();
    }
    if (typeof targetIdx === 'number') {
      setActiveIndex(targetIdx);
    }
  }, []);

  // 點某一句：跳過去播，並且重新跟著走
  const seekLine = useCallback((line: NumberedLine) => {
    setListFollow(true);
    setAutoScroll(true);
    seekTo(line.seconds, line.index);
  }, [seekTo]);

  // 段落紀錄點時間碼：定位到播放器，已經在跑就直接跳＋播，還沒 ready 就等 onReady
  useEffect(() => {
    if (!seekRequest || !videoId) return;
    scrollToTheaterView();
    if (playerReadyRef.current) {
      seekTo(seekRequest.sec, findActiveIndex(seekRequest.sec));
    } else {
      pendingSeekRef.current = seekRequest.sec;
    }
  }, [seekRequest, videoId, seekTo, findActiveIndex, scrollToTheaterView]);

  // 相對目前進度前後跳（不改播放／暫停狀態）
  const skipBy = useCallback((delta: number) => {
    const player = playerRef.current;
    if (!player) return;
    const sec = Math.max(0, player.getCurrentTime() + delta);
    player.seekTo(sec, true);
    const idx = findActiveIndexRef.current(sec);
    if (idx !== -1) setActiveIndex(idx);
  }, []);

  // 啟動進度輪詢器 (每 200ms)
  const startProgressLoop = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      const time = player.getCurrentTime();
      if (typeof time !== 'number') return;
      const idx = findActiveIndexRef.current(time);
      if (idx !== -1) {
        setActiveIndex(prev => (prev !== idx ? idx : prev));
      }
    }, 200);
  }, []);

  const startProgressLoopRef = useRef(startProgressLoop);
  useEffect(() => {
    startProgressLoopRef.current = startProgressLoop;
  }, [startProgressLoop]);

  // 手機橫向放大：播放器鋪滿視窗（樣式在 globals.css 的 .stage-landscape）。只切 class、不動 iframe，播放不會斷
  useEffect(() => {
    if (!landscape) return;
    document.body.style.overflow = 'hidden';
    // 墊一筆歷史：手機的返回手勢／返回鍵（左右邊緣滑都算）會退出橫向，而不是離開整個頁面
    window.history.pushState({ landscape: true }, '');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLandscape(false);
    };
    const onPopState = () => setLandscape(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('popstate', onPopState);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('popstate', onPopState);
      // 不是被返回手勢退出的（按 X、Esc、滑動）就把墊的那筆歷史收掉，免得返回鍵要多按一次。
      // 要等一下再看：左緣往右滑時系統的返回手勢跟自己的滑動偵測會同時觸發，立刻 back() 會連退兩步回到上一頁；
      // 等系統那一步先退掉，墊的那筆已經不在了就不用再退
      setTimeout(() => {
        if (window.history.state?.landscape && !document.querySelector('.stage-landscape')) window.history.back();
      }, 300);
    };
  }, [landscape]);

  // 退出鈕平常藏著：點黑邊上看不見的感應區才浮出來（影片 iframe 吃掉點擊，感應區只能放在它外面的黑邊），3 秒後自己收起
  const [exitSide, setExitSide] = useState<'left' | 'right' | null>(null);
  const swipeFrom = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  // 進入橫向時的操作提示，只在剛進去那幾秒出現
  const [hint, setHint] = useState(false);
  useEffect(() => {
    if (!hint) return;
    const timer = setTimeout(() => setHint(false), 4000);
    return () => clearTimeout(timer);
  }, [hint]);
  useEffect(() => {
    if (!exitSide) return;
    const timer = setTimeout(() => setExitSide(null), 3000);
    return () => clearTimeout(timer);
  }, [exitSide]);

  // 監聽鍵盤 Escape 鍵關閉抽屜
  // 開啟時焦點送進面板、鎖住背景捲動；關閉時還原。
  // 原本手機上滑抽屜，底下的頁面會跟著滾
  useEffect(() => {
    if (!isDrawerOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    drawerRef.current?.focus();
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, [isDrawerOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isDrawerOpen) {
        setIsDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen]);

  // 初始化 YouTube IFrame API
  useEffect(() => {
    if (!videoId) return;

    let isMounted = true;

    // 站上有自己的字幕（疊層與字幕群），YouTube 原生 CC 一律關掉，不然帳號或瀏覽器開了 CC 就會兩層字幕疊在一起
    function closeNativeCaptions() {
      try {
        playerRef.current?.unloadModule?.('captions');
      } catch {
        // 播放器還沒準備好或這支沒有該方法，下次狀態變化再試
      }
    }

    function initPlayer() {
      if (!window.YT?.Player) return;
      if (playerRef.current) return;
      if (!document.getElementById('transcript-yt-player')) return;

      try {
        playerRef.current = new window.YT.Player('transcript-yt-player', {
          videoId: videoId!,
          playerVars: {
            playsinline: 1,
            modestbranding: 1,
            rel: 0,
            enablejsapi: 1,
            cc_load_policy: 0, // 0 是「照觀看者自己的 YouTube 設定」，不是強制關；真正關掉靠 closeNativeCaptions
            iv_load_policy: 3, // 關閉註解
            // 從段落紀錄第一次跳過來：直接從那一秒開始載入。瀏覽器擋自動播放時，影片就停在這個位置
            ...(pendingSeekRef.current !== null && { start: Math.floor(pendingSeekRef.current) }),
          },
          events: {
            onReady: () => {
              if (!isMounted) return;
              closeNativeCaptions();
              playerReadyRef.current = true;
              setIsPlayerReady(true);
              startProgressLoopRef.current();
              const pending = pendingSeekRef.current;
              if (pending !== null) {
                pendingSeekRef.current = null;
                playerRef.current?.seekTo(pending, true);
                playerRef.current?.playVideo();
                const idx = findActiveIndexRef.current(pending);
                if (idx !== -1) setActiveIndex(idx);
              }
            },
            onError: event => {
              if (isMounted && UNAVAILABLE_ERRORS.includes(event.data)) onVideoBlockedRef.current();
            },
            onStateChange: event => {
              if (!isMounted) return;
              if (event.data === window.YT?.PlayerState.PLAYING) {
                // 字幕模組常在第一次播放才載入，ready 時關過一次還不夠
                closeNativeCaptions();
                startProgressLoopRef.current();
              }
            },
          },
        });
      } catch (err) {
        console.error('Failed to initialize YouTube player:', err);
      }
    }

    if (window.YT?.Player) {
      initPlayer();
    } else {
      // 載入 YouTube API Script
      if (!document.getElementById('youtube-iframe-api')) {
        const tag = document.createElement('script');
        tag.id = 'youtube-iframe-api';
        tag.src = 'https://www.youtube.com/iframe_api';
        const firstScriptTag = document.getElementsByTagName('script')[0];
        firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag);
      }

      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prevCallback) prevCallback();
        if (isMounted) initPlayer();
      };
    }

    return () => {
      isMounted = false;
      playerReadyRef.current = false;
      if (timerRef.current) clearInterval(timerRef.current);
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // 播放器可能已經被 iframe 自己收掉了，這裡不需要吵
        }
        playerRef.current = null;
      }
    };
  }, [videoId]);

  if (!episode.transcript || episode.transcript.length === 0) {
    if (!active) return null;
    return (
      <p className={`w-full py-12 text-body ${MUTED}`}>這一集還沒有逐字稿。</p>
    );
  }

  const cards = episode.cards || [];
  // 同一個搜尋框在段落分頁改搜標題、簡述與條列
  const filteredCards = cards
    .map((card, index) => ({ card, index }))
    .filter(({ card }) => {
      if (!searchKeyword.trim()) return true;
      const kw = searchKeyword.toLowerCase();
      return [card.tag, card.title, card.brief ?? '', ...card.content]
        .join('\n')
        .toLowerCase()
        .includes(kw);
    });

  if (!videoId) {
    return (
      <div className={active ? '' : 'hidden'}>
        <TranscriptText
          lines={filteredLines}
          sectionOf={sectionOf}
          cards={cards}
          endSeconds={endSeconds}
          keyword={searchKeyword.trim()}
          search={<SearchField value={searchKeyword} onChange={setSearchKeyword} placeholder="搜尋，例如：生誕祭" count={`${filteredLines.length} 句`} />}
          video={videoState === 'ok' ? 'none' : videoState}
          active={active}
          jump={seekRequest}
          onProgrammaticScroll={onProgrammaticScroll}
        />
      </div>
    );
  }

  const currentLine = parsedLines[activeIndex];
  const isSectionTab = drawerTab === 'sections';
  const pinned = pinnedCard !== null ? cards[pinnedCard] : undefined;

  return (
    <>
    <div className={active ? 'grid grid-cols-1 items-start gap-x-7 min-[68.75rem]:grid-cols-[minmax(0,864px)_minmax(0,1fr)]' : 'hidden'}>
      {/* 左邊影片與逐字稿，右邊段落 */}
      {/* 有影片時整塊（播放器起算）至少撐到視窗高：捲到最底時影片剛好能貼在固定列正下方。
          扣掉的是固定列（--header-h）＋7px 空隙＋頁面底距最少 64px；lvh 取最大視窗高，行動版網址列收起時也不會差一截 */}
      <div className="flex min-h-[calc(100lvh-var(--episode-sticky-h,var(--header-h))-71px)] min-w-0 flex-col gap-(--space-150)">

        {/* 1. 居中 YouTube 播放器 (16:9)，底下接字幕設定列。
            字幕疊層預設關閉；開了也是 pointer-events-none，影片上的操作與時間軸都不受影響。
            疊層放在 YouTube 取代掉的那個 div 後面，React 往它前面插節點會找不到參照 */}
          <div className="flex flex-col gap-(--space-150)">
            <div
              id="transcript-player-stage"
              ref={theaterRef}
              className={`@container scroll-mt-[calc(var(--episode-sticky-h,var(--header-h))+15px)] relative aspect-video bg-black max-md:-mx-4 max-md:sm:-mx-6 md:rounded-2xl overflow-hidden [&:fullscreen]:rounded-none [&:fullscreen]:border-0 ${landscape ? 'stage-landscape' : ''}`}
            >
              <div id="transcript-yt-player" className="w-full h-full"></div>
              {subtitle.on && (
                <SubtitleOverlay
                  playerRef={playerRef}
                  rows={subtitleRows}
                  style={subtitle.cur}
                  offsetMs={subtitle.offset}
                />
              )}
              {landscape && (
                <>
                  {/* 左右各一條看不見的感應區（螢幕可能轉向，缺口那側不固定）。
                      直拿轉 90° 時這兩條落在螢幕最上、最下，最外 ~50px 是狀態列／Home 條，點了會被系統吃掉，
                      所以寬度＝整塊黑邊（globals.css 的 .landscape-edge），最少 112px 讓有效的點擊落在 50px 之後，這樣會蓋進影片邊緣。
                      YouTube 的標題列、進度條起點、分享鈕、全螢幕鈕都貼著影片左右邊，全高會擋住它們（進度條紅點拖不動），
                      所以只留畫面中段 20%～60%（top-[20%] bottom-[40%]）：實測避得開上下兩排控制項，窄的橫向舞台（320px 高）下排最高約 64%。
                      輕點＝浮出退出鈕，往任何方向滑 40px 以上＝直接退出（右緣往左滑沒有系統手勢可靠，只能自己偵測）；touch-none 避免被瀏覽器接走 */}
                  {(['left', 'right'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onPointerDown={(e) => (swipeFrom.current = { x: e.clientX, y: e.clientY })}
                      onPointerUp={(e) => {
                        const from = swipeFrom.current;
                        swipeFrom.current = null;
                        const moved = from ? Math.hypot(e.clientX - from.x, e.clientY - from.y) : 0;
                        if (moved >= 40) {
                          swiped.current = true;
                          setLandscape(false);
                        } else if (from) {
                          setExitSide(side); // 輕點不等 click：iOS 對 touch-action:none 的元素補發 click 不穩
                        }
                      }}
                      onClick={() => {
                        if (swiped.current) swiped.current = false;
                        else setExitSide(side);
                      }}
                      aria-label="顯示退出鈕"
                      className={`landscape-edge absolute top-[20%] bottom-[40%] z-10 touch-none focus:outline-none ${side === 'left' ? 'left-0' : 'right-0'}`}
                    />
                  ))}
                  {hint && (
                    <p className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/55 px-4 py-1.5 text-body text-white backdrop-blur">
                      輕點影片兩側邊緣顯示退出鈕，或於邊緣向內滑動退出
                    </p>
                  )}
                  {exitSide && (
                    <button
                      type="button"
                      onClick={() => setLandscape(false)}
                      aria-label="退出橫向放大"
                      title="退出橫向放大 (Esc)"
                      // 以影片外緣為鏡面，把黑區的中心線映射進影片：X 中心離螢幕邊 1.5 倍黑區寬（--bar，見 globals.css），size-9 的一半是 1.125rem；
                      // 黑區太窄或沒有時退回離邊 0.5rem
                      style={{ [exitSide]: 'max(calc(var(--bar) * 1.5 - 1.125rem), 0.5rem)' }}
                      className="absolute top-1/2 z-20 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur"
                    >
                      <X size={18} aria-hidden="true" />
                    </button>
                  )}
                </>
              )}
            </div>
            <SubtitleToolbar
              state={subtitle}
              stageRef={theaterRef}
              onChange={handleSubtitleChange}
              listOn={showList}
              onListChange={onShowListChange}
              timeOn={showTime}
              onTimeChange={handleShowTimeChange}
              groupSize={groupSize}
              onGroupSizeChange={handleSetGroupSize}
              onSkip={skipBy}
            >
              {/* 進度與導航：併進字幕工具列同一排（右側，全螢幕之前） */}
              <button
                type="button"
                onClick={scrollToTheaterView}
                aria-label="畫面定位"
                title="畫面定位：把影片貼到畫面上緣，下面接逐字稿"
                className={BAR_BTN}
              >
                <Crosshair size={16} aria-hidden="true" className="shrink-0" />
                <span className={LABEL}>畫面定位</span>
              </button>
              {/* 手機的瀏覽器沒有「分享此分頁」，supported 為 false 就整顆不出現（手機自己截圖，橫向放大時字幕也在） */}
              {shot.supported && (
                <button
                  type="button"
                  onClick={shot.capture}
                  disabled={shot.busy}
                  aria-label="截圖"
                  title="截圖：存下目前的影片畫面與字幕（第一次要在瀏覽器跳出的視窗按「分享」）"
                  className={BAR_BTN}
                >
                  {shot.result === 'saved' ? (
                    <Check size={16} strokeWidth={3} aria-hidden="true" className="shrink-0" />
                  ) : (
                    <Camera size={16} aria-hidden="true" className="shrink-0" />
                  )}
                  <span className={LABEL}>{shot.result === 'saved' ? '已存' : shot.result === 'failed' ? '失敗' : '截圖'}</span>
                </button>
              )}
              {/* 只給觸控裝置：iPhone 的瀏覽器沒有元素全螢幕（上面那顆全螢幕鈕不會出現），這顆自己鋪滿並轉橫 */}
              <button
                type="button"
                onClick={() => {
                  setLandscape(true);
                  setExitSide('right'); // 進去先亮 3 秒，讓人知道退出鈕在哪、之後點邊緣會再出現
                  setHint(true);
                }}
                aria-label="橫向放大"
                title="橫向放大：播放器鋪滿畫面並轉成橫的"
                className={`${BAR_BTN} pointer-fine:hidden`}
              >
                <RectangleHorizontal size={16} aria-hidden="true" className="shrink-0" />
                <span className={LABEL}>橫向放大</span>
              </button>
            </SubtitleToolbar>
          </div>

        {/* 2. 完整逐字稿：搜尋列＋有自己捲軸的清單，播放時跟著走 */}
        <div id="transcript-lines" className={`flex flex-col gap-1 scroll-mt-[calc(var(--episode-sticky-h,var(--header-h))+var(--space-150))] ${showList ? '' : 'hidden'}`}>
          <div className="flex items-center gap-1">
            <SearchField
              value={searchKeyword}
              onChange={setSearchKeyword}
              placeholder="搜尋，例如：生誕祭"
              count={`${filteredLines.length} 句`}
            />
            <button type="button" onClick={openDrawer} aria-label="在側邊抽屜打開逐字稿與段落紀錄" title="側邊抽屜：逐字稿與段落紀錄對照" className={`${TEXT_BUTTON} max-sm:w-11 max-sm:px-0 -mr-3`}>
              <PanelRight size={16} aria-hidden="true" className="shrink-0" />
              <span className="max-sm:hidden">抽屜</span>
            </button>
          </div>
          {/* 高度跟著視窗縮：手機橫拿時清單比畫面還高的話，手指放哪裡都捲不動整頁 */}
          <div id="transcript-list-box" className="h-[27.5rem] max-h-[max(12rem,calc(100svh-var(--episode-sticky-h,var(--header-h))-6rem))] md:h-[35rem] [--list-bg:var(--background)]">
            <TranscriptList
              lines={filteredLines}
              sectionOf={sectionOf}
              cards={cards}
              keyword={searchKeyword.trim()}
              activeIndex={activeIndex}
              groupSize={groupSize}
              visible={active && showList}
              follow={listFollow}
              onFollowChange={setListFollow}
              showTime={showTime}
              onSeek={seekLine}
              className="h-full -mx-2 md:-mx-3"
            />
          </div>
        </div>
      </div>

      {/* 點段落就從那裡開始播，影片播到哪一段就標哪一段 */}
      <SideToc
        className="max-[68.75rem]:hidden"
        sections={cards}
        endSeconds={endSeconds}
        current={activeIndex >= 0 ? sectionOf[activeIndex] : undefined}
        anchor="lines"
        onOpen={(section) => {
          const line = parsedLines[sectionOf.indexOf(section - 1)];
          if (!line) return;
          if (playerReadyRef.current) seekLine(line);
          else pendingSeekRef.current = line.seconds;
        }}
      />

      {/* 5. 側邊抽屜 Backdrop 遮罩 */}
      {isDrawerOpen && (
        <div
          onClick={() => setIsDrawerOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[var(--z-drawer)] transition-opacity"
        />
      )}

      {/* 6. 側邊滑動抽屜面板 */}
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="逐字稿與段落紀錄"
        tabIndex={-1}
        /* 關閉時只用 pointer-events-none 擋得住滑鼠，擋不住鍵盤：裡面的搜尋框、
           分頁鈕與上百句逐字稿全都還在 Tab 順序裡，鍵盤使用者會掉進一個看不見
           的面板。inert 才會把整棵子樹移出焦點順序與輔助技術樹 */
        inert={!isDrawerOpen}
        className={`fixed top-0 right-0 h-full w-full sm:w-[500px] md:w-[540px] bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 z-[var(--z-drawer)] flex flex-col transition-transform duration-300 ease-out focus:outline-none ${
          isDrawerOpen ? 'translate-x-0 shadow-2xl' : 'translate-x-full pointer-events-none'
        }`}
      >
        {/* 抽屜頂部 Header */}
        <div className="p-4 sm:p-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          {/* 分頁切換：逐字稿 ↔ 段落紀錄 */}
          {/* 原本掛 role=tablist/tab 但沒有 aria-controls、沒有 tabpanel、方向鍵也不會切，
              報讀器宣告成分頁、使用者按左右鍵卻沒反應。這裡並沒有真正的 tabpanel
              結構，與其補成半套不如誠實用一組 aria-pressed 切換鈕 */}
          <div
            role="group"
            aria-label="抽屜內容"
            className="flex bg-zinc-100 dark:bg-zinc-950 p-1 rounded-xl shrink-0"
          >
            <button
              type="button"
              aria-pressed={!isSectionTab}
              onClick={() => setDrawerTab('lines')}
              className={`flex items-baseline gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg font-bold text-meta transition-all border ${
                !isSectionTab
                  ? 'bg-brand-yellow/15 dark:bg-brand-yellow/20 text-brand-brown dark:text-brand-yellow border-transparent dark:border-brand-yellow/20 shadow-sm'
                  : 'border-transparent text-muted hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {/* 分頁名跟句數字級不同，用 baseline 對齊，圖示另外置中 */}
              <FileText size={13} className="self-center" />
              <span>逐字稿</span>
              <span className="font-mono text-note max-sm:hidden">{parsedLines.length}</span>
            </button>
            <button
              type="button"
              aria-pressed={isSectionTab}
              onClick={() => setDrawerTab('sections')}
              disabled={cards.length === 0}
              className={`flex items-baseline gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg font-bold text-meta transition-all border disabled:opacity-40 disabled:cursor-not-allowed ${
                isSectionTab
                  ? 'bg-brand-yellow/15 dark:bg-brand-yellow/20 text-brand-brown dark:text-brand-yellow border-transparent dark:border-brand-yellow/20 shadow-sm'
                  : 'border-transparent text-muted hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <LayoutList size={13} className="self-center" />
              <span>段落紀錄</span>
              <span className="font-mono text-note max-sm:hidden">{cards.length}</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* 跟隨播放開關 */}
            {!isSectionTab && (
              <label className="flex min-h-11 items-center gap-1.5 text-meta font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={e => setAutoScroll(e.target.checked)}
                  className="size-4 rounded accent-brand-brown dark:accent-brand-tan bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700"
                />
                <span>跟隨播放</span>
              </label>
            )}

            {/* 關閉按鈕 */}
            <button
              type="button"
              onClick={() => setIsDrawerOpen(false)}
              aria-label="關閉"
              className="-mr-2 inline-flex size-11 items-center justify-center rounded-xl text-muted hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              title="關閉抽屜 (Esc)"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* 抽屜內搜尋框 */}
        <div className="p-4 border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-950/30">
          <SearchField
            value={searchKeyword}
            onChange={setSearchKeyword}
            placeholder={isSectionTab ? '搜尋標題、簡述與重點' : '搜尋，例如：生誕祭'}
            count={isSectionTab ? `${filteredCards.length} 段` : `${filteredLines.length} 句`}
          />
          {searchKeyword && (
            <div className="mt-2 text-meta text-muted flex items-center justify-between px-1">
              <span>
                {isSectionTab
                  ? `找到 ${filteredCards.length} 段提到「${searchKeyword}」`
                  : `找到 ${filteredLines.length} 句包含「${searchKeyword}」`}
              </span>
              <button
                type="button"
                onClick={() => setSearchKeyword('')}
                className="text-brand-ochre dark:text-brand-yellow hover:underline"
              >
                清除篩選
              </button>
            </div>
          )}
        </div>

        {/* 釘選中的段落：切回逐字稿分頁也跟著走，邊聽邊對照 */}
        {pinned && !isSectionTab && (
          <div className="border-b border-zinc-200 dark:border-zinc-800 border-l-[3px] border-l-brand-yellow bg-brand-yellow/[0.07] dark:bg-brand-yellow/10 px-4 py-3">
            {/* 「對照中」跟標題字級不同，文字走 baseline，右邊兩顆按鈕自己置中 */}
            <div className="flex items-baseline gap-2">
              <span className="text-meta font-mono font-bold text-brand-brown dark:text-brand-yellow shrink-0">
                對照中
              </span>
              <h4 className="flex-1 min-w-0 truncate text-body font-bold text-zinc-900 dark:text-white m-0">
                {pinned.tag ? `[${pinned.tag}] ` : ''}
                {pinned.title}
              </h4>
              <button
                type="button"
                onClick={() => setIsPinExpanded(prev => !prev)}
                className="self-center p-1 rounded-lg text-muted hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0"
                title={isPinExpanded ? '收合重點' : '展開重點'}
              >
                <ChevronDown size={15} className={`transition-transform ${isPinExpanded ? 'rotate-180' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setPinnedCard(null)}
                className="self-center p-1 rounded-lg text-muted hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0"
                title="取消釘選"
              >
                <X size={15} />
              </button>
            </div>

            {isPinExpanded && (
              <div className="mt-2 flex flex-col gap-2">
                {pinned.brief && (
                  <p className="text-body leading-reading text-zinc-700 dark:text-zinc-300 m-0">{pinned.brief}</p>
                )}
                <CardBullets content={pinned.content} />
              </div>
            )}
          </div>
        )}

        {/* 抽屜內滾動段落紀錄列表（對照用，點時間碼跳到該段開始的地方） */}
        {isSectionTab ? (
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2.5">
            {filteredCards.map(({ card, index }) => (
              <DrawerSectionCard
                key={index}
                card={card}
                index={index}
                isOpen={openCards.has(index)}
                isPinned={pinnedCard === index}
                keyword={searchKeyword}
                onToggle={() => toggleCard(index)}
                onPin={() => togglePin(index)}
                onSeek={() => {
                  const seconds = timeToSeconds(card.time ?? '');
                  seekTo(seconds, findActiveIndex(seconds));
                }}
              />
            ))}

            {filteredCards.length === 0 && (
              <div className="py-12 text-center text-muted">
                沒有段落提到「{searchKeyword}」。
              </div>
            )}
          </div>
        ) : (
          drawerVisited && (
            <TranscriptList
              lines={filteredLines}
              sectionOf={sectionOf}
              cards={cards}
              keyword={searchKeyword.trim()}
              activeIndex={activeIndex}
              groupSize={groupSize}
              visible={isDrawerOpen}
              follow={autoScroll}
              onFollowChange={setAutoScroll}
              showTime
              align="center"
              onSeek={seekLine}
              className="min-h-0 flex-1 px-2 [--list-bg:#fff] dark:[--list-bg:var(--color-zinc-900)]"
            />
          )
        )}
      </aside>
    </div>

    {/* 在別的分頁時浮在角落：顯示目前播到哪，按下去切回逐字稿。放在隱藏容器外面，fixed 才不會跟著被藏掉 */}
    {!active && (
      <button
        type="button"
        onClick={onReturn}
        className={`fixed bottom-5 right-4 sm:right-5 z-40 flex items-center gap-2 px-4 py-2.5 rounded-full font-bold text-meta shadow-2xl active:scale-95 ${SOLID_ACCENT} ${SOLID_ACCENT_HOVER}`}
        title="回到逐字稿與播放器"
      >
        <FileText size={14} className="shrink-0" />
        {currentLine && <span className="font-mono tabular-nums">{formatSeconds(Math.floor(currentLine.seconds))}</span>}
        <span>回逐字稿</span>
      </button>
    )}
    </>
  );
}

/** 段落條列在抽屜裡走緊湊版：小標粗體、引言另外標色，跟文字模式同一套解析規則 */
function CardBullets({ content, keyword = '' }: { content: string[]; keyword?: string }) {
  if (content.length === 0) {
    return (
      <p className="text-meta text-muted m-0">這一段只有簡述，沒有條列重點。</p>
    );
  }

  return (
    <ul className="m-0 pl-4 flex flex-col gap-1.5 list-disc marker:text-brand-yellow/60">
      {content.map((line, idx) => {
        if (line.startsWith('QUOTE:')) {
          return (
            <li key={idx} className="list-none -ml-4">
              <span className="block border-l-2 border-brand-yellow pl-2.5 text-body leading-reading text-zinc-600 dark:text-zinc-300">
                {highlightText(line.slice('QUOTE:'.length), keyword)}
              </span>
            </li>
          );
        }

        const labelled = line.match(/^\*\s*\*\*(.*?)\*\*[：:]?\s*(.*)$/);
        if (labelled) {
          return (
            <li key={idx} className="text-body leading-reading text-zinc-600 dark:text-zinc-300">
              <b className="text-zinc-900 dark:text-zinc-100">{highlightText(labelled[1], keyword)}</b>
              {labelled[2] ? <>：{highlightText(labelled[2], keyword)}</> : null}
            </li>
          );
        }

        return (
          <li key={idx} className="text-body leading-reading text-zinc-600 dark:text-zinc-300">
            {highlightText(line.replace(/^\*\s*/, ''), keyword)}
          </li>
        );
      })}
    </ul>
  );
}

/** 抽屜裡的段落卡：點時間碼跳到這一段開始的地方，點標題展開重點，點圖釘把它釘到逐字稿分頁上對照 */
function DrawerSectionCard({
  card,
  index,
  isOpen,
  isPinned,
  keyword,
  onToggle,
  onPin,
  onSeek,
}: {
  card: EpisodeCard;
  index: number;
  isOpen: boolean;
  isPinned: boolean;
  keyword: string;
  onToggle: () => void;
  onPin: () => void;
  onSeek: () => void;
}) {
  return (
    <div
      className={`rounded-2xl border transition-all ${
        isPinned
          ? 'border-brand-yellow bg-brand-yellow/[0.06] dark:bg-brand-yellow/10'
          : 'border-zinc-200 dark:border-zinc-800 hover:border-brand-yellow/40'
      }`}
    >
      <div className="flex items-start gap-3 p-3.5">
        {card.time && (
          <button
            type="button"
            onClick={onSeek}
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-meta font-bold bg-zinc-100 dark:bg-zinc-800 text-muted hover:text-brand-ochre dark:hover:text-brand-yellow transition"
            title="影片跳到這一段開始的地方"
          >
            <Play size={10} className="fill-current" />
            <span>{clock(card.time)}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          className="flex-1 min-w-0 text-left"
        >
          <div className="flex items-baseline gap-2 flex-wrap mb-1">
            <span className="font-mono text-note font-bold text-muted tabular-nums">
              {String(index + 1).padStart(2, '0')}
            </span>
            {card.tag && (
              <span className={`font-bold text-meta px-2 py-0.5 rounded-full ${SOFT_ACCENT}`}>
                {highlightText(card.tag, keyword)}
              </span>
            )}
            <span className="font-bold text-body text-zinc-900 dark:text-zinc-100">
              {highlightText(card.title, keyword)}
            </span>
          </div>
          {card.brief && (
            <p className="text-body leading-reading text-muted m-0">
              {highlightText(card.brief, keyword)}
            </p>
          )}
        </button>

        <div className="flex flex-col items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onPin}
            aria-pressed={isPinned}
            className={`p-1.5 rounded-lg border transition ${
              isPinned
                ? `${SOLID_ACCENT} border-transparent shadow-sm`
                : 'border-zinc-200 dark:border-zinc-800 text-muted hover:text-brand-ochre dark:hover:text-brand-yellow hover:border-brand-yellow/40'
            }`}
            title={isPinned ? '取消釘選' : '釘選對照：切回逐字稿也看得到這一段'}
          >
            <Pin size={13} />
          </button>
          <button
            type="button"
            onClick={onToggle}
            aria-hidden="true"
            tabIndex={-1}
            className="p-1 text-muted hover:text-zinc-700 dark:hover:text-zinc-200 transition"
          >
            <ChevronDown size={14} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="px-3.5 pb-3.5 pl-9">
          <CardBullets content={card.content} keyword={keyword} />
        </div>
      )}
    </div>
  );
}

/** 搜尋框：頁面上的逐字稿與抽屜共用同一個關鍵字 */
function SearchField({ value, onChange, placeholder, count }: { value: string; onChange: (value: string) => void; placeholder: string; count: string }) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search size={16} aria-hidden="true" className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 ${MUTED}`} />
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={`h-11 w-full rounded-xl border border-zinc-200 bg-white pl-10 text-body placeholder:text-muted focus:border-brand-yellow dark:border-zinc-800 dark:bg-zinc-900 ${value ? 'pr-32' : 'pr-20'}`}
      />
      <span className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-meta tabular-nums ${MUTED} ${value ? 'right-12' : 'right-3.5'}`}>{count}</span>
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="清除搜尋" title="清除搜尋" className={`absolute right-0 top-0 inline-flex size-11 items-center justify-center hover:text-foreground ${MUTED}`}>
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
