'use client';

import { Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import type { EpisodeData, EpisodeHead } from '@/lib/markdown';
import { extractYouTubeId, formatDuration, parseDate, timeToSeconds, weekdayOf } from '@/lib/format';
import { LAST_OPENED_KEY, readStoredBoolean, useHydrated, writeStoredBoolean, writeStoredString } from '@/lib/client-state';
import { scrollBehavior } from '@/lib/motion';
import { useStickyTabs } from '@/lib/use-sticky-tabs';
import EpisodeThumb, { MISSING_THUMB_WIDTH } from './EpisodeThumb';
import { MUTED, OUTLINE_BUTTON, PageTop, TAB_ROW, tabClass, TAG, Words } from './PageParts';
import TextMode from './TextMode';
import TranscriptMode, { type VideoState } from './TranscriptMode';

const CardMode = dynamic(() => import('./CardMode'), {
  ssr: false,
  loading: () => <div className={`flex h-[500px] items-center justify-center ${MUTED}`}>載入中...</div>,
});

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
  { view: 'cards', label: '圖卡' },
] as const;

type View = (typeof VIEW_TABS)[number]['view'];

/**
 * 影片能不能看。建置時無從得知，而且之後可能重新公開，所以每次打開都看一次：
 * YouTube 對設成私人或下架的影片會回一張 120 寬的灰底圖。
 * 公開但不准在別的網站播的，要等播放器自己回報
 */
function useVideoState(videoId: string | null) {
  const [state, setState] = useState<VideoState>('ok');
  useEffect(() => {
    if (!videoId) return;
    const probe = new Image();
    probe.onload = () => {
      if (probe.naturalWidth <= MISSING_THUMB_WIDTH) setState('hidden');
    };
    probe.src = `https://i.ytimg.com/vi_webp/${videoId}/mqdefault.webp`;
    return () => {
      probe.onload = null;
    };
  }, [videoId]);
  return [state, () => setState((now) => (now === 'ok' ? 'blocked' : now))] as const;
}

/** 頁首：畫面、日期、這一集的標題。標題跟首頁列表同一套規則 */
function EpisodeTop({ episode, head, videoHidden, hideImageOnPhone }: { episode: EpisodeData; head: EpisodeHead; videoHidden: boolean; hideImageOnPhone: boolean }) {
  const [hasImage, setHasImage] = useState(false);
  const { year, month, day } = parseDate(episode.date);
  const weekday = weekdayOf(episode.date);
  const session = /-(\d+)$/.exec(episode.id)?.[1];
  const episodeLabel = episode.episodeLabel || (episode.episodeNumber ? `第 ${episode.episodeNumber} 回` : '');
  const duration = formatDuration(episode.durationMinutes);

  return (
    <PageTop
      imageClass={`max-md:-mt-8 ${hideImageOnPhone ? 'max-md:hidden' : ''}`}
      image={<EpisodeThumb episode={{ ...episode, thumbFile: head.thumbFile }} large eager shown={hasImage} onShown={setHasImage} className="size-full" />}
    >
      <p className={`flex min-h-[34px] flex-wrap items-center gap-x-3 text-meta ${MUTED}`}>
        {/* 沒有畫面時，月日已經寫在底圖上 */}
        <span className="sr-only">
          {year} 年 {month} 月 {day} 日
        </span>
        <span aria-hidden="true" className="contents">
          {hasImage || hideImageOnPhone ? (
            <>
              <span className={`font-mono text-item tracking-tight tabular-nums text-foreground md:text-section ${hasImage ? '' : 'md:hidden'}`}>
                {episode.date.replaceAll('-', '/')}
              </span>
              <span className={hasImage ? '' : 'md:hidden'}>週{weekday}</span>
              {!hasImage && <span className="max-md:hidden">{year} 年</span>}
            </>
          ) : (
            <span>{year} 年</span>
          )}
        </span>
        {episodeLabel && <span className={`font-bold whitespace-nowrap ${TAG}`}>{episodeLabel}</span>}
        {session && <span className="whitespace-nowrap">第 {session} 場</span>}
        {duration && <span className="whitespace-nowrap tabular-nums">{duration}</span>}
        {episode.guest && <span>來賓：{episode.guest}</span>}
      </p>
      <h1 className="mt-0.5 text-title">{head.headline.length > 0 ? <Words parts={head.headline} /> : episode.title}</h1>
      {head.subtitles.length > 0 && (
        <p className="mt-1 text-body break-keep text-zinc-700 dark:text-zinc-300">
          {head.subtitles.map((parts, index) => (
            <Fragment key={index}>
              {index > 0 && '、'}
              <span className="inline-block">
                <Words parts={parts} />
              </span>
            </Fragment>
          ))}
        </p>
      )}
      {episode.youtubeUrl && (
        // 看不到影片時換成一句話，高度一樣，畫面才不會跳
        <p className="mt-3 flex min-h-11 items-center">
          {videoHidden ? (
            <span className={`text-meta ${MUTED}`}>YouTube 上沒有公開這支影片</span>
          ) : (
            <a href={episode.youtubeUrl} target="_blank" rel="noopener noreferrer" className={OUTLINE_BUTTON}>
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-5 shrink-0 text-red-500">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
              </svg>
              YouTube 收聽
              {/* 用圖示不用「↗」字元：iOS 會把那個字元畫成 emoji */}
              <ArrowUpRight size={14} aria-hidden="true" className="shrink-0" />
            </a>
          )}
        </p>
      )}
    </PageTop>
  );
}

export default function EpisodeViewer({ episode, head }: { episode: EpisodeData; head: EpisodeHead }) {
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
  const [pickedView, setPickedView] = useState<View | null>(null);
  const viewType = pickedView ?? (anchoredSection ? 'lossless' : 'summary');
  // 逐字稿看過一次就不卸載，切去別的分頁只是藏起來：卸載會連 YouTube 播放器一起銷毀，播到一半的聲音就斷了
  const [transcriptVisited, setTranscriptVisited] = useState(false);
  const setViewType = (view: View) => {
    if (view === 'transcript') setTranscriptVisited(true);
    setPickedView(view);
  };

  const [videoState, markVideoBlocked] = useVideoState(extractYouTubeId(episode.youtubeUrl));
  const canPlay = !!episode.youtubeUrl && videoState === 'ok';

  // 分頁列凍結狀態：桌機固定在站頂下方；手機下滑收起、上滑浮現
  const tabsSentinelRef = useRef<HTMLDivElement>(null);
  const {
    stuck,
    mobileHidden,
    isScrolledPastTabs,
    scrollToTabsTop,
    suppressAndHideMobile,
    revealMobile,
  } = useStickyTabs(tabsSentinelRef);

  // 手動點分頁且目前已捲過分頁列時，切換後立刻拉回分頁列頂端（不影響點時間碼或外部錨點跳轉）
  const pendingScrollToTabsRef = useRef(false);
  const handleTabClick = (view: View) => {
    if (view === viewType) return;
    if (isScrolledPastTabs()) pendingScrollToTabsRef.current = true;
    setViewType(view);
  };
  useLayoutEffect(() => {
    if (!pendingScrollToTabsRef.current) return;
    pendingScrollToTabsRef.current = false;
    scrollToTabsTop();
  }, [viewType, scrollToTabsTop]);

  // 段落紀錄點時間碼 → 切到逐字稿：有影片就跳到那一秒開播，沒影片就捲到那一段。n 遞增，同一段連點也會再跳一次
  const [seekRequest, setSeekRequest] = useState<{ sec: number; section: number; n: number } | null>(null);
  const [returnRequest, setReturnRequest] = useState(0);
  const canJumpToTranscript = (episode.transcript?.length ?? 0) > 0;
  const jumpToTranscript = canJumpToTranscript
    ? (sec: number) => {
        suppressAndHideMobile();
        setViewType('transcript');
        const section = episode.cards.findIndex((card) => timeToSeconds(card.time ?? '') === sec);
        setSeekRequest(prev => ({ sec, section, n: (prev?.n ?? 0) + 1 }));
      }
    : undefined;

  const returnToTranscript = () => {
    suppressAndHideMobile();
    setViewType('transcript');
    setReturnRequest((n) => n + 1);
  };

  // 點目錄：切到段落紀錄、落在那一段，網址也換成那一段的，複製出去就能直接開到這裡。
  // 用 replaceState，連點好幾段也不會在返回鍵裡塞一串紀錄
  const [sectionRequest, setSectionRequest] = useState<{ section: number; n: number } | null>(null);
  const openSection = (section: number) => {
    suppressAndHideMobile();
    setViewType('lossless');
    setSectionRequest(prev => ({ section, n: (prev?.n ?? 0) + 1 }));
    window.history.replaceState(null, '', `#section-${section}`);
  };
  useEffect(() => {
    if (!sectionRequest) return;
    suppressAndHideMobile();
    document.getElementById(`section-${sectionRequest.section}`)?.scrollIntoView({ block: 'start' });
  }, [sectionRequest, suppressAndHideMobile]);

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
    suppressAndHideMobile();
    changeShowList(true);
    // 逐字稿可能剛從隱藏打開，等它畫出來再捲
    setTimeout(() => document.getElementById('transcript-lines')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }), 0);
  };

  useEffect(() => {
    if (!anchoredSection) return;
    suppressAndHideMobile();
    // 直接落點，不用滑的：從首頁點進來本來就等同開新頁，捲個五千像素只是拖時間
    document.getElementById(`section-${anchoredSection}`)?.scrollIntoView({ block: 'start' });
  }, [anchoredSection, suppressAndHideMobile]);

  // 首頁列表的「上次看的」
  useEffect(() => writeStoredString(LAST_OPENED_KEY, episode.id), [episode.id]);

  const mobileTabsRevealed = stuck && !mobileHidden;

  return (
    <div className="episode-viewer" data-mobile-tabs-revealed={mobileTabsRevealed ? 'true' : 'false'}>
      <EpisodeTop episode={episode} head={head} videoHidden={videoState === 'hidden'} hideImageOnPhone={viewType === 'transcript' && canPlay} />

      <div ref={tabsSentinelRef} aria-hidden="true" className="mt-4 h-0 md:mt-6" />
      <div
        data-episode-tabs=""
        data-stuck={stuck ? 'true' : 'false'}
        data-mobile-hidden={stuck && mobileHidden ? 'true' : 'false'}
        onFocus={revealMobile}
        className={`sticky top-(--header-h) z-[var(--z-substicky)] -mx-4 mb-(--space-300) px-4 sm:-mx-6 sm:px-6 max-lg:transition-[transform,opacity] max-lg:duration-200 max-lg:ease-out lg:translate-y-0 lg:opacity-100 lg:pointer-events-auto ${
          stuck
            ? 'bg-white/96 dark:bg-zinc-950/96 backdrop-blur-xl after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-zinc-200 dark:after:bg-zinc-800'
            : ''
        } ${
          stuck && mobileHidden
            ? 'max-lg:-translate-y-full max-lg:opacity-0 max-lg:pointer-events-none'
            : 'max-lg:translate-y-0 max-lg:opacity-100'
        }`}
      >
        <div className={`relative z-[1] ${TAB_ROW}`} role="group" aria-label="這一集的內容">
          {VIEW_TABS.map(({ view, label }) => (
            <button key={view} type="button" onClick={() => handleTabClick(view)} aria-pressed={viewType === view} className={tabClass(viewType === view)}>
              {label}
            </button>
          ))}

          {viewType === 'transcript' && canPlay && lineCount > 0 && (
            <button
              type="button"
              onClick={goToLines}
              aria-label={`捲到下方的完整逐字稿，共 ${lineCount} 句`}
              className="-mb-px ml-auto inline-flex min-h-12 cursor-pointer items-center gap-1.5 text-meta font-bold whitespace-nowrap text-brand-ochre transition-colors hover:text-foreground dark:text-brand-yellow dark:hover:text-foreground max-md:hidden"
            >
              <span className="tabular-nums">{lineCount} 句逐字稿</span>
              <ArrowDown size={16} aria-hidden="true" className="shrink-0" />
            </button>
          )}
        </div>
      </div>

      {transcriptVisited && (
        <TranscriptMode
          episode={episode}
          endSeconds={head.endSeconds}
          videoState={videoState}
          onVideoBlocked={markVideoBlocked}
          active={viewType === 'transcript'}
          onReturn={returnToTranscript}
          returnRequest={returnRequest}
          onProgrammaticScroll={suppressAndHideMobile}
          seekRequest={seekRequest}
          showList={showList}
          onShowListChange={changeShowList}
        />
      )}
      {viewType === 'cards' && (
        <CardMode
          episode={episode}
          head={head}
          canPlay={canPlay}
          videoHidden={videoState === 'hidden'}
          onSeekSection={jumpToTranscript}
        />
      )}
      {(viewType === 'summary' || viewType === 'lossless') && (
        <TextMode episode={episode} head={head} isLossless={viewType === 'lossless'} canPlay={canPlay} onSeekSection={jumpToTranscript} onOpenSection={openSection} />
      )}
    </div>
  );
}
