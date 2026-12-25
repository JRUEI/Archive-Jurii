import 'server-only';

import fs from 'fs';
import path from 'path';
import { getArticles } from '@/lib/articles';
import { getAllEpisodeListItems } from '@/lib/markdown';
import { getMembersData } from '@/lib/members';
import { getSongAnalysis } from '@/lib/song-analysis';
import { getSongs } from '@/lib/songs';
import type { CenterRow, GroupEvent, HistoryItem, HistorySong, SongPageData, SongSetlist, SongTalk, SongVideo, TimelineEntry } from '@/lib/song-pages-types';
import { formatDate, type Release, type Song } from '@/lib/songs-types';

/* 歷程頁與單曲頁的資料。歌曲、發行、影片沿用 songs.ts，這裡再接上介紹、歌單、大事與直播段落 */

interface RawIntro {
  slug: string;
  line: string | null;
  intro: string[];
  introSources: string[];
  events: { date: string; kind: 'stage' | 'tv' | 'digital'; text: string; url: string; video?: string }[];
  articles: string[];
  talks: { episode: string; at: string; about: SongTalk['about']; title: string; text: string }[];
}

interface RawSongExtra {
  slug: string;
  credits: { mvDirector?: string; choreographer?: string };
  mvAbsence?: string;
  firstRelease?: { title: string; edition: string | null; url: string };
}

interface RawVideo {
  id: string;
  title: string;
  date: string;
  seconds: number;
  short?: boolean;
}

interface RawSetlist {
  release: string;
  date: string | null;
  title: string;
  total: number;
  songs: { slug: string; order: number }[];
}

function readContent<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', `${name}.json`), 'utf8')) as T;
}

const memberNames = () => getMembersData().members;
/** 暱稱欄可能寫成「葵（小葵）」，統計表只要前面那個 */
const shortNames = () => new Map(memberNames().map((member) => [member.name, member.zh.replace(/（.*/, '')]));

const releaseName = (release: Release) => `${release.label}《${release.title}》`;

const EVENT_LABEL = { stage: '首次演出', tv: '電視演出', digital: '先行配信' };

/* ---------- 每首歌都會用到的整理 ---------- */

function loadSongs() {
  const { songs, releases } = getSongs();
  const extras = new Map(readContent<RawSongExtra[]>('songs').map((song) => [song.slug, song]));
  const videos = new Map(readContent<RawVideo[]>('videos').map((video) => [video.id, video]));
  const releaseOf = (song: Song) => releases.find((release) => release.slug === song.release);
  /** 發行日沒有定論的歌，用 MV 公開的月份（YYYY-MM）；連 MV 都沒有就只有年 */
  const dateOf = (song: Song) => song.date ?? videos.get(song.video?.id ?? '')?.date.slice(0, 7) ?? String(song.year);
  // 新的在前；同一天發行的照曲序，主打歌在前
  const newest = [...songs].sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || (a.track ?? 0) - (b.track ?? 0));
  return { songs: newest, extras, videos, releaseOf, dateOf };
}

type Library = ReturnType<typeof loadSongs>;

/** 收在哪裡：先寫最早的那一張，後來才收進專輯的再寫一行 */
function releaseLines(song: Song, { extras, releaseOf }: Library) {
  const first = extras.get(song.slug)?.firstRelease;
  const release = releaseOf(song);
  const place = release && `${releaseName(release)}第 ${song.track} 首`;
  if (!first) return place ? [place] : [];
  return [first.edition ? `最早收在 ${first.title}${first.edition}` : first.title, ...(place ? [`後來收進${place}`] : [])];
}

function toHistorySong(song: Song, library: Library): HistorySong {
  const names = shortNames();
  const date = library.dateOf(song);
  const [, month, day] = date.split('-');
  return {
    slug: song.slug,
    title: song.title,
    year: date.slice(0, 4),
    date: formatDate(date),
    day: day ? `${month}/${day}` : month ? `${Number(month)} 月` : '',
    centers: song.centers.map((name) => names.get(name) ?? name),
    solo: song.lineup === 'solo',
    isLead: song.role === 'title' || song.role === 'lead',
    isHostCenter: song.jurii === 'center',
    releases: releaseLines(song, library),
    video: song.video?.id,
  };
}

/* ---------- 歷程 ---------- */

export function getHistory() {
  const library = loadSongs();
  const { songs } = library;
  const names = shortNames();
  const items: HistoryItem[] = [
    ...songs.map((song) => ({ type: 'song' as const, sort: library.dateOf(song), song: toHistorySong(song, library) })),
    ...readContent<GroupEvent[]>('group-events').map((event) => ({ type: 'event' as const, sort: event.date, event })),
  ].sort((a, b) => b.sort.localeCompare(a.sort) || Number(a.type === 'song') - Number(b.type === 'song'));

  // 次數多的在前，同次數看誰先當到；縮圖由舊到新，第一張就是第一次
  const oldest = songs.toReversed();
  const rows: (CenterRow & { first: number })[] = memberNames().map((member) => {
    const own = oldest.filter((song) => song.centers.includes(member.name));
    return {
      name: names.get(member.name)!,
      isHost: member.isHost,
      songs: own.map((song) => toHistorySong(song, library)),
      units: own.length ? [] : songs.filter((song) => song.lineup === 'unit' && song.members?.includes(member.name)).map((song) => ({ title: song.title, size: song.members!.length })),
      first: own.length ? oldest.indexOf(own[0]) : oldest.length,
    };
  });
  rows.sort((a, b) => b.songs.length - a.songs.length || a.first - b.first);
  return {
    items: items.map(({ type, ...item }) => ({ type, ...item }) as HistoryItem),
    centers: rows.map(({ name, isHost, songs, units }): CenterRow => ({ name, isHost, songs, units })),
    shared: songs.filter((song) => song.centers.length > 1).map((song) => song.title),
    unverified: songs.filter((song) => song.centers.length === 0).map((song) => song.title),
  };
}

/* ---------- 單曲頁 ---------- */

/** 官方 MV 說明欄的缺席說明，格式固定是「誰は為什麼のため、哪裡に出演しておりません」 */
function absenceText(note: string | undefined) {
  if (!note) return undefined;
  const who = memberNames().filter((member) => note.includes(member.name)).map((member) => member.name).join('、');
  if (!who) return undefined;
  const why = note.includes('怪我') ? '因腳傷' : note.includes('体調不良') ? '因身體不適' : '';
  const where = note.includes('一部シーン') ? '沒有參加舞蹈和部分場景' : note.includes('ダンスシーン') ? '沒有參加舞蹈場景' : '沒有出演';
  return `${who}${why}${where}`;
}

function buildTimeline(song: Song, intro: RawIntro, library: Library): TimelineEntry[] {
  const { extras, videos, releaseOf, dateOf, songs } = library;
  const entries: (TimelineEntry & { sort: string })[] = [];
  const add = (sort: string, entry: Omit<TimelineEntry, 'date'>) => entries.push({ sort, date: formatDate(sort), ...entry });

  const mv = song.video && !song.video.live ? song.video.id : undefined;
  const mvDate = mv && videos.get(mv)?.date;
  if (mvDate) add(mvDate, { label: 'MV', text: 'MV 公開', image: { id: mv, still: 2 }, play: mv, sec: videos.get(mv)?.seconds });

  for (const { date, kind, text, url, video } of intro.events) {
    const portrait = video ? Boolean(videos.get(video)?.short) : undefined;
    add(date, { label: EVENT_LABEL[kind], text, url, image: video ? { id: video, still: portrait ? 2 : undefined, portrait } : undefined, play: video, sec: videos.get(video ?? '')?.seconds });
  }

  const first = extras.get(song.slug)?.firstRelease;
  if (first) add(dateOf(song), { label: first.edition ? '首次收錄' : '配信', text: first.edition ? `先收進 ${first.title}${first.edition}` : '以配信單曲發行', url: first.url });

  const release = releaseOf(song);
  if (release) {
    const cover = songs.find((other) => other.release === release.slug && (other.role === 'title' || other.role === 'lead'));
    const isCover = cover === song;
    add(release.date, {
      label: '發行',
      text: isCover ? `${releaseName(release)}發行` : first ? `收進${releaseName(release)}` : `${releaseName(release)}發行，排在第 ${song.track} 首`,
      image: cover?.video && { id: cover.video.id, still: isCover ? 1 : undefined },
    });
  }
  // 只知道月份的排在那個月最後面
  const order = (sort: string) => (sort.length < 10 ? `${sort}~` : sort);
  return entries.sort((a, b) => order(a.sort).localeCompare(order(b.sort))).map(({ date, label, text, url, image, play, sec }) => ({ date, label, text, url, image, play, sec }));
}

export function getSongSlugs() {
  return getSongs().songs.map((song) => song.slug);
}

export function getSongPage(slug: string): SongPageData | null {
  const library = loadSongs();
  const { songs, extras, videos, releaseOf, dateOf } = library;
  const index = songs.findIndex((song) => song.slug === slug);
  if (index < 0) return null;
  const song = songs[index];
  const extra = extras.get(slug)!;
  const intro = readContent<RawIntro[]>('song-intros').find((item) => item.slug === slug)!;
  const release = releaseOf(song);

  const episodes = new Map(getAllEpisodeListItems().map((episode) => [episode.id, episode]));
  const talks = intro.talks.map((talk): SongTalk => {
    const episode = episodes.get(talk.episode)!;
    return {
      episode: talk.episode,
      date: episode.date,
      at: talk.at,
      // 集數頁的錨點是第幾段，不是時間
      section: episode.sections.findIndex((section) => section.time === talk.at) + 1,
      about: talk.about,
      title: talk.title,
      text: talk.text,
      thumbFile: episode.thumbFile,
      youtubeUrl: episode.youtubeUrl,
    };
  });
  talks.sort((a, b) => a.date.localeCompare(b.date) || a.episode.localeCompare(b.episode) || a.section - b.section);

  const setlists = readContent<RawSetlist[]>('setlists')
    .flatMap(({ date, title, total, songs: list }): SongSetlist[] => {
      const orders = list.filter((item) => item.slug === slug).map((item) => item.order);
      return orders.length ? [{ date: date && formatDate(date), title, total, orders }] : [];
    })
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

  const timeline = buildTimeline(song, intro, library);
  const playable = [...new Set([song.video?.id, ...timeline.map((entry) => entry.play)])].filter((id) => id !== undefined);
  const episodeDates = [...episodes.values()].map((episode) => episode.date).sort();

  return {
    song,
    line: intro.line,
    released: formatDate(dateOf(song)),
    places: releaseLines(song, library),
    centerCount: songs.slice(index).filter((other) => other.jurii === 'center').length,
    intro: intro.intro,
    introSources: intro.introSources,
    choreographer: extra.credits.choreographer,
    mvDirector: extra.credits.mvDirector,
    absence: absenceText(extra.mvAbsence),
    timeline,
    talks,
    episodeDates: talks.length ? episodeDates : [],
    release,
    setlists,
    articles: getArticles().filter((article) => article.slug && intro.articles.includes(article.slug)),
    videos: playable.map((id): SongVideo => {
      const video = videos.get(id);
      return { id, title: id === song.video?.id && !song.video.live ? `${song.title} MV` : video?.title ?? song.title, meta: formatDate(video?.date ?? dateOf(song)), portrait: video?.short };
    }),
    analysis: getSongAnalysis(slug, song, song.video && !song.video.live ? videos.get(song.video.id)?.seconds : undefined),
    newer: index > 0 ? toHistorySong(songs[index - 1], library) : undefined,
    older: index < songs.length - 1 ? toHistorySong(songs[index + 1], library) : undefined,
  };
}
