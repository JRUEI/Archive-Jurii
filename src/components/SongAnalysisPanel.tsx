'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { AnalysisBasis, AnalysisSource, SongAnalysisData } from '@/lib/song-analysis-types';
import styles from './SongAnalysisPanel.module.css';

interface YTPlayerInstance {
  getCurrentTime: () => number;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  playVideo: () => void;
  pauseVideo?: () => void;
  destroy: () => void;
}

const BASIS_LABEL: Record<AnalysisBasis, string> = {
  measured: '量測',
  source: '依來源',
  estimated: '推定',
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function formatMmSs(sec: number): string {
  const s = Math.max(0, Math.floor(sec + 1e-6));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function indexAt<T extends { start: number }>(items: T[], t: number): number {
  let i = -1;
  while (i + 1 < items.length && t >= items[i + 1].start - 0.001) i += 1;
  return i;
}

/** 前端重算 FNV-1a pointsHash，對不上或非完整音檔量測結果就不畫能量曲線 */
function computeEnergyPointsHash(points: [number, number, number?][]): string {
  const text = points.map((p) => `${Math.floor(p[0] * 100 + 0.5)},${Math.floor(p[1] * 10 + 0.5)}`).join(';');
  let x = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    x = Math.imul(x ^ text.charCodeAt(i), 0x01000193) >>> 0;
  }
  return x.toString(16).padStart(8, '0');
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeApi(): Promise<void> {
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve, reject) => {
    if (window.YT?.Player) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => reject(new Error('timeout')), 12000);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      window.clearTimeout(timer);
      resolve();
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('load'));
    };
    document.head.appendChild(script);
  });
  ytApiPromise.catch(() => {
    ytApiPromise = null;
  });
  return ytApiPromise;
}

function SourceLine({ title, source }: { title: string; source: AnalysisSource }) {
  return (
    <p>
      <strong>{title}：</strong>
      {source.url ? (
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          {source.label}
        </a>
      ) : (
        source.label
      )}
      {source.note ? `。${source.note}` : ''}
    </p>
  );
}

interface SongAnalysisPanelProps {
  data: SongAnalysisData;
  songTitle: string;
  active: boolean;
}

export default function SongAnalysisPanel({ data, songTitle, active }: SongAnalysisPanelProps) {
  const { videoId, durationSec, sections, chords, analysis, privateLyrics } = data;
  // 前端再驗證一次 pointsHash 與完整性，確保只渲染未經手改的實測能量曲線
  const energy = useMemo(() => {
    const e = analysis?.energy;
    if (!e || !e.source || !Array.isArray(e.points) || e.points.length < 2) return null;
    if (e.source.tool !== 'analyze_audio.py' || e.source.coverage !== 'full' || !e.source.file || !(e.source.durationSec > 0)) {
      return null;
    }
    if (computeEnergyPointsHash(e.points) !== e.source.pointsHash) return null;
    return e;
  }, [analysis]);

  // 播放模式：預設 poster，點「播放 YouTube MV」才載入 IFrame API；亦可切「模擬時間軸」
  const [playerMode, setPlayerMode] = useState<'poster' | 'youtube' | 'sim'>('poster');
  const [playing, setPlaying] = useState(false);
  const [playerTime, setPlayerTime] = useState(0);
  const [offset, setOffset] = useState(data.offsetSec ?? 0);
  const [playerNote, setPlayerNote] = useState('');
  const [thumbFailed, setThumbFailed] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  // 歌詞檢視控制（僅私密歌詞存在時顯示）
  const [lyricLang, setLyricLang] = useState<'bi' | 'jp' | 'zh'>('bi');
  const [lyricLarge, setLyricLarge] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);

  const playerTimeRef = useRef(0);
  const offsetRef = useRef(offset);
  const playingRef = useRef(false);
  const modeRef = useRef<'poster' | 'youtube' | 'sim'>('poster');
  const lastTickRef = useRef(0);
  const ytRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef(false);
  const ytHoldRef = useRef<{ t: number; until: number } | null>(null);
  const ytSlotRef = useRef<HTMLDivElement | null>(null);
  const ribbonRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const lyricLineRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastAutoScrolledLyricRef = useRef(-1);
  const lastAutoScrolledChordRef = useRef(-1);

  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  useEffect(() => {
    modeRef.current = playerMode;
  }, [playerMode]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  const [prevActive, setPrevActive] = useState(active);
  if (prevActive !== active) {
    setPrevActive(active);
    if (!active && playing) {
      setPlaying(false);
    }
  }

  // 統一暫停外部播放器（切換分頁、隱藏分頁或卸載時呼叫）
  const pauseYouTube = useCallback(() => {
    if (ytRef.current && ytReadyRef.current) {
      try {
        ytRef.current.pauseVideo?.();
      } catch {
        // ignore player teardown errors
      }
    }
  }, []);

  useEffect(() => {
    if (!active) {
      playingRef.current = false;
      pauseYouTube();
    }
  }, [active, pauseYouTube]);

  useEffect(() => {
    const onHide = () => {
      if (document.hidden) {
        playingRef.current = false;
        setPlaying(false);
        pauseYouTube();
      }
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      if (ytRef.current) {
        try {
          ytRef.current.destroy();
        } catch {
          // ignore
        }
        ytRef.current = null;
        ytReadyRef.current = false;
      }
    };
  }, [pauseYouTube]);

  // 時間軸迴圈（模擬時間軸與 YouTube 同步輪詢共用 requestAnimationFrame）
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    lastTickRef.current = performance.now();

    const step = (now: number) => {
      if (!playingRef.current) return;
      if (modeRef.current === 'youtube' && ytRef.current && ytReadyRef.current) {
        const raw = ytRef.current.getCurrentTime();
        if (ytHoldRef.current && (now > ytHoldRef.current.until || (raw > ytHoldRef.current.t - 0.1 && raw < ytHoldRef.current.t + 1.8))) {
          ytHoldRef.current = null;
        }
        if (!ytHoldRef.current && Number.isFinite(raw)) {
          playerTimeRef.current = clamp(raw, 0, durationSec);
          setPlayerTime(playerTimeRef.current);
        }
      } else {
        const dt = Math.min(0.25, Math.max(0, (now - lastTickRef.current) / 1000));
        lastTickRef.current = now;
        const next = clamp(playerTimeRef.current + dt, 0, durationSec);
        playerTimeRef.current = next;
        setPlayerTime(next);
        if (next >= durationSec) {
          playingRef.current = false;
          setPlaying(false);
          return;
        }
      }
      raf = window.requestAnimationFrame(step);
    };

    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [playing, durationSec]);

  // 載入 YouTube IFrame API（點擊才啟動）
  const startYouTube = useCallback(
    (startAtSec?: number) => {
      const target = startAtSec !== undefined ? clamp(startAtSec, 0, durationSec) : playerTimeRef.current;
      playerTimeRef.current = target;
      setPlayerTime(target);
      setPlayerNote('');
      setPlayerMode('youtube');
      modeRef.current = 'youtube';

      loadYouTubeIframeApi()
        .then(() => {
          const slot = ytSlotRef.current;
          if (!slot || modeRef.current !== 'youtube') return;
          if (ytRef.current) {
            try {
              ytRef.current.destroy();
            } catch {
              // ignore
            }
          }
          slot.replaceChildren();
          const mountId = `sa-yt-player-${videoId}`;
          const mountNode = document.createElement('div');
          mountNode.id = mountId;
          slot.appendChild(mountNode);
          ytReadyRef.current = false;
          ytRef.current = new window.YT!.Player(mountId, {
            videoId,
            playerVars: { playsinline: 1, rel: 0, autoplay: 1, start: Math.floor(target) },
            events: {
              onReady: () => {
                ytReadyRef.current = true;
                if (target % 1 > 0.05) {
                  ytHoldRef.current = { t: target, until: performance.now() + 2200 };
                  ytRef.current?.seekTo(target, true);
                }
              },
              onStateChange: (e) => {
                if (e.data === 1) {
                  setPlayerNote('');
                  playingRef.current = true;
                  setPlaying(true);
                } else if (e.data === 2 || e.data === 0) {
                  playingRef.current = false;
                  setPlaying(false);
                }
              },
              onError: () => {
                playingRef.current = false;
                setPlaying(false);
                setPlayerNote('YouTube 內嵌播放器無法在此環境播放，可改用「模擬時間軸」或點擊「YouTube 原片」觀看。');
              },
            },
          }) as YTPlayerInstance;
        })
        .catch(() => {
          setPlayerMode('sim');
          modeRef.current = 'sim';
          setPlayerNote('YouTube 播放器載入失敗，已自動切為模擬時間軸。');
        });
    },
    [durationSec, videoId],
  );

  // 切換至模擬時間軸
  const switchToSim = useCallback((autoPlay = false) => {
    if (ytRef.current) {
      try {
        ytRef.current.destroy();
      } catch {
        // ignore
      }
      ytRef.current = null;
      ytReadyRef.current = false;
    }
    setPlayerNote('');
    setPlayerMode('sim');
    modeRef.current = 'sim';
    if (autoPlay) {
      if (playerTimeRef.current >= durationSec - 0.1) {
        playerTimeRef.current = 0;
        setPlayerTime(0);
      }
      lastTickRef.current = performance.now();
      playingRef.current = true;
      setPlaying(true);
    } else {
      playingRef.current = false;
      setPlaying(false);
    }
  }, [durationSec]);

  /**
   * 精準跳轉至指定「歌曲時間」targetSongTime：
   * 因為顯示與對齊用 songTime = playerTime + offset，
   * 跳轉時反推 playerTime = clamp(targetSongTime - offset, 0, durationSec)，
   * 確保校正 offset 後點段落、和弦、歌詞永遠停在正確那一句。
   */
  const seekToSongTime = useCallback(
    (targetSongTime: number) => {
      const nextPlayerTime = clamp(targetSongTime - offsetRef.current, 0, durationSec);
      playerTimeRef.current = nextPlayerTime;
      lastTickRef.current = performance.now();
      setPlayerTime(nextPlayerTime);

      if (modeRef.current === 'youtube' && ytRef.current && ytReadyRef.current) {
        ytHoldRef.current = { t: nextPlayerTime, until: performance.now() + 2200 };
        ytRef.current.seekTo(nextPlayerTime, true);
      }
    },
    [durationSec],
  );

  const togglePlay = useCallback(() => {
    if (modeRef.current === 'youtube' && ytRef.current && ytReadyRef.current) {
      if (playingRef.current) {
        ytRef.current.pauseVideo?.();
      } else {
        ytRef.current.playVideo();
      }
      return;
    }
    if (modeRef.current === 'poster') {
      switchToSim(true);
      return;
    }
    if (playingRef.current) {
      playingRef.current = false;
      setPlaying(false);
    } else {
      if (playerTimeRef.current >= durationSec - 0.1) {
        playerTimeRef.current = 0;
        setPlayerTime(0);
      }
      lastTickRef.current = performance.now();
      playingRef.current = true;
      setPlaying(true);
    }
  }, [durationSec, switchToSim]);

  const nudgeOffset = useCallback((delta: number) => {
    setOffset((prev) => {
      const next = Math.round((prev + delta) * 10) / 10;
      offsetRef.current = next;
      return next;
    });
  }, []);

  // 當前「歌曲時間」與各區塊對應索引
  const songTime = clamp(playerTime + offset, 0, durationSec);

  const activeSecIdx = useMemo(() => {
    if (!sections?.items.length) return -1;
    const i = indexAt(sections.items, songTime);
    if (i < 0) return 0;
    return songTime <= sections.items[i].end + 0.02 ? i : -1;
  }, [sections, songTime]);

  const activeChordIdx = useMemo(() => {
    if (!chords?.items.length) return -1;
    const i = indexAt(chords.items, songTime);
    return i < 0 ? 0 : i;
  }, [chords, songTime]);

  const activeLyricIdx = useMemo(() => {
    if (!privateLyrics?.lines.length) return -1;
    return indexAt(privateLyrics.lines, songTime);
  }, [privateLyrics, songTime]);

  // 計算小節與 4 拍節拍燈
  const barAndBeat = useMemo(() => {
    if (!chords) return { bar: 0, beat: -1 };
    const beatSec = 60 / chords.bpm;
    const n = Math.floor((songTime - chords.pickupSec) / beatSec);
    if (n < 0) return { bar: 0, beat: -1 };
    const bar = Math.floor(n / chords.beatsPerBar) + 1;
    const beat = playing ? n % chords.beatsPerBar : -1;
    return { bar: chords.totalBars ? Math.min(chords.totalBars, bar) : bar, beat };
  }, [chords, songTime, playing]);

  // 和弦捲軸自動置中（焦點不在捲軸內時）
  useEffect(() => {
    if (!chords || activeChordIdx < 0 || activeChordIdx === lastAutoScrolledChordRef.current) return;
    lastAutoScrolledChordRef.current = activeChordIdx;
    const ribbon = ribbonRef.current;
    const pill = pillRefs.current[activeChordIdx];
    if (!ribbon || !pill) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ribbon.scrollTo({
      left: Math.max(0, pill.offsetLeft - ribbon.clientWidth / 2 + pill.offsetWidth / 2),
      behavior: reduced ? 'auto' : 'smooth',
    });
  }, [chords, activeChordIdx]);

  // 同步歌詞容器內自動捲動（絕不捲動整頁）
  useEffect(() => {
    if (!privateLyrics || !autoScroll || activeLyricIdx < 0 || activeLyricIdx === lastAutoScrolledLyricRef.current) return;
    lastAutoScrolledLyricRef.current = activeLyricIdx;
    const box = lyricsScrollRef.current;
    const line = lyricLineRefs.current[activeLyricIdx];
    if (!box || !line) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({
      top: Math.max(0, line.offsetTop - box.offsetTop - box.clientHeight * 0.32),
      behavior: reduced ? 'auto' : 'smooth',
    });
  }, [privateLyrics, autoScroll, activeLyricIdx]);

  // 曲式刻度
  const ticks = useMemo(() => {
    const step = [15, 30, 60, 120].find((x) => durationSec / x <= 5) ?? 60;
    const list: number[] = [];
    for (let t = 0; t < durationSec - step * 0.35; t += step) list.push(t);
    list.push(durationSec);
    return list;
  }, [durationSec]);

  // 能量曲線 SVG path（僅在通過驗證且存在完整實測能量時產生）
  const energyPaths = useMemo(() => {
    if (!energy) return null;
    const W = 1000;
    const H = 100;
    const pts = energy.points.map(([t, v]) => `${((t / durationSec) * W).toFixed(2)} ${(H - v * 0.94).toFixed(2)}`);
    const x0 = pts[0].split(' ')[0];
    const x1 = pts[pts.length - 1].split(' ')[0];
    return {
      area: `M${x0} ${H}L${pts.join('L')}L${x1} ${H}Z`,
      line: `M${pts.join('L')}`,
    };
  }, [energy, durationSec]);

  const handleMapClick = (e: MouseEvent<HTMLDivElement>) => {
    const blk = (e.target as HTMLElement).closest<HTMLElement>('[data-sec-start]');
    if (blk) {
      seekToSongTime(Number(blk.dataset.secStart));
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    seekToSongTime(clamp((e.clientX - r.left) / r.width, 0, 1) * durationSec);
  };

  const handleMapKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const map: Record<string, number> = {
      ArrowRight: songTime + 5,
      ArrowUp: songTime + 5,
      ArrowLeft: songTime - 5,
      ArrowDown: songTime - 5,
      PageUp: songTime + 15,
      PageDown: songTime - 15,
      Home: 0,
      End: durationSec - 0.1,
    };
    if (map[e.key] === undefined) return;
    e.preventDefault();
    seekToSongTime(clamp(map[e.key], 0, durationSec));
  };

  const handleRibbonKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!chords) return;
    const cur = pillRefs.current.findIndex((el) => el === document.activeElement);
    if (cur < 0) return;
    const nextMap: Record<string, number> = {
      ArrowRight: cur + 1,
      ArrowLeft: cur - 1,
      Home: 0,
      End: chords.items.length - 1,
    };
    if (nextMap[e.key] === undefined) return;
    e.preventDefault();
    const targetIdx = clamp(nextMap[e.key], 0, chords.items.length - 1);
    pillRefs.current[targetIdx]?.focus();
  };

  const curSec = sections && activeSecIdx >= 0 ? sections.items[activeSecIdx] : null;
  const curChord = chords && activeChordIdx >= 0 ? chords.items[activeChordIdx] : null;
  const prevChord = chords && activeChordIdx > 0 ? chords.items[activeChordIdx - 1] : null;
  const nextChord = chords && activeChordIdx >= 0 && activeChordIdx + 1 < chords.items.length ? chords.items[activeChordIdx + 1] : null;

  const bpmDisplay = chords
    ? `${Math.round(chords.bpm)} BPM（${BASIS_LABEL[chords.bpmBasis]}）`
    : analysis?.tempo?.bpm
      ? `約 ${Math.round(analysis.tempo.bpm)} BPM（${BASIS_LABEL[analysis.tempo.basis]}${analysis.tempo.status === 'clear' ? '' : '，不確定'}）`
      : null;

  const keyDisplay = chords?.key && chords.keyBasis
    ? `${chords.key}（${BASIS_LABEL[chords.keyBasis]}）`
    : analysis?.key?.key && analysis.key.status === 'clear'
      ? `${analysis.key.key}（${BASIS_LABEL[analysis.key.basis]}）`
      : null;

  const offsetText = offset === 0 ? '校正 0.0s' : `校正 ${offset > 0 ? '+' : '−'}${Math.abs(offset).toFixed(1)}s`;

  const gridClass = privateLyrics
    ? styles.gridWithLyrics
    : chords
      ? styles.gridPublic
      : styles.gridSingle;

  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;

  return (
    <div className={styles.wrap} data-testid="song-analysis-panel">
      {/* 精簡來源提示列 */}
      <div className={styles.sourceBar}>
        <div className={styles.sourceRow}>
          <span className={styles.sourceSummaryDesktop}>
            {energy
              ? privateLyrics
                ? '本機完整賞析模式（含字幕時間軸同步）；能量曲線由完整音檔實測，所有數值均附來源。'
                : '能量曲線由完整音檔實測（analyze_audio.py），曲式與和弦均附可追溯來源。'
              : privateLyrics
                ? '本機完整賞析模式（含字幕時間軸同步）；所有分析數值均附來源，無完整音檔不畫能量曲線。'
                : '僅呈現有實測或可追溯來源之曲式與和弦資料；未提供完整音檔時不畫能量曲線。'}
          </span>
          <span className={styles.sourceSummaryMobile}>
            {energy
              ? privateLyrics
                ? '本機完整賞析・能量曲線實測'
                : '實測能量・曲式與和弦分析'
              : privateLyrics
                ? '本機完整賞析・無完整音檔不畫曲線'
                : '實測曲式與和弦・無音檔不畫曲線'}
          </span>
          <button
            type="button"
            className={styles.sourceToggle}
            aria-expanded={sourcesOpen}
            aria-controls="sa-source-details"
            onClick={() => setSourcesOpen((v) => !v)}
          >
            {sourcesOpen ? '收起詳細來源 ▴' : '詳細來源 ▾'}
          </button>
        </div>

        {sourcesOpen && (
          <div id="sa-source-details" className={styles.sourceDetails}>
            {analysis?.source && <SourceLine title="BPM 與調性" source={analysis.source} />}
            {analysis?.tempo?.reason && (
              <p>
                <strong>速度依據：</strong>
                {analysis.tempo.bpm ? `${analysis.tempo.bpm} BPM` : '不確定'}（{analysis.tempo.reason}）
              </p>
            )}
            {analysis?.key?.reason && (
              <p>
                <strong>調性依據：</strong>
                {analysis.key.key ?? '不確定'}（{analysis.key.reason}）
              </p>
            )}
            {energy ? (
              <p>
                <strong>能量曲線：</strong>
                完整音檔實測（<code>analyze_audio.py</code>，{energy.source.file}，全長 {formatMmSs(energy.source.durationSec)}
                {typeof energy.source.offsetSec === 'number' && energy.source.offsetSec !== 0
                  ? `，對齊 MV 偏移 ${energy.source.offsetSec > 0 ? '+' : '−'}${Math.abs(energy.source.offsetSec).toFixed(1)}s`
                  : ''}
                ）。{energy.source.method}；{energy.source.normalization}。
              </p>
            ) : (
              <p>
                <strong>能量曲線（未顯示）：</strong>
                {analysis?.energyOmittedBecause ?? '未提供完整音檔，依規則不繪製能量曲線。'}
              </p>
            )}
            {sections && <SourceLine title={`曲式段落（${BASIS_LABEL[sections.basis]}）`} source={sections.source} />}
            {chords && <SourceLine title="和弦時間軸" source={chords.source} />}
            {privateLyrics && (
              <>
                <SourceLine title="日文歌詞時間軸（僅本機）" source={privateLyrics.jaSource} />
                {privateLyrics.zhSource && <SourceLine title="中文翻譯（僅本機）" source={privateLyrics.zhSource} />}
              </>
            )}
          </div>
        )}
      </div>

      {/* 主體區 */}
      <div className={gridClass}>
        {/* 1. 播放器＋控制列 */}
        <div className={styles.areaPlayer}>
          <div className={styles.playerBox}>
            <div className={styles.videoStage}>
              <div ref={ytSlotRef} hidden={playerMode !== 'youtube'} />

              {playerMode !== 'youtube' && (
                <>
                  <div className={styles.thumbFallback}>
                    <span className={styles.thumbFallbackTitle}>{songTitle}</span>
                    <span className={styles.thumbFallbackSub}>
                      {playerMode === 'sim' ? `模擬時間軸（${formatMmSs(durationSec)}）` : `MV 封面（${formatMmSs(durationSec)}）`}
                    </span>
                  </div>
                  {!thumbFailed && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`}
                      alt={`${songTitle} MV 封面`}
                      className={styles.posterImg}
                      onError={() => setThumbFailed(true)}
                    />
                  )}
                  <div className={styles.videoTopHud}>
                    <span className={`${styles.hudTag} ${styles.mono}`}>
                      {curSec ? `${curSec.label}・${formatMmSs(songTime)}` : formatMmSs(songTime)}
                    </span>
                    <span className={`${styles.hudTag} ${styles.hudTagAccent}`}>
                      {playerMode === 'sim' ? (playing ? '模擬播放中' : '模擬時間軸') : '點擊載入 MV'}
                    </span>
                  </div>
                  <div className={styles.posterOverlay}>
                    <button
                      type="button"
                      className={styles.posterBtnPrimary}
                      onClick={() => startYouTube()}
                    >
                      ▶ 播放 YouTube MV
                    </button>
                    <button
                      type="button"
                      className={styles.posterBtnSecondary}
                      onClick={() => (playerMode === 'sim' ? togglePlay() : switchToSim(true))}
                    >
                      {playerMode === 'sim' && playing ? '⏸ 暫停模擬' : '▶ 模擬時間軸'}
                    </button>
                  </div>
                </>
              )}
            </div>

            {playerNote && (
              <p className={styles.playerStatusNote} role="status">
                {playerNote}
              </p>
            )}

            <div className={styles.playerControls}>
              <div className={styles.scrubRow}>
                <button
                  type="button"
                  className={styles.playBtn}
                  onClick={togglePlay}
                  aria-label={playing ? '暫停播放' : '開始播放'}
                  data-testid="sa-play-toggle"
                >
                  {playing ? '⏸ 暫停' : '▶ 播放'}
                </button>
                <label className="sr-only" htmlFor="sa-scrubber">
                  播放進度（秒）
                </label>
                <input
                  id="sa-scrubber"
                  type="range"
                  className={styles.scrubber}
                  min={0}
                  max={durationSec}
                  step={0.1}
                  value={Number(playerTime.toFixed(1))}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    playerTimeRef.current = v;
                    lastTickRef.current = performance.now();
                    setPlayerTime(v);
                    if (modeRef.current === 'youtube' && ytRef.current && ytReadyRef.current) {
                      ytHoldRef.current = { t: v, until: performance.now() + 2000 };
                      ytRef.current.seekTo(v, true);
                    }
                  }}
                />
                <span className={`${styles.timeReadout} ${styles.mono}`} data-testid="sa-time-readout">
                  {formatMmSs(songTime)} / {formatMmSs(durationSec)}
                </span>
              </div>

              <div className={styles.metaCalibRow}>
                <div className={styles.factsRow}>
                  {bpmDisplay && <span><b>{bpmDisplay}</b></span>}
                  {keyDisplay && <span><b>{keyDisplay}</b></span>}
                  <a href={watchUrl} target="_blank" rel="noopener noreferrer" className={styles.goldLink}>
                    YouTube ↗
                  </a>
                </div>

                <div className={styles.modeCalibGroup} role="group" aria-label="播放模式與同步校正">
                  <button
                    type="button"
                    className={styles.ctrlBtn}
                    aria-pressed={playerMode === 'sim'}
                    onClick={() => (playerMode === 'sim' ? startYouTube() : switchToSim(false))}
                  >
                    {playerMode === 'sim' ? '切回 YouTube' : '模擬時間軸'}
                  </button>
                  <button
                    type="button"
                    className={`${styles.ctrlBtn} ${styles.mono}`}
                    aria-label="時間軸延後 0.2 秒"
                    data-testid="sa-offset-minus"
                    onClick={() => nudgeOffset(-0.2)}
                  >
                    −0.2s
                  </button>
                  <button
                    type="button"
                    className={`${styles.offsetOut} ${styles.mono}`}
                    title="點擊歸零校正"
                    data-testid="sa-offset-readout"
                    onClick={() => {
                      offsetRef.current = 0;
                      setOffset(0);
                    }}
                  >
                    {offsetText}
                  </button>
                  <button
                    type="button"
                    className={`${styles.ctrlBtn} ${styles.mono}`}
                    aria-label="時間軸提早 0.2 秒"
                    data-testid="sa-offset-plus"
                    onClick={() => nudgeOffset(0.2)}
                  >
                    +0.2s
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. 曲式架構（段落色塊；僅有實測完整音檔才畫能量曲線） */}
        {(sections || energy) && (
          <section className={`${styles.areaStructure} ${styles.panel}`} aria-label="曲式架構與段落跳轉">
            <div className={styles.panelHead}>
              <h3 className={styles.panelTitle}>{sections && energy ? '曲式與實測能量' : energy ? '實測能量' : '曲式架構'}</h3>
              {curSec && (
                <span className={styles.panelSub} data-testid="sa-current-section">
                  目前段落：{curSec.label}（{curSec.name ?? curSec.label}・{formatMmSs(curSec.start)}–{formatMmSs(curSec.end)}）
                </span>
              )}
            </div>

            <div
              className={styles.map}
              role="slider"
              tabIndex={0}
              aria-label="歌曲段落時間軸"
              aria-valuemin={0}
              aria-valuemax={Math.round(durationSec)}
              aria-valuenow={Math.round(songTime)}
              onClick={handleMapClick}
              onKeyDown={handleMapKeyDown}
            >
              {sections && (
                <div className={styles.blocks} aria-hidden="true">
                  {sections.items.map((sec, idx) => (
                    <div
                      key={`${sec.label}-${sec.start}`}
                      className={`${styles.block} ${idx === activeSecIdx ? styles.blockOn : ''}`}
                      data-kind={sec.kind ?? ''}
                      data-sec-start={sec.start}
                      title={`${sec.name ?? sec.label} ${formatMmSs(sec.start)}–${formatMmSs(sec.end)}`}
                      style={{
                        left: `${(sec.start / durationSec) * 100}%`,
                        width: `${((sec.end - sec.start) / durationSec) * 100}%`,
                      }}
                    >
                      <span>{sec.label}</span>
                    </div>
                  ))}
                </div>
              )}

              {energyPaths && (
                <svg
                  className={styles.energySvg}
                  viewBox="0 0 1000 100"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label="完整音檔實測能量曲線，點擊可跳轉至對應時間"
                  data-testid="sa-energy-svg"
                >
                  <path className={styles.energyMid} d="M0 53H1000" />
                  <path className={styles.energyArea} d={energyPaths.area} />
                  <path className={styles.energyLine} d={energyPaths.line} data-testid="sa-energy-line" />
                </svg>
              )}

              <div className={styles.playhead} style={{ left: `${(songTime / durationSec) * 100}%` }} aria-hidden="true" />

              <div className={`${styles.ticks} ${styles.mono}`} aria-hidden="true">
                {ticks.map((t) => (
                  <span key={t} style={{ left: `${(t / durationSec) * 100}%` }}>
                    {formatMmSs(t)}
                  </span>
                ))}
              </div>
            </div>

            {sections && (
              <div className={styles.sectionButtons} role="group" aria-label="跳轉至指定段落">
                {sections.items.map((sec, idx) => (
                  <button
                    key={`${sec.label}-${sec.start}`}
                    type="button"
                    className={`${styles.secBtn} ${idx === activeSecIdx ? styles.secBtnOn : ''}`}
                    aria-current={idx === activeSecIdx ? 'true' : undefined}
                    data-testid={`sa-sec-btn-${idx}`}
                    onClick={() => seekToSongTime(sec.start)}
                  >
                    <b>{sec.label}</b>
                    <span className={`${styles.secBtnTime} ${styles.mono}`}>{formatMmSs(sec.start)}</span>
                  </button>
                ))}
              </div>
            )}

            {energy ? (
              <p className={styles.energyOmittedNote}>
                實測能量曲線（完整音檔相對振幅 0–100，偏移{' '}
                {typeof energy.source.offsetSec === 'number'
                  ? `${energy.source.offsetSec >= 0 ? '+' : '−'}${Math.abs(energy.source.offsetSec).toFixed(1)}s`
                  : '0.0s'}{' '}
                對齊 MV；點擊曲線或段落色塊即可跳轉）。
              </p>
            ) : (
              <p className={styles.energyOmittedNote}>
                {analysis?.energyOmittedBecause ?? '未提供完整音檔，依規則不繪製能量曲線。'}
              </p>
            )}
          </section>
        )}

        {/* 3. 和弦雷達（深色高對比面板；無和弦資料時整塊隱藏） */}
        {chords && (
          <section className={`${styles.areaRadar} ${styles.radar}`} aria-label="和弦雷達" data-testid="sa-chord-radar">
            <div className={styles.radarHead}>
              <h3 className={styles.radarTitle}>和弦雷達</h3>
              <span className={`${styles.radarWhere} ${styles.mono}`}>
                {barAndBeat.bar > 0
                  ? `第 ${barAndBeat.bar}${chords.totalBars ? ` / ${chords.totalBars}` : ''} 小節・${Math.round(chords.bpm)} BPM`
                  : `${Math.round(chords.bpm)} BPM`}
              </span>
              <div className={styles.lamps} aria-label={`${chords.beatsPerBar} 拍節拍指示`}>
                {Array.from({ length: chords.beatsPerBar }, (_, k) => (
                  <i key={k} className={`${styles.lamp} ${barAndBeat.beat === k ? styles.lampOn : ''}`} data-beat-on={barAndBeat.beat === k ? 'true' : 'false'}>
                    {k + 1}
                  </i>
                ))}
              </div>
            </div>

            <div className={styles.trio}>
              <div className={styles.cell}>
                <span className={styles.cellLab}>前一個</span>
                <b className={styles.cellChord}>{prevChord ? prevChord.chord : '—'}</b>
                <span className={`${styles.cellDeg} ${styles.mono}`}>{prevChord?.degree ?? ''}</span>
              </div>
              <div className={`${styles.cell} ${styles.cellNow}`}>
                <span className={styles.cellLab}>當前和弦</span>
                <b className={styles.cellChord} data-testid="sa-chord-now">{curChord ? curChord.chord : '—'}</b>
                <span className={`${styles.cellDeg} ${styles.mono}`}>{curChord?.degree ?? ''}</span>
              </div>
              <div className={styles.cell}>
                <span className={styles.cellLab}>下一個</span>
                <b className={styles.cellChord}>{nextChord ? nextChord.chord : 'END'}</b>
                <span className={`${styles.cellDeg} ${styles.mono}`}>{nextChord?.degree ?? ''}</span>
              </div>
            </div>

            {curChord?.note && <p className={styles.chordNote}>{curChord.note}</p>}

            <p className={styles.ribbonHint}>和弦時間軸（點擊或用方向鍵左右移動＋Enter 跳轉）：</p>
            <div
              ref={ribbonRef}
              className={styles.ribbon}
              role="group"
              aria-label="和弦時間軸捲軸"
              onKeyDown={handleRibbonKeyDown}
            >
              {chords.items.map((c, idx) => (
                <button
                  key={`${c.bar}-${c.beat}-${idx}`}
                  ref={(el) => {
                    pillRefs.current[idx] = el;
                  }}
                  type="button"
                  className={`${styles.pill} ${idx === activeChordIdx ? styles.pillOn : ''}`}
                  tabIndex={idx === Math.max(0, activeChordIdx) ? 0 : -1}
                  aria-label={`第 ${c.bar} 小節 ${c.chord}，${formatMmSs(c.start)}`}
                  data-chord-active={idx === activeChordIdx ? 'true' : 'false'}
                  onClick={() => seekToSongTime(c.start)}
                >
                  <span className={`${styles.pillBar} ${styles.mono}`}>m.{c.bar}</span>
                  <span className={styles.pillChord}>{c.chord}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 4. 逐句中日雙語同步歌詞（僅本機／私人模式 ENABLE_PRIVATE_LYRICS=1 載入顯示） */}
        {privateLyrics && (
          <section
            className={`${styles.areaLyrics} ${styles.lyricsPanel}`}
            data-lang={lyricLang}
            data-large={String(lyricLarge)}
            data-testid="sa-lyrics-panel"
            aria-label="同步歌詞"
          >
            <div className={styles.lyricsTop}>
              <div className={styles.lyricsHeadRow}>
                <h3 className={styles.panelTitle}>同步歌詞</h3>
                <span className={styles.panelSub}>點擊任一句跳轉（本機私人模式）</span>
              </div>
              <div className={styles.lyricsControls}>
                <div className={styles.segGroup} role="group" aria-label="歌詞語言顯示">
                  {([
                    ['bi', '雙語'],
                    ['jp', '日文'],
                    ['zh', '中文'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={styles.segBtn}
                      aria-pressed={lyricLang === key}
                      data-testid={`sa-lang-${key}`}
                      onClick={() => setLyricLang(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={styles.ctrlBtn}
                  aria-pressed={lyricLarge}
                  data-testid="sa-lyrics-large"
                  onClick={() => setLyricLarge((v) => !v)}
                >
                  大字
                </button>
                <button
                  type="button"
                  className={styles.ctrlBtn}
                  aria-pressed={autoScroll}
                  data-testid="sa-lyrics-autoscroll"
                  onClick={() => setAutoScroll((v) => !v)}
                >
                  {autoScroll ? '自動捲動：開' : '自動捲動：關'}
                </button>
              </div>
            </div>

            <div ref={lyricsScrollRef} className={styles.lyricsScroll} tabIndex={0} aria-label="逐句時間軸歌詞列表">
              {privateLyrics.lines.map((line, idx) => {
                const showDivider = idx === 0 || privateLyrics.lines[idx - 1].sec !== line.sec;
                const isActive = idx === activeLyricIdx;
                return (
                  <div key={`${line.start}-${idx}`}>
                    {showDivider && <div className={styles.lyricSecDiv}>{line.sec}</div>}
                    <button
                      ref={(el) => {
                        lyricLineRefs.current[idx] = el;
                      }}
                      type="button"
                      className={`${styles.lyricLine} ${isActive ? styles.lyricLineActive : ''}`}
                      aria-current={isActive ? 'true' : undefined}
                      data-lyric-idx={idx}
                      data-lyric-start={line.start}
                      data-lyric-active={isActive ? 'true' : 'false'}
                      onClick={() => seekToSongTime(line.start)}
                    >
                      <span className={`${styles.lyricTime} ${styles.mono}`}>{formatMmSs(line.start)}</span>
                      <span className={styles.lyricTextCol}>
                        <span className={styles.lyricJp}>{line.ja}</span>
                        {line.zh && <span className={styles.lyricZh}>{line.zh}</span>}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
