'use client';

import { useEffect, useRef } from 'react';
import { coverSong, formatDate, type Issue, type Release } from '@/lib/songs-types';
import { MUTED, RULE, TAG_ON_TINT } from './PageParts';
import VideoThumb from './VideoThumb';

const ITEM = 'w-full cursor-pointer rounded-xl p-1.5 text-left transition-colors focus-visible:-outline-offset-2';

/** 標題裡的「副標」整段一起換行，不從中間拆開 */
export function DiscTitle({ title }: { title: string }) {
  const at = title.indexOf('「');
  if (at <= 0) return title;
  return (
    <>
      <span className="inline-block">{title.slice(0, at)}</span>
      <span className="inline-block">{title.slice(at)}</span>
    </>
  );
}

/** 「跳到發行」的內容：單曲和專輯是主角（縮圖），配信收成小項，演唱會 DVD／BD 另成一區 */
export default function ReleaseJump({ years, discs, current, onPick }: { years: { year: string; issues: Issue[] }[]; discs: Release[]; current?: string; onPick: (slug: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);

  // 手機一屏放不下，打開時直接捲到正在看的那張
  useEffect(() => {
    ref.current!.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
  }, []);

  const itemProps = (slug: string) => ({
    type: 'button' as const,
    'aria-current': slug === current || undefined,
    onClick: () => onPick(slug),
    className: `${ITEM} ${slug === current ? 'bg-brand-yellow/14' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'}`,
  });
  const here = (slug: string) => slug === current && <span className={`ml-2 font-bold ${TAG_ON_TINT}`}>正在看</span>;

  return (
    <div ref={ref} className="pb-2 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
      <div>
        {years.map(({ year, issues }) => {
          const majors = issues.filter((issue) => issue.release);
          const digitals = issues.filter((issue) => !issue.release);
          // 桌機一列三張；最後一列有空位時，配信就填在旁邊
          const beside = majors.length % 3;
          return (
            <section key={year} aria-label={`${year} 年`} className={`border-t py-3 md:grid md:grid-cols-[5.5rem_minmax(0,1fr)] ${RULE}`}>
              <h3 className="text-section tabular-nums max-md:mb-1 md:pt-1">{year}</h3>
              <div className="-mx-1.5 grid items-start gap-x-2 gap-y-1 md:grid-cols-3">
                {majors.map((issue) => {
                  const video = coverSong(issue).video;
                  return (
                    <button key={issue.slug} {...itemProps(issue.slug)}>
                      <span className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-3 md:block">
                        {video ? <VideoThumb id={video.id} shape="mini" /> : <span />}
                        <span className="block md:mt-1.5">
                          <span className="block text-item md:text-body md:font-bold">{issue.title}</span>
                          <span className={`block text-note tabular-nums ${MUTED}`}>
                            <span className={`mr-2 font-bold ${TAG_ON_TINT}`}>{issue.label}</span>
                            {formatDate(issue.date).slice(5)}
                            {here(issue.slug)}
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}
                {digitals.length > 0 && (
                  <div className={`grid grid-cols-2 content-start items-start gap-x-2 gap-y-1 ${beside === 1 ? 'md:col-span-2' : beside === 2 ? 'md:grid-cols-1' : 'md:col-span-3 md:grid-cols-3'}`}>
                    {digitals.map((issue) => (
                      <button key={issue.slug} {...itemProps(issue.slug)}>
                        <span className="block text-meta font-bold">{issue.title}</span>
                        <span className={`block text-note tabular-nums ${MUTED}`}>
                          {issue.label} {formatDate(issue.date).slice(5)}
                          {here(issue.slug)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {discs.length > 0 && (
        <section aria-label="演唱會 DVD／BD" className={`border-t py-3 lg:border-l lg:pl-6 ${RULE}`}>
          <h3 className="mb-1 text-item md:pt-1">演唱會 DVD／BD</h3>
          <div className="-mx-1.5 grid content-start items-start gap-x-2 gap-y-1 md:max-lg:grid-cols-2">
            {discs.map((disc) => (
              <button key={disc.slug} {...itemProps(disc.slug)}>
                <span className="block text-meta font-bold"><DiscTitle title={disc.title} /></span>
                <span className={`block text-note tabular-nums ${MUTED}`}>
                  {formatDate(disc.date)}
                  {here(disc.slug)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
