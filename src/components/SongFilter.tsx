'use client';

import { X } from 'lucide-react';
import type { Song, SongFacet } from '@/lib/songs-types';
import { MUTED, OUTLINE_BUTTON, RULE, SOLID_BUTTON, TAG_ON_TINT } from './PageParts';
import { UNVERIFIED } from './SongCard';
import { Portrait } from './VideoThumb';

/** 一首歌在某個分類項目底下算哪幾類。有的歌同時算兩類（雙 center、擔任 center 也算有參加） */
export function facetValues(facet: SongFacet, song: Song): string[] {
  if (facet.field === 'centers') return song.centers.length ? song.centers : [UNVERIFIED];
  const value = String(song[facet.field]);
  if (!Array.isArray(facet.options)) return [value];
  return facet.options.filter((option) => (option.match ?? [option.id]).includes(value)).map((option) => option.id);
}

export function matches(song: Song, facets: SongFacet[], params: URLSearchParams, except?: SongFacet) {
  return facets.every((facet) => {
    const picked = params.get(facet.field);
    return facet === except || !picked || facetValues(facet, song).includes(picked);
  });
}

/** 選項與筆數。筆數照其他已選的條件算；順序和有哪些選項看全部的歌，選了別的條件也不會跳位置 */
export function facetOptions(facet: SongFacet, songs: Song[], facets: SongFacet[], params: URLSearchParams) {
  const totals = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const song of songs) {
    const hit = matches(song, facets, params, facet);
    for (const value of facetValues(facet, song)) {
      totals.set(value, (totals.get(value) ?? 0) + 1);
      if (hit) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  const known = Array.isArray(facet.options) ? facet.options : undefined;
  const ids = known
    ? known.map((option) => option.id).filter((id) => totals.has(id))
    : [...totals.keys()].sort((a, b) => {
        if (a === UNVERIFIED || b === UNVERIFIED) return a === UNVERIFIED ? 1 : -1;
        return facet.options === 'values-desc' ? b.localeCompare(a) : totals.get(b)! - totals.get(a)!;
      });
  return ids.map((id) => ({ id, label: known?.find((option) => option.id === id)?.label ?? id, count: counts.get(id) ?? 0 }));
}

/** 每一組選項的排法；沒寫到的四個一列、手機兩個一列 */
const GROUP_GRID: Partial<Record<SongFacet['field'], string>> = {
  jurii: 'grid-cols-3',
  year: 'grid-cols-3 md:grid-cols-5',
  centers: 'grid-cols-2 md:grid-cols-3',
};

/** 篩選視窗的內容。一點就套用，數字跟著變；底下的按鈕只是關掉視窗去看結果 */
export default function SongFilter({ songs, facets, params, portraits, total, onToggle, onClear, onClose }: { songs: Song[]; facets: SongFacet[]; params: URLSearchParams; portraits: Record<string, string>; total: number; onToggle: (field: string, id: string) => void; onClear: () => void; onClose: () => void }) {
  // 珠里依放最前面，其他照分類檔的順序
  const ordered = [...facets.filter((facet) => facet.field === 'jurii'), ...facets.filter((facet) => facet.field !== 'jurii')];
  const picked = facets.some((facet) => params.get(facet.field));
  return (
    <>
      <div className={`flex items-center justify-between border-b py-2 pr-2 pl-4 md:pl-6 ${RULE}`}>
        <h2 className="text-item">篩選歌曲</h2>
        <button type="button" onClick={onClose} aria-label="關閉" className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full transition-colors hover:text-brand-ochre dark:hover:text-brand-yellow">
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 md:px-6 md:pb-5">
        {ordered.map((facet) => {
          const people = facet.field === 'centers';
          const host = facet.field === 'jurii';
          return (
            <div key={facet.field} role="group" aria-label={facet.label}>
              <h3 className="mt-4.5 mb-2 text-body font-bold">{facet.label}</h3>
              <div className={`grid gap-2 ${GROUP_GRID[facet.field] ?? 'grid-cols-2 md:grid-cols-4'}`}>
                {facetOptions(facet, songs, facets, params).map(({ id, label, count }) => {
                  const on = params.get(facet.field) === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={on}
                      // 選中的就算 0 首也要按得到，才取消得掉
                      disabled={!on && count === 0}
                      onClick={() => onToggle(facet.field, id)}
                      className={`flex min-h-12 cursor-pointer items-center gap-2 border text-left text-meta font-bold transition-colors disabled:cursor-default disabled:opacity-40 ${people ? 'rounded-full py-1 pr-3.5 pl-1.5' : 'rounded-xl px-3 py-2 md:px-3.5'} ${host ? 'max-md:flex-col max-md:items-start max-md:gap-0 md:min-h-16 md:text-body' : ''} ${
                        on ? `border-brand-yellow bg-brand-yellow/14 ${TAG_ON_TINT}` : `enabled:hover:border-brand-yellow dark:enabled:hover:border-brand-yellow ${RULE}`
                      }`}
                    >
                      {people && <Portrait id={portraits[id]} name={id === UNVERIFIED ? '?' : id} className="size-10 rounded-full" />}
                      <span className="min-w-0">{label}</span>
                      <span className={`font-normal tabular-nums ${host ? 'text-meta md:ml-auto' : 'ml-auto'} ${on ? '' : MUTED}`}>{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className={`flex justify-end gap-2 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:px-6 ${RULE}`}>
        <button type="button" onClick={onClear} disabled={!picked} className={OUTLINE_BUTTON}>
          清除
        </button>
        <button type="button" onClick={onClose} disabled={total === 0} className={`${SOLID_BUTTON} max-md:flex-1 md:min-w-50`}>
          {total ? `看 ${total} 首` : '沒有符合的歌'}
        </button>
      </div>
    </>
  );
}
