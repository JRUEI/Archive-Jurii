import type { GroupEvent, HistoryItem, HistorySong } from '@/lib/song-pages-types';
import JumpNav from './JumpNav';
import { MUTED, RULE } from './PageParts';
import SongTile from './SongTile';

/** 一首歌在長卷上佔多大。手機兩欄、桌機十二欄 */
type Shape = 'host' | 'full' | 'lead' | 'pair' | 'beside' | 'half' | 'third';

const SHAPE: Record<Shape, { cell: string; picture: string }> = {
  // 珠里依 center 的歌
  host: { cell: 'col-span-2 md:col-span-12', picture: 'aspect-video md:aspect-2/1' },
  // 湊不成一列、只有自己一首
  full: { cell: 'col-span-2 md:col-span-12', picture: 'aspect-2/1 md:aspect-12/5' },
  // 主打歌跨兩列，右邊剛好疊兩張
  lead: { cell: 'col-span-2 md:col-span-8 md:row-span-2', picture: 'aspect-video md:aspect-auto md:h-full' },
  // 主打歌旁邊只有一首時，那一首拉到跟它一樣高
  pair: { cell: 'col-span-2 md:col-span-8', picture: 'aspect-video' },
  beside: { cell: 'md:col-span-4', picture: 'aspect-video md:aspect-auto md:h-full' },
  half: { cell: 'md:col-span-6', picture: 'aspect-video' },
  third: { cell: 'md:col-span-4', picture: 'aspect-video' },
};

interface Placed {
  song: HistorySong;
  shape: Shape;
  /** 手機兩欄湊不成對，自己佔滿一列 */
  alone: boolean;
}

/** 兩個大事之間的歌排成一塊，不留空格 */
function placeSongs(songs: HistorySong[]): Placed[] {
  const placed: Placed[] = [];
  let index = 0;
  while (index < songs.length) {
    const song = songs[index];
    const isLead = song.isLead && !song.isHostCenter;
    if (song.isHostCenter) {
      placed.push({ song, shape: 'host', alone: true });
      index += 1;
      continue;
    }
    let end = index + Number(isLead);
    while (end < songs.length && !songs[end].isLead && !songs[end].isHostCenter) end += 1;
    const small = songs.slice(index + Number(isLead), end);
    if (isLead) placed.push({ song, shape: (['full', 'pair'] as const)[small.length] ?? 'lead', alone: true });
    const beside = isLead ? Math.min(small.length, 2) : 0;
    const rest = small.length - beside;
    // 三張一列；剩兩張各佔一半，剩一張就跟前三張改成兩列兩張
    const halves = rest % 3 === 2 ? 2 : rest % 3 === 1 && rest > 1 ? 4 : 0;
    small.forEach((item, n) => {
      const shape: Shape = n < beside ? (beside === 1 ? 'beside' : 'third') : rest === 1 ? 'full' : n >= small.length - halves ? 'half' : 'third';
      placed.push({ song: item, shape, alone: small.length % 2 === 1 && n === small.length - 1 });
    });
    index = end;
  }
  return placed;
}

/** follows：前一塊也是大事，兩塊共用一條線 */
function EventBand({ event, follows }: { event: GroupEvent; follows: boolean }) {
  return (
    <div className={`border-b py-5 md:py-6 ${follows ? '-mt-5 md:-mt-6' : 'border-t'} ${RULE}`}>
      <p className="font-mono text-body font-bold tracking-tight tabular-nums md:text-item">
        {event.date.slice(5).replace('-', '/')}
      </p>
      <h4 className="mt-0.5 text-section">{event.label}</h4>
      {!event.label.includes(event.title) && <p className="mt-0.5 text-body font-bold">{event.title}</p>}
      <p className={`text-body ${MUTED}`}>{event.text}</p>
    </div>
  );
}

type Block = { songs: HistorySong[] } | { event: GroupEvent };

function toBlocks(items: HistoryItem[]): Block[] {
  const blocks: Block[] = [];
  for (const item of items) {
    const last = blocks.at(-1);
    if (item.type === 'event') blocks.push({ event: item.event });
    else if (last && 'songs' in last) last.songs.push(item.song);
    else blocks.push({ songs: [item.song] });
  }
  return blocks;
}

const yearOf = (item: HistoryItem) => (item.type === 'song' ? item.song.year : item.event.date.slice(0, 4));

/** 大圖長卷：一年一段，新的在前，歌跟歌之間夾著團體大事 */
export default function SongHistory({ items }: { items: HistoryItem[] }) {
  const years = [...new Set(items.map(yearOf))];
  const songCount = items.filter((item) => item.type === 'song').length;
  return (
    <section className="mt-9 md:mt-11">
      <h2 className="flex items-baseline gap-3.5 text-section">
        從最新往回看
        <span className={`text-body font-normal ${MUTED}`}>共 {songCount} 首</span>
      </h2>
      <JumpNav label="跳到年份" className="max-md:-mx-4 max-md:px-0.5 max-md:sm:-mx-6 max-md:sm:px-2.5" items={years.map((year) => ({ id: `year-${year}`, label: year }))} />
      {years.map((year) => {
        const own = items.filter((item) => yearOf(item) === year);
        return (
          <section key={year} id={`year-${year}`} tabIndex={-1} className="scroll-mt-16 pt-2.5 outline-none not-first-of-type:mt-7 md:scroll-mt-[calc(var(--header-h)+60px)] md:pt-4 md:not-first-of-type:mt-9 [&_a]:scroll-mt-36">
            <h3 className="mb-2.5 flex items-baseline gap-x-3.5 text-section md:mb-3.5">
              <span className="font-mono tracking-tight tabular-nums">{year}</span>
              <span className={`text-meta font-normal ${MUTED}`}>{own.filter((item) => item.type === 'song').length} 首</span>
            </h3>
            <div className="grid gap-5 md:gap-6">
              {toBlocks(own).map((block, index, blocks) =>
                'event' in block ? (
                  <EventBand key={block.event.date} event={block.event} follows={index > 0 && 'event' in blocks[index - 1]} />
                ) : (
                  <div key={block.songs[0].slug} className="grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-12 md:gap-4">
                    {placeSongs(block.songs).map(({ song, shape, alone }) => (
                      <SongTile
                        key={song.slug}
                        song={song}
                        shape={SHAPE[shape].picture}
                        large={shape !== 'third' && shape !== 'beside'}
                        // 直的格子要用沒有上下黑邊的那張圖
                        sharp={shape === 'beside'}
                        stacked={!alone}
                        className={`${SHAPE[shape].cell} ${alone ? 'max-md:col-span-2' : ''} ${song.isHostCenter ? 'my-1 outline-3 outline-offset-2 outline-brand-yellow' : ''}`}
                      />
                    ))}
                  </div>
                ),
              )}
            </div>
          </section>
        );
      })}
    </section>
  );
}
