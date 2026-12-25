import type { ReactNode } from 'react';

/* 各頁共用的版面零件。頁寬只有兩種：
   瀏覽頁（首頁、報導列表、跨篇總整、成員）內容寬 1104；閱讀頁（單集、專訪內頁）內容寬 864 */

/** 瀏覽頁外框。lg 以下內容最寬 896，跟站頂那一列同寬，左緣才會對齊 */
export function BrowsePage({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-16 md:pt-(--space-500) md:pb-20">
      <div className="max-w-4xl lg:max-w-none mx-auto">{children}</div>
    </div>
  );
}

/** 閱讀頁外框的寬度與左右內距 */
export const READING_PAGE = 'max-w-4xl mx-auto px-4';

/** 次要文字：日期、讀音、出處 */
export const MUTED = 'text-zinc-600 dark:text-zinc-400';
/** 內文 */
export const PROSE = 'text-body leading-reading text-zinc-700 dark:text-zinc-300';
/** 金色分類標籤與強調字 */
export const TAG = 'text-brand-ochre dark:text-brand-yellow';
/** 淡金底上的強調字：亮色主題要深一階，對比才過 4.5 */
export const TAG_ON_TINT = 'text-brand-brown dark:text-brand-yellow';
/** 唯一的底色塊，一頁最多用在一兩個重點上 */
export const TINT = 'rounded-2xl bg-brand-yellow/8';
/** 內文裡的細分隔線 */
export const RULE = 'border-zinc-200 dark:border-zinc-800';

/** 文字按鈕：高 44，滑過只換底色 */
export const TEXT_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] px-3 text-meta font-bold whitespace-nowrap text-foreground cursor-pointer transition-colors hover:bg-brand-yellow/14';
/** 實心按鈕，一個區塊最多一顆 */
export const SOLID_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-meta font-bold whitespace-nowrap cursor-pointer transition-colors bg-brand-brown text-brand-cream hover:bg-brand-ink dark:bg-brand-tan dark:text-brand-ink dark:hover:bg-brand-cream disabled:cursor-not-allowed disabled:opacity-50';

/** 切換用的膠囊鈕：點擊範圍 44，看得見的底色由 before 畫，上下各縮 4px */
export function chipClass(on: boolean) {
  return `relative isolate inline-flex h-11 shrink-0 items-center rounded-full px-3.5 text-meta font-bold whitespace-nowrap cursor-pointer transition-colors before:absolute before:inset-x-0 before:inset-y-1 before:-z-10 before:rounded-full before:transition-colors focus-visible:-outline-offset-2 ${
    on ? `${TAG_ON_TINT} before:bg-brand-yellow/14` : 'text-foreground hover:before:bg-zinc-100 dark:hover:before:bg-zinc-800'
  }`;
}

/** 區塊標題：金色直條＋標題＋灰色旁註 */
export function SectionHeading({ children, note, className = '' }: { children: ReactNode; note?: ReactNode; className?: string }) {
  return (
    // 標題跟旁註字級不同，文字走 baseline，色條另外置中
    <h2 className={`text-section flex items-baseline gap-2.5 ${className}`}>
      <span aria-hidden="true" className="h-6 w-1 shrink-0 self-center rounded-full bg-brand-yellow" />
      <span className="min-w-0">{children}</span>
      {note && <span className={`shrink-0 whitespace-nowrap text-meta font-normal ${MUTED}`}>{note}</span>}
    </h2>
  );
}
