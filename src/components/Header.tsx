'use client';

import Link from 'next/link';
import { useTheme } from 'next-themes';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, ChevronDown, Radio, Settings } from 'lucide-react';
import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { useFocusMode } from './FocusModeProvider';
import { useHomeLayout } from './HomeLayoutProvider';
import { useHydrated } from '@/lib/client-state';
import { InstagramIcon, TikTokIcon, XIcon, YouTubeIcon } from './BrandIcons';
import type { MemberSns } from '@/lib/members';

const PLAYLIST_URL = 'https://www.youtube.com/playlist?list=PLlymhAaiVUgSg8_nmjqRDYykXz0x5SFcV';

const PAGES = [
  // 單集頁屬於「全部紀錄」底下
  { href: '/', label: '全部紀錄', childPath: '/episodes/' },
  { href: '/songs', label: '歌曲・影片', childPath: '/songs/' },
  { href: '/articles', label: '報導・訪談', childPath: '/articles/' },
  { href: '/members', label: '≒JOY 成員', childPath: '/members/' },
];

// 點擊範圍 44px，看得見的底色由 before 畫，上下各縮 4px
const PILL_CLASS =
  'relative isolate h-11 shrink-0 inline-flex items-center justify-center rounded-full text-nav font-bold whitespace-nowrap cursor-pointer transition-colors before:absolute before:inset-x-0 before:inset-y-1 before:-z-10 before:rounded-full before:transition-colors focus-visible:-outline-offset-2';
const PILL_IDLE_CLASS =
  'text-muted hover:text-foreground hover:before:bg-zinc-100 dark:hover:before:bg-zinc-800 aria-expanded:text-foreground aria-expanded:before:bg-zinc-100 dark:aria-expanded:before:bg-zinc-800';
const PILL_CURRENT_CLASS =
  'text-brand-brown dark:text-brand-yellow before:bg-brand-yellow/14 dark:before:bg-brand-yellow/20';

const MENU_ITEM_CLASS =
  'flex w-full min-h-11 items-center gap-(--space-150) px-(--space-150) rounded-lg text-meta font-bold cursor-pointer transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800';
const MENU_HEADING_CLASS =
  'px-(--space-150) pt-(--space-100) pb-(--space-050) text-note font-bold text-muted';

function SiteNav({ pathname, className }: { pathname: string; className: string }) {
  return (
    <nav aria-label="站內頁面" className={className}>
      {PAGES.map(({ href, label, childPath }) => {
        // 本頁標 page，底下的內頁（單集、單篇、專題）標 true
        const current = pathname === href ? 'page' : pathname.startsWith(childPath) ? 'true' : undefined;
        return (
          <Link
            key={href}
            href={href}
            aria-current={current}
            className={`${PILL_CLASS} px-1 min-[375px]:px-1.5 min-[430px]:px-(--space-100) min-[51rem]:px-(--space-150) ${current ? PILL_CURRENT_CLASS : PILL_IDLE_CLASS}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function ExternalItem({ href, label, name, icon }: { href: string; label: string; name: string; icon: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${name}（另開分頁）`}
      className={`${MENU_ITEM_CLASS} focus-visible:-outline-offset-2`}
    >
      {icon}
      {label}
      <ArrowUpRight size={14} aria-hidden="true" className="ml-auto shrink-0 text-muted" />
    </a>
  );
}

function SettingSwitch({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    // 真正的 checkbox 看不見，焦點框改畫在整列上
    <label className={`${MENU_ITEM_CLASS} relative justify-between has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-brand-ochre`}>
      {label}
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={onChange} />
      <span
        aria-hidden="true"
        className="relative h-6 w-11 shrink-0 rounded-full bg-zinc-500 transition-colors peer-checked:bg-brand-ochre after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5 dark:peer-checked:after:bg-brand-ink"
      />
    </label>
  );
}

// 按鈕＋下拉面板。面板對齊外層那一列（relative）的右緣，所以這裡的包裝不能設 relative
function HeaderMenu({ id, label, className, trigger, children }: { id: string; label: string; className: string; trigger: (open: boolean) => ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const closeAndReturnFocus = () => {
    setOpen(false);
    buttonRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Element;
      if (wrapperRef.current?.contains(target)) return;
      setOpen(false);
      // 點到別的按鈕或連結時，焦點留給對方；點空白處才還給選單按鈕（等瀏覽器處理完這次點擊的焦點）
      if (!target.closest('a, button, input, select, textarea, label, [tabindex]')) {
        setTimeout(() => buttonRef.current?.focus({ preventScroll: true }), 0);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeAndReturnFocus();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  // Tab 走出選單就收起來
  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  };

  return (
    <div ref={wrapperRef} onBlur={handleBlur}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        title={label}
        className={`${PILL_CLASS} ${PILL_IDLE_CLASS} ${className}`}
      >
        {trigger(open)}
      </button>
      <div
        id={id}
        hidden={!open}
        onClick={(event) => { if ((event.target as Element).closest('a')) closeAndReturnFocus(); }}
        className="absolute right-0 top-full mt-(--space-050) w-68 max-w-full max-h-[calc(100dvh-var(--header-h)-var(--space-100))] overflow-y-auto overscroll-contain p-(--space-100) bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl"
      >
        {children}
      </div>
    </div>
  );
}

export default function Header({ hostSns }: { hostSns?: MemberSns }) {
  const { theme, setTheme } = useTheme();
  const { isFocusMode, toggleFocusMode } = useFocusMode();
  const { showCalendar, setShowCalendar } = useHomeLayout();
  const pathname = usePathname();
  const isHome = pathname === '/';
  const mounted = useHydrated();

  const snsItems = hostSns
    ? [
        { href: hostSns.x, label: 'X', icon: <XIcon size={16} /> },
        { href: hostSns.instagram, label: 'Instagram', icon: <InstagramIcon size={16} /> },
        ...(hostSns.tiktok ? [{ href: hostSns.tiktok, label: 'TikTok', icon: <TikTokIcon size={16} /> }] : []),
        { href: hostSns.showroom, label: 'SHOWROOM', icon: <Radio size={16} aria-hidden="true" /> },
      ]
    : [];

  // 左右內距跟著各頁的內文走，站名、站內頁文字和內文才會在同一條左緣
  // 單集與專訪是閱讀頁（READING_PAGE），其他頁是瀏覽頁（BrowsePage）
  const isReading = pathname.startsWith('/episodes/') || (pathname.startsWith('/articles/') && !pathname.startsWith('/articles/topics/'));
  const gutterClass = isHome ? 'px-6' : isReading ? 'px-4 lg:px-6' : 'px-4 sm:px-6';

  return (
    <>
      <header className="w-full h-(--header-h) border-b border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-xl sticky top-0 z-[var(--z-sticky)] has-[button[aria-expanded=true]]:z-[calc(var(--z-sticky)+2)]">
        <div className={`max-w-6xl h-full mx-auto ${gutterClass}`}>
          <div className="relative max-w-4xl lg:max-w-none h-full mx-auto flex items-center">
            <Link href="/" className="shrink-0 h-11 inline-flex items-center text-hero-brand font-black tracking-tight whitespace-nowrap">
              <span>
                逢田 珠里依の{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-yellow to-brand-brown">
                  SHOWROOM
                </span>
              </span>
            </Link>
            {isHome && (
              <p className="hidden xl:block ml-(--space-150) text-note text-muted whitespace-nowrap">
                非公式內容紀錄
              </p>
            )}

            <SiteNav pathname={pathname} className="hidden min-[51rem]:flex ml-auto mr-(--space-150) lg:mr-7" />

            <div className="flex items-center gap-(--space-050) lg:gap-(--space-150) max-[51rem]:ml-auto">
              <HeaderMenu
                id="header-external-menu"
                label="外部連結"
                className="gap-1.5 px-(--space-100) min-[375px]:px-(--space-150)"
                trigger={(open) => (
                  <>
                    <span>外部<span className="hidden lg:inline">連結</span></span>
                    <ChevronDown size={14} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
                  </>
                )}
              >
                {snsItems.length > 0 && (
                  <>
                    <p className={MENU_HEADING_CLASS}>逢田珠里依的官方帳號</p>
                    {snsItems.map((item) => (
                      <ExternalItem key={item.label} {...item} name={`逢田珠里依 ${item.label}`} />
                    ))}
                  </>
                )}
                <p className={MENU_HEADING_CLASS}>直播存檔</p>
                <ExternalItem href={PLAYLIST_URL} label="YouTube 影片清單" name="YouTube 影片清單" icon={<YouTubeIcon size={16} />} />
              </HeaderMenu>

              <HeaderMenu
                id="header-settings-menu"
                label="設定"
                className="w-11 before:inset-x-1"
                trigger={(open) => <Settings size={20} aria-hidden="true" className={open ? 'animate-spin-slow' : ''} />}
              >
                <p className={MENU_HEADING_CLASS}>排版與主題設定</p>
                {isHome ? (
                  <SettingSwitch label="月曆選日區" checked={showCalendar} onChange={() => setShowCalendar(!showCalendar)} />
                ) : (
                  <SettingSwitch label="發光特效" checked={isFocusMode} onChange={toggleFocusMode} />
                )}
                <SettingSwitch label="亮色主題" checked={mounted && theme === 'light'} onChange={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
              </HeaderMenu>
            </div>
          </div>
        </div>
      </header>

      {/* 手機放不下一列，站內頁排在站名下面、跟著頁面捲走。往左推一個按鈕內距，讓文字（不是底色）對齊左緣 */}
      <div className="min-[51rem]:hidden border-b border-zinc-200 dark:border-zinc-800">
        <div className={gutterClass}>
          <SiteNav pathname={pathname} className="flex -mx-1 min-[375px]:-mx-1.5 min-[430px]:-mx-(--space-100)" />
        </div>
      </div>
    </>
  );
}
