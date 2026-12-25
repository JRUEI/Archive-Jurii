import { Fragment, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

/* 各頁共用的版面零件，跟首頁同一套外觀。內容寬一律 1104 */

/** 每一頁的外框。lg 以下內容最寬 896，跟站頂那一列同寬，左緣才會對齊 */
export function BrowsePage({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-16 md:pt-(--space-500) md:pb-20">
      <div className="max-w-4xl lg:max-w-none mx-auto">{children}</div>
    </div>
  );
}

/** 次要文字：日期、讀音、出處 */
export const MUTED = 'text-muted';
/** 內文 */
export const PROSE = 'text-body leading-reading text-zinc-700 dark:text-zinc-300';
/** 金色分類標籤與強調字 */
export const TAG = 'text-brand-ochre dark:text-brand-yellow';
/** 淡金底上的強調字：亮色主題要深一階，對比才過 4.5 */
export const TAG_ON_TINT = 'text-brand-brown dark:text-brand-yellow';
/** 卡片：一集、一段、一篇、一張發行都用這個外框 */
export const CARD = 'rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900';
/** 整張可以點的卡片，滑過只換框線 */
export const CARD_LINK = `relative transition-colors hover:border-brand-yellow/55 dark:hover:border-brand-yellow/55 ${CARD}`;
/** 沒有畫面時墊在圖片位置的底色 */
export const TILE = 'bg-brand-tan/30 dark:bg-brand-brown/20';
/** 清單裡一列「時間 標題」這種小連結 */
export const ROW_LINK =
  'flex w-full cursor-pointer items-baseline gap-x-2.5 rounded-md px-1.5 py-1 text-left text-meta text-zinc-700 transition-colors hover:bg-brand-yellow/12 hover:text-foreground focus-visible:-outline-offset-2 aria-[current]:bg-brand-yellow/14 aria-[current]:font-bold aria-[current]:text-foreground dark:text-zinc-300 dark:hover:text-foreground dark:aria-[current]:text-foreground max-md:py-1.5';
/** 內文裡的細分隔線 */
export const RULE = 'border-zinc-200 dark:border-zinc-800';

/** 文字按鈕：高 44，滑過只換底色 */
export const TEXT_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] px-3 text-meta font-bold whitespace-nowrap text-foreground cursor-pointer transition-colors hover:bg-brand-yellow/14';
/** 實心按鈕，一個區塊最多一顆 */
export const SOLID_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-meta font-bold whitespace-nowrap cursor-pointer transition-colors bg-brand-tan text-brand-ink hover:bg-brand-cream disabled:cursor-not-allowed disabled:opacity-50';
/** 外框按鈕，放在實心按鈕旁邊或自己一排 */
export const OUTLINE_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-zinc-200 px-5 text-meta font-bold whitespace-nowrap cursor-pointer transition-colors hover:border-brand-yellow dark:border-zinc-800 dark:hover:border-brand-yellow disabled:cursor-not-allowed disabled:opacity-50';

/** 分頁列：細線貫穿內容寬度，選中的那顆用 -mb-px 讓金色底線壓在細線上 */
export const TAB_ROW = 'flex gap-5 border-b border-zinc-200 md:gap-6 dark:border-zinc-800';
/** 底線跟文字同寬；點擊範圍由 before 往左右各多 8px */
export function tabClass(on: boolean) {
  return `relative -mb-px inline-flex min-h-12 cursor-pointer items-center border-b-2 text-body whitespace-nowrap transition-colors before:absolute before:-inset-x-2 before:inset-y-0 ${
    on ? 'border-brand-yellow font-bold text-foreground' : 'border-transparent font-medium text-muted hover:text-foreground'
  }`;
}

/** 金色文字連結：回上一頁、原文、看全部 */
export const GOLD_LINK = `inline-flex min-h-11 items-center gap-1.5 text-meta font-bold whitespace-nowrap transition-colors hover:text-foreground dark:hover:text-foreground ${TAG}`;

/** 內頁最上面，回到所屬那一區 */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`-mt-3 mb-1 md:mb-2 ${GOLD_LINK}`}>
      <ArrowLeft size={16} aria-hidden="true" className="shrink-0" />
      {children}
    </Link>
  );
}

/** 上一張、下一張的圓鈕 */
export const ROUND_BUTTON =
  'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200 transition-colors hover:border-brand-yellow disabled:cursor-default disabled:opacity-40 disabled:hover:border-zinc-200 dark:border-zinc-800 dark:hover:border-brand-yellow dark:disabled:hover:border-zinc-800';

/** 切換用的膠囊鈕：點擊範圍 44，看得見的底色由 before 畫，上下各縮 4px */
export function chipClass(on: boolean) {
  return `relative isolate inline-flex h-11 shrink-0 items-center rounded-full px-3.5 text-meta font-bold whitespace-nowrap cursor-pointer transition-colors before:absolute before:inset-x-0 before:inset-y-1 before:-z-10 before:rounded-full before:transition-colors focus-visible:-outline-offset-2 ${
    on ? `${TAG_ON_TINT} before:bg-brand-yellow/14` : 'text-foreground hover:before:bg-zinc-100 dark:hover:before:bg-zinc-800'
  }`;
}

/** 區塊標題＋灰色旁註 */
export function SectionHeading({ children, note, className = '' }: { children: ReactNode; note?: ReactNode; className?: string }) {
  return (
    <h2 className={`flex flex-wrap items-baseline gap-x-2.5 text-section ${className}`}>
      <span className="min-w-0">{children}</span>
      {note && <span className={`shrink-0 whitespace-nowrap text-meta font-normal ${MUTED}`}>{note}</span>}
    </h2>
  );
}

/** 卡片左右兩欄、目錄上方的小標：粗體名稱＋灰色說明，底下一條細線 */
export function SideHeading({ children, note, className = '' }: { children: ReactNode; note?: ReactNode; className?: string }) {
  return (
    <p className={`mb-2 border-b pb-2.5 text-meta tabular-nums ${RULE} ${MUTED} ${className}`}>
      <b className="mr-2 text-foreground">{children}</b>
      {note}
    </p>
  );
}

/** 切好詞的標題（lib/topics.ts 的 breakable）：只在詞與詞之間換行 */
export function Words({ parts }: { parts: string[] }) {
  return parts.map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

/** 內頁的頁首：左邊畫面，右邊日期、標題、按鈕。手機的畫面滿版放在最上面 */
export function PageTop({ image, imageClass = '', children }: { image: ReactNode; imageClass?: string; children: ReactNode }) {
  return (
    <header className="md:grid md:grid-cols-[260px_minmax(0,1fr)] md:items-center md:gap-x-8 min-[68.75rem]:grid-cols-[320px_minmax(0,1fr)]">
      <div className={`relative overflow-hidden max-md:-mx-4 max-md:mb-3.5 max-md:aspect-2/1 max-md:sm:-mx-6 md:aspect-video md:rounded-[10px] ${imageClass}`}>{image}</div>
      <div className="min-w-0">{children}</div>
    </header>
  );
}

/** 一頁的主打：畫面和標題在中間，相關內容排左右。跟首頁每月主打同一個排法 */
export function LeadCard({ image, left, right, children }: { image: ReactNode; left: ReactNode; right: ReactNode; children: ReactNode }) {
  return (
    <div className={`px-4 pb-4 md:grid md:grid-cols-2 md:gap-x-7 md:gap-y-5 md:p-6 min-[68.75rem]:grid-cols-[minmax(0,1fr)_420px_minmax(0,1fr)] ${CARD}`}>
      <div className="md:col-span-2 md:mx-auto md:w-full md:max-w-[560px] md:text-center min-[68.75rem]:col-span-1 min-[68.75rem]:col-start-2 min-[68.75rem]:row-start-1">
        {image}
        {children}
      </div>
      <div className="min-w-0 max-md:mt-5 min-[68.75rem]:col-start-1 min-[68.75rem]:row-start-1">{left}</div>
      <div className="min-w-0 max-md:mt-5 min-[68.75rem]:col-start-3 min-[68.75rem]:row-start-1">{right}</div>
    </div>
  );
}
/** 主打的畫面：手機滿版貼到卡片邊 */
export const LEAD_IMAGE = 'max-md:-mx-4 max-md:rounded-t-[15px] md:rounded-[10px]';
