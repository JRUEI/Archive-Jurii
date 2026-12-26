/** 單曲賞析資料型別（公開分析與本機私密歌詞共用；不含任何讀檔邏輯） */

export type AnalysisBasis = 'measured' | 'source' | 'estimated';

export type AnalysisSourceKind = 'official' | 'chart' | 'ai-analysis' | 'audio-analysis' | 'user';

export interface AnalysisSource {
  kind: AnalysisSourceKind;
  label: string;
  url?: string;
  note?: string;
}

export interface SongAnalysisEnergy {
  /** [時間(秒), 正規化能量 0-100, dBFS?] */
  points: [number, number, number?][];
  source: {
    tool: 'analyze_audio.py';
    version?: string;
    coverage: 'full';
    file: string;
    sha256?: string;
    durationSec: number;
    sampleRate?: number;
    channels?: number;
    measuredAt?: string;
    method: string;
    normalization: string;
    offsetSec?: number;
    pointsHash: string;
  };
}

export interface SongAnalysisTempo {
  status: 'clear' | 'ambiguous' | 'unclear';
  basis: AnalysisBasis;
  bpm: number | null;
  reason?: string;
}

export interface SongAnalysisKey {
  status: 'clear' | 'ambiguous' | 'unclear';
  basis: AnalysisBasis;
  key: string | null;
  reason?: string;
}

export interface SongAudioMeta {
  coverage?: 'full' | 'partial';
  energy: SongAnalysisEnergy | null;
  energyOmittedBecause?: string;
  tempo?: SongAnalysisTempo;
  key?: SongAnalysisKey;
  source?: AnalysisSource;
}

export interface SongAnalysisSection {
  label: string;
  name?: string;
  start: number;
  end: number;
  kind?: 'intro' | 'verse' | 'pre' | 'chorus' | 'inter' | 'bridge' | 'outro';
}

export interface SongAnalysisSections {
  basis: AnalysisBasis;
  source: AnalysisSource;
  items: SongAnalysisSection[];
}

export interface SongAnalysisChord {
  start: number;
  end: number;
  bar: number;
  beat: number;
  chord: string;
  degree?: string;
  note?: string;
}

export interface SongAnalysisChords {
  bpm: number;
  bpmBasis: AnalysisBasis;
  beatsPerBar: number;
  pickupSec: number;
  durationSec: number;
  key?: string;
  keyBasis?: AnalysisBasis;
  totalBars?: number;
  tool: 'build_chords.py';
  source: AnalysisSource;
  items: SongAnalysisChord[];
}

export interface SongLyricLine {
  sec: string;
  start: number;
  end?: number;
  ja: string;
  zh?: string;
}

export interface SongPrivateLyrics {
  slug: string;
  videoId: string;
  basis: AnalysisBasis;
  jaSource: AnalysisSource;
  zhSource?: AnalysisSource;
  lines: SongLyricLine[];
}

export interface SongAnalysisData {
  slug: string;
  videoId: string;
  durationSec: number;
  offsetSec: number;
  analysis?: SongAudioMeta;
  sections?: SongAnalysisSections;
  chords?: SongAnalysisChords;
  /** 僅於 ENABLE_PRIVATE_LYRICS=1 本機／私人建置時載入；公開站永遠為 undefined */
  privateLyrics?: SongPrivateLyrics;
}
