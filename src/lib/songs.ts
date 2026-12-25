import 'server-only';

import fs from 'fs';
import path from 'path';
import { getMembersData } from '@/lib/members';
import type { Release, Song, SongFacet, SongRole, Video, VideoType } from '@/lib/songs-types';

interface RawVideo {
  id: string;
  type: string;
  sub: string;
  title: string;
  date: string;
  seconds: number;
  short?: boolean;
  version?: string;
  songSlug?: string;
  member?: string;
  jurii?: string;
}

interface RawSong extends Omit<Song, 'firstRelease' | 'source' | 'video' | 'longCount' | 'shortCount'> {
  role: SongRole;
  mv: string | null;
  firstRelease?: { title: string; edition: string | null };
  sources: string[];
}

function readContent<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', `${name}.json`), 'utf8')) as T;
}

const newestFirst = (a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date);

function getCategories() {
  return readContent<{ songs: SongFacet[]; videos: VideoType[] }>('songs-videos-categories');
}

export function getSongs() {
  const videos = readContent<RawVideo[]>('videos');
  const songs = readContent<RawSong[]>('songs').map((song): Song => {
    const related = videos.filter((video) => video.songSlug === song.slug);
    const mv = song.mv?.match(/[\w-]{11}$/)?.[0];
    const live = mv ? undefined : related.find((video) => video.type === 'live' && !video.short)?.id;
    return {
      slug: song.slug,
      title: song.title,
      role: song.role,
      date: song.date,
      year: song.year,
      release: song.release,
      track: song.track,
      lineup: song.lineup,
      members: song.members,
      centers: song.centers,
      jurii: song.jurii,
      credits: { lyricist: song.credits.lyricist, composer: song.credits.composer, arranger: song.credits.arranger },
      firstRelease: song.firstRelease?.edition ? `${song.firstRelease.title} ${song.firstRelease.edition}` : undefined,
      note: song.note,
      source: song.sources[0],
      video: mv ? { id: mv } : live ? { id: live, live: true } : undefined,
      longCount: related.filter((video) => !video.short).length,
      shortCount: related.filter((video) => video.short).length,
    };
  });
  const releases = readContent<Release[]>('releases')
    .map(({ slug, kind, label, title, date, editions }): Release => ({
      slug,
      kind,
      label,
      title,
      date,
      editions: editions.map(({ type, label, format, catalogNo, priceTaxIn, bonus, url }) => ({ type, label, format, catalogNo, priceTaxIn, bonus, url })),
    }))
    .sort(newestFirst);
  return { songs, releases, facets: getCategories().songs };
}

/**
 * 成員照片：官方每首歌會幫每個人出一支上半身的服裝短片，縮圖正好一人一張、同一套衣服。
 * 用全員到齊的最新一套；新歌的短片還沒出完之前，維持上一套
 */
export function getPortraits(): Record<string, string> {
  const names = getMembersData().members.map((member) => member.name);
  const sets = new Map<string, { date: string; ids: Record<string, string> }>();
  for (const video of readContent<RawVideo[]>('videos')) {
    if (video.sub !== 'costume-half' || !video.songSlug || !video.member) continue;
    const set = sets.get(video.songSlug) ?? { date: '', ids: {} };
    set.ids[video.member] = video.id;
    if (video.date > set.date) set.date = video.date;
    sets.set(video.songSlug, set);
  }
  return [...sets.values()].filter(({ ids }) => names.every((name) => ids[name])).sort(newestFirst)[0]?.ids ?? {};
}

/** 標題結尾的 hashtag 和開頭的團名拿掉，卡片上只留看得出內容的部分 */
const cleanTitle = (title: string) => title.replace(/#(ニアジョイ|shorts)(?=\s|#|$)/g, '').replace(/^≒JOY /, '').trim();

/** Shorts 標題多半是「團名＋單曲＋版本＋成員」，歌名與成員另有欄位，這裡只留版本 */
const versionName = (video: RawVideo) =>
  video.version?.replace(/^RENON ESUMI /, '').replace('電話が来ました', '來電畫面').replace('歌唱衣装', '歌唱衣裝');

/** 沒有對應歌曲的長片：拿掉「6th Single」「Type A・B収録」「【MV full】」和最外層的括號 */
const bareTitle = (title: string) =>
  cleanTitle(title)
    .replace(/^(\d\w+ Single|デビュー・?ミニアルバム)\s*/, '')
    .replace(/^(Type [A-Z・]+)?収録\s*/, '')
    .replace(/^特典映像\s*/, '')
    .replace(/\s*(【(MV full|特別公開|ダイジェスト|YouTube (EDIT|ver\.))】|YouTube EDIT)\s*/g, '')
    .replace(/^『([^』]+)』$/, '$1')
    .replace(/^「([^」]+)」$/, '$1');

export function getVideos(kind: 'long' | 'short') {
  const types = getCategories().videos;
  const subLabel = new Map(types.flatMap((type) => type.subs.map((sub) => [`${type.id}/${sub.id}`, sub.label])));
  const songTitle = new Map(readContent<RawSong[]>('songs').map((song) => [song.slug, song.title]));
  const raw = readContent<RawVideo[]>('videos').filter((video) => !!video.short === (kind === 'short')).sort(newestFirst);
  const groupOf = (video: RawVideo) => `${video.type}/${video.sub}/${video.songSlug}`;
  /** 同一首歌在同一個分類有好幾支（前編、後編）時，只寫歌名會分不出來 */
  const isOnly = (video: RawVideo) => raw.filter((other) => groupOf(other) === groupOf(video)).length === 1;
  const labelOf = (video: RawVideo) => {
    const song = video.songSlug && songTitle.get(video.songSlug);
    if (video.short) return song || versionName(video);
    return song && video.type !== 'live' && isOnly(video) ? song : bareTitle(video.title);
  };
  const videos = raw.map((video): Video => ({
      id: video.id,
      type: video.type,
      sub: video.sub,
      name: (video.short ? versionName(video) : cleanTitle(video.title)) ?? subLabel.get(`${video.type}/${video.sub}`)!,
      label: labelOf(video) ?? subLabel.get(`${video.type}/${video.sub}`)!,
      date: video.date,
      sec: video.seconds,
      song: video.songSlug,
      member: video.member,
      jurii: video.jurii ? true : undefined,
    }));
  const used = new Set(videos.map((video) => video.song));
  const songTitles = Object.fromEntries([...songTitle].filter(([slug]) => used.has(slug)));
  const members = getMembersData().members;
  return {
    videos,
    types,
    songTitles,
    host: members.find((member) => member.isHost)!.name,
    members: members.filter((member) => !member.isHost).map((member) => member.name),
  };
}
