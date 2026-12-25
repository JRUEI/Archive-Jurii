'use client';

import { useMemo, useSyncExternalStore } from 'react';
import type {} from './stash-query';

/* 篩選、分頁、播放中的影片都記在網址的 ? 後面，複製網址就能分享，上一頁也回得去。
   沒有直接用 useSearchParams：靜態匯出時整頁會變成只在瀏覽器才畫，開頁先看到空白。
   這裡預先輸出預設畫面，到了瀏覽器再套用網址上的條件 */

const readSearch = () => window.__stashedQuery ?? window.location.search;

const listeners = new Set<() => void>();

/** 網址被別的地方改了（例如 Next 的連結），通知用到 useQuery 的元件重讀 */
export function notifyQueryChange() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}

export function useQuery() {
  const search = useSyncExternalStore(subscribe, readSearch, () => '');
  return useMemo(() => new URLSearchParams(search), [search]);
}

export type QueryChanges = Record<string, string | undefined>;

/** 目前的條件加上 changes 之後的網址。undefined 或空字串代表拿掉 */
export function queryHref(params: URLSearchParams, changes: QueryChanges) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  const text = next.toString();
  return text ? `?${text}` : '?';
}

/** 只帶自己的狀態。連 Next 內部的一起帶，它會當成自己寫的，就不跟著更新目前網址 */
const ownState = () => ({ player: window.history.state?.player });

/** 把開頁時收起來的條件放回網址，見 stash-query.ts。等一輪是因為 Next 要先接手 history，才會跟著更新 */
export function restoreStashedQuery() {
  setTimeout(() => {
    const stashed = window.__stashedQuery;
    if (!stashed) return;
    delete window.__stashedQuery;
    window.history.replaceState(ownState(), '', window.location.pathname + stashed + window.location.hash);
    notifyQueryChange();
  }, 0);
}

/** push：上一頁會退回這一步之前。replace：只更新網址，不多一筆紀錄（展開、收合用） */
export function setQuery(changes: QueryChanges, mode: 'push' | 'replace' = 'push', state: object = {}) {
  const href = queryHref(new URLSearchParams(readSearch()), changes);
  const url = window.location.pathname + (href === '?' ? '' : href);
  if (mode === 'push') window.history.pushState(state, '', url);
  else window.history.replaceState(ownState(), '', url);
  notifyQueryChange();
}
