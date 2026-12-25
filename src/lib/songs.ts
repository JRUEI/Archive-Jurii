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

/** 標題結尾的 hashtag 和開頭的團名拿掉，卡片上只留看得出內容的部分 */
const cleanTitle = (title: string) => title.replace(/#(ニアジョイ|shorts)(?=\s|#|$)/g, '').replace(/^≒JOY /, '').trim();

/** Shorts 標題多半是「團名＋單曲＋版本＋成員」，歌名與成員另有欄位，這裡只留版本 */
const versionName = (video: RawVideo) =>
  video.version?.replace(/^RENON ESUMI /, '').replace('電話が来ました', '來電畫面').replace('歌唱衣装', '歌唱衣裝');

export function getVideos(kind: 'long' | 'short') {
  const types = getCategories().videos;
  const subLabel = new Map(types.flatMap((type) => type.subs.map((sub) => [`${type.id}/${sub.id}`, sub.label])));
  const videos = readContent<RawVideo[]>('videos')
    .filter((video) => !!video.short === (kind === 'short'))
    .sort(newestFirst)
    .map((video): Video => ({
      id: video.id,
      type: video.type,
      sub: video.sub,
      name: (video.short ? versionName(video) : cleanTitle(video.title)) ?? subLabel.get(`${video.type}/${video.sub}`)!,
      date: video.date,
      sec: video.seconds,
      song: video.songSlug,
      member: video.member,
      jurii: video.jurii ? true : undefined,
    }));
  const used = new Set(videos.map((video) => video.song));
  const songTitles = Object.fromEntries(
    readContent<RawSong[]>('songs').filter((song) => used.has(song.slug)).map((song) => [song.slug, song.title]),
  );
  const members = getMembersData().members;
  return {
    videos,
    types,
    songTitles,
    host: members.find((member) => member.isHost)!.name,
    members: members.filter((member) => !member.isHost).map((member) => member.name),
  };
}
