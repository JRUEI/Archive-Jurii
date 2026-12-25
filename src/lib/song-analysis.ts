import 'server-only';

import fs from 'node:fs';
import path from 'node:path';
import type { Song } from '@/lib/songs-types';
import type {
  AnalysisSource,
  SongAnalysisChords,
  SongAnalysisData,
  SongAnalysisEnergy,
  SongAnalysisSections,
  SongPrivateLyrics,
} from '@/lib/song-analysis-types';

const PUBLIC_ANALYSIS_DIR = path.join(process.cwd(), 'content', 'song-analysis');
const PRIVATE_LYRICS_DIR = path.join(process.cwd(), 'content', 'private-lyrics');

const hasValidSource = (s: AnalysisSource | undefined): boolean =>
  Boolean(s && s.label && (/^https?:\/\//.test(s.url ?? '') || s.kind === 'user' || s.kind === 'audio-analysis'));

/** 與 song-analysis skill 相同的 FNV-1a pointsHash 驗證，對不上就不顯示能量曲線 */
export function computeEnergyPointsHash(points: [number, number, number?][]): string {
  const text = points.map((p) => `${Math.floor(p[0] * 100 + 0.5)},${Math.floor(p[1] * 10 + 0.5)}`).join(';');
  let x = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    x = Math.imul(x ^ text.charCodeAt(i), 0x01000193) >>> 0;
  }
  return x.toString(16).padStart(8, '0');
}

function verifyEnergy(energy: SongAnalysisEnergy | null | undefined): SongAnalysisEnergy | null {
  if (!energy || !energy.source || !Array.isArray(energy.points) || energy.points.length < 2) return null;
  const s = energy.source;
  if (s.tool !== 'analyze_audio.py' || s.coverage !== 'full' || !s.file || !(s.durationSec > 0) || !s.method || !s.normalization) {
    return null;
  }
  if (!energy.points.every((p) => typeof p[0] === 'number' && Number.isFinite(p[0]) && typeof p[1] === 'number' && Number.isFinite(p[1]))) {
    return null;
  }
  if (computeEnergyPointsHash(energy.points) !== s.pointsHash) return null;
  return energy;
}

function verifySections(sections: SongAnalysisSections | undefined): SongAnalysisSections | undefined {
  if (!sections || !Array.isArray(sections.items) || !sections.items.length) return undefined;
  if (!hasValidSource(sections.source)) return undefined;
  const ok = sections.items.every(
    (x, i) =>
      Boolean(x.label) &&
      typeof x.start === 'number' &&
      typeof x.end === 'number' &&
      x.end > x.start &&
      (i === 0 || x.start >= sections.items[i - 1].end - 0.02),
  );
  return ok ? sections : undefined;
}

function verifyChords(chords: SongAnalysisChords | undefined): SongAnalysisChords | undefined {
  if (!chords || !Array.isArray(chords.items) || !chords.items.length) return undefined;
  if (chords.tool !== 'build_chords.py' || !(chords.bpm > 0) || !Number.isFinite(chords.pickupSec)) return undefined;
  if (!hasValidSource(chords.source)) return undefined;
  return chords;
}

function readJsonIfExists<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

/**
 * 讀取單曲的賞析資料。
 * - 只綁定純 MV（不混用 live／Shorts）。
 * - 公開模式下（未設 ENABLE_PRIVATE_LYRICS=1）絕對不讀 content/private-lyrics/。
 * - 若沒有任何可顯示的賞析區塊（段落、和弦、能量曲線、私密歌詞皆無），回傳 undefined，單曲頁維持原樣不顯示分頁。
 */
export function getSongAnalysis(slug: string, song: Song, mvDurationSec?: number): SongAnalysisData | undefined {
  // 只綁定純 MV，不混用現場版或其他影片
  const pureMvId = song.video && !song.video.live ? song.video.id : undefined;
  if (!pureMvId) return undefined;

  const publicFile = path.join(PUBLIC_ANALYSIS_DIR, `${slug}.json`);
  const rawPublic = readJsonIfExists<SongAnalysisData>(publicFile);

  // 嚴格隔離：唯有明確啟用 ENABLE_PRIVATE_LYRICS=1 才讀取本機私密歌詞
  const allowPrivate = process.env.ENABLE_PRIVATE_LYRICS === '1';
  const rawPrivate = allowPrivate
    ? readJsonIfExists<SongPrivateLyrics>(path.join(PRIVATE_LYRICS_DIR, `${slug}.json`))
    : null;

  const privateLyrics =
    rawPrivate &&
    rawPrivate.slug === slug &&
    rawPrivate.videoId === pureMvId &&
    Array.isArray(rawPrivate.lines) &&
    rawPrivate.lines.length > 0
      ? rawPrivate
      : undefined;

  const validPublic = rawPublic && rawPublic.slug === slug && rawPublic.videoId === pureMvId ? rawPublic : null;
  const sections = verifySections(validPublic?.sections);
  const chords = verifyChords(validPublic?.chords);
  const verifiedEnergy = verifyEnergy(validPublic?.analysis?.energy);
  const analysisMeta = validPublic?.analysis
    ? {
        ...validPublic.analysis,
        energy: verifiedEnergy,
      }
    : undefined;

  // 至少要有一塊實質賞析資料才出現第二分頁
  if (!sections && !chords && !verifiedEnergy && !privateLyrics) return undefined;

  const durationSec = validPublic?.durationSec ?? mvDurationSec ?? 0;
  if (!(durationSec > 0)) return undefined;

  return {
    slug,
    videoId: pureMvId,
    durationSec,
    offsetSec: typeof validPublic?.offsetSec === 'number' && Number.isFinite(validPublic.offsetSec) ? validPublic.offsetSec : 0,
    analysis: analysisMeta,
    sections,
    chords,
    privateLyrics,
  };
}
