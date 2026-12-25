/** 歌曲・影片三頁共用的資料型別與小工具。伺服器和瀏覽器都會用到，不要在這裡讀檔 */

export type SongRole = 'title' | 'lead' | 'cw' | 'album' | 'digital';

export interface Song {
  slug: string;
  title: string;
  role: SongRole;
  /** 首次發行日；查不到就是 null，年份另外看 year */
  date: string | null;
  year: number;
  release?: string;
  track?: number;
  lineup: 'all' | 'unit' | 'solo' | 'joint';
  members?: string[];
  /** 空陣列＝官方沒有寫，畫面標「待查」 */
  centers: string[];
  jurii: 'center' | 'member' | 'none';
  credits: { lyricist?: string; composer?: string; arranger?: string };
  firstRelease?: string;
  note?: string;
  source: string;
  /** 播放用的影片：有 MV 用 MV，沒有就用現場版 */
  video?: { id: string; live?: boolean };
  longCount: number;
  shortCount: number;
}

export interface Edition {
  type?: string;
  label: string;
  format: string;
  catalogNo: string;
  priceTaxIn: number;
  bonus?: string[];
  url: string;
}

export interface Release {
  slug: string;
  kind: 'single' | 'album' | 'video';
  label: string;
  title: string;
  date: string;
  editions: Edition[];
}

/** 頁面上的一次發行：一張單曲或專輯，或一首單獨配信的歌 */
export interface Issue {
  slug: string;
  title: string;
  label: string;
  date: string;
  release?: Release;
  songs: Song[];
}

/** 代表這次發行的歌，縮圖用它的影片 */
export const coverSong = ({ songs }: Issue) => songs.find((song) => song.role === 'title' || song.role === 'lead') ?? songs[0];

export interface FacetOption {
  id: string;
  label: string;
  /** 這個選項包含哪些值；沒寫就只有 id 自己 */
  match?: string[];
}

export interface SongFacet {
  field: 'role' | 'lineup' | 'jurii' | 'year' | 'centers';
  label: string;
  options: FacetOption[] | 'values-desc' | 'values-by-count';
  unverifiedLabel?: string;
}

export interface VideoType {
  id: string;
  label: string;
  subs: { id: string; label: string; note?: string }[];
}

/** 送到瀏覽器的影片資料。Shorts 有四百多支，欄位名縮短、空的不送 */
export interface Video {
  id: string;
  type: string;
  sub: string;
  /** 播放視窗的標題：長片用原標題，Shorts 用版本名 */
  name: string;
  /** 卡片標題：分類和日期另外寫，這裡只留歌名或節目名 */
  label: string;
  date: string;
  sec: number;
  song?: string;
  member?: string;
  jurii?: true;
}

export const ROLE_LABEL: Record<SongRole, string> = {
  title: '表題曲',
  lead: '主打曲',
  cw: 'c/w',
  album: '專輯收錄曲',
  digital: '配信單曲',
};

/** center 官方沒寫的歌 */
export const UNVERIFIED = '待查';

export const formatDate = (date: string | null) => (date ? date.replaceAll('-', '/') : '日期待查');

export const formatSeconds = (sec: number) => {
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const rest = String(sec % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
};
