import { formatSeconds } from './songs-types';

/** 時間碼（MM:SS 或 HH:MM:SS）轉秒數；空字串或格式不對回傳 0 */
export function timeToSeconds(timeStr: string): number {
  if (!timeStr) return 0;
  const parts = timeStr.split(':').map(Number);
  if (parts.length === 3) {
    return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
  } else if (parts.length === 2) {
    return (parts[0] || 0) * 60 + (parts[1] || 0);
  }
  return 0;
}

/** 60 分以內只寫分，超過就進位成「N 小時 N 分」。0 或缺值回傳空字串。 */
export function formatDuration(minutes: number | undefined): string {
  if (!minutes || minutes < 1) return '';
  if (minutes < 60) return `${minutes} 分`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} 小時` : `${hours} 小時 ${rest} 分`;
}

export const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/** 「2026-08-05」→ { year, month, day }，不經過 Date 以免受時區影響 */
export function parseDate(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return { year, month, day };
}

export function weekdayOf(date: string) {
  const { year, month, day } = parseDate(date);
  return WEEKDAYS[new Date(year, month - 1, day).getDay()];
}

/** 從 YouTube 網址取出影片編號 */
export function extractYouTubeId(url?: string): string | null {
  if (!url) return null;
  const match = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|(?:embed|v)\/))([a-zA-Z0-9_-]{11})/,
  );
  return match ? match[1] : null;
}

/** 段落時間碼照畫面上的寫法：00:29 → 0:29、76:11 → 1:16:11 */
export function clock(time?: string) {
  return formatSeconds(timeToSeconds(time ?? ''));
}

/** 段落照播出時間分成前半、後半，各自記著原本是第幾段（從 0 起算）。時間碼缺漏分不出來就對半切 */
export function splitHalves<T extends { time?: string }>(sections: T[], endSeconds: number) {
  const rows = sections.map((section, index) => ({ section, index }));
  const late = rows.findIndex(({ section }) => timeToSeconds(section.time ?? '') >= endSeconds / 2);
  const split = late > 0 ? late : Math.ceil(rows.length / 2);
  return { first: rows.slice(0, split), second: rows.slice(split) };
}

/** 前半、後半各是幾點到幾點 */
export function halfRange(half: 'first' | 'second', endSeconds: number) {
  const middle = Math.floor(endSeconds / 2);
  return half === 'first' ? `0:00–${formatSeconds(middle)}` : `${formatSeconds(middle)}–${formatSeconds(endSeconds)}`;
}
