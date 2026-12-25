import type { Article } from '@/lib/articles-types';
import type { Release, Song } from '@/lib/songs-types';
import type { SongAnalysisData } from '@/lib/song-analysis-types';

/** 歷程頁與單曲頁共用的資料型別。伺服器和瀏覽器都會用到，不要在這裡讀檔 */

/** 縮圖上的一首歌 */
export interface HistorySong {
  slug: string;
  title: string;
  year: string;
  /** YYYY/MM/DD，沒有定論的只到月 */
  date: string;
  /** 同一年裡用的短日期 MM/DD */
  day: string;
  /** 短名；空陣列＝官方沒寫 */
  centers: string[];
  solo: boolean;
  isLead: boolean;
  isHostCenter: boolean;
  releases: string[];
  video?: string;
}

export interface GroupEvent {
  date: string;
  label: string;
  title: string;
  text: string;
  place: string | null;
  url: string;
}

export type HistoryItem = { type: 'song'; song: HistorySong } | { type: 'event'; event: GroupEvent };

export interface CenterRow {
  name: string;
  isHost: boolean;
  /** 當過 center 的歌，由舊到新 */
  songs: HistorySong[];
  /** 還沒當過 center 的人，改列參加過的小隊曲 */
  units: { title: string; size: number }[];
}

export interface TimelineEntry {
  date: string;
  /** 沒有畫面時寫在底圖上 */
  label: string;
  text: string;
  /** 官方來源 */
  url?: string;
  /** still：1 是影片前段的畫面、2 是中段，沒寫就用封面 */
  image?: { id: string; still?: 1 | 2; portrait?: boolean };
  /** 點了播放哪一支 */
  play?: string;
  /** 那支影片幾秒 */
  sec?: number;
}

export interface SongTalk {
  episode: string;
  date: string;
  /** 顯示用的時間碼 */
  at: string;
  /** 集數頁的第幾段，從 1 開始 */
  section: number;
  about: 'song' | 'mv' | 'stage' | 'sing' | 'look';
  title: string;
  text: string;
  thumbFile?: string;
  youtubeUrl?: string;
}

export interface SongSetlist {
  date: string | null;
  title: string;
  total: number;
  /** 在整場的第幾首，同一場唱兩次就有兩個 */
  orders: number[];
}

export interface SongVideo {
  id: string;
  title: string;
  meta: string;
  portrait?: boolean;
}

export interface SongPageData {
  song: Song;
  line: string | null;
  released: string;
  places: string[];
  /** 珠里依到這首為止當過幾次 center */
  centerCount: number;
  intro: string[];
  introSources: string[];
  choreographer?: string;
  mvDirector?: string;
  absence?: string;
  timeline: TimelineEntry[];
  talks: SongTalk[];
  /** 全部集數的日期，畫時間軸用 */
  episodeDates: string[];
  release?: Release;
  setlists: SongSetlist[];
  articles: Article[];
  videos: SongVideo[];
  /** 有賞析資料時才存在；沒有就完全不顯示「MV 同步賞析」分頁 */
  analysis?: SongAnalysisData;
  newer?: HistorySong;
  older?: HistorySong;
}
