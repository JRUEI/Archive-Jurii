import type { Metadata } from 'next';
import Link from 'next/link';
import { getMembersData, getAge, type Member } from '@/lib/members';
import { getPortraits, getSongs } from '@/lib/songs';
import { breakable } from '@/lib/topics';
import MemberSnsLinks from '@/components/MemberSnsLinks';
import OfficialLinks from '@/components/OfficialLinks';
import { BrowsePage, CARD, LEAD_IMAGE, LeadCard, MUTED, PROSE, SectionHeading, SideHeading, TAG, Words } from '@/components/PageParts';
import VideoThumb, { Portrait } from '@/components/VideoThumb';

export const metadata: Metadata = {
  title: '≒JOY 成員介紹 — 逢田珠里依｜SHOWROOM',
  description: '≒JOY（ニアリーイコールジョイ）12 位成員的漢字名、讀音、暱稱、中文譯名與生日，以及團體和各成員的官方網站、X、Instagram、TikTok、SHOWROOM 連結。',
};

function formatBirthday(birthday: string) {
  const [, month, day] = birthday.split('-');
  return `${Number(month)}/${Number(day)}`;
}

function formatDebut(debut: string) {
  const [year, month] = debut.split('-');
  return `${year} 年 ${Number(month)} 月`;
}

const birthdayText = (member: Member) => `${formatBirthday(member.birthday)}（${getAge(member.birthday)} 歲）`;

/** 臉在照片上緣往下一點，方框往下移，頭頂留的空間才不會太多 */
const FACE = '[&>img]:-translate-y-[3.56%]';

export default function MembersPage() {
  const { group, sources, members } = getMembersData();
  const buildYear = new Date().getFullYear();
  const host = members.find((member) => member.isHost);
  const others = members.filter((member) => member !== host);
  const portraits = getPortraits();
  const centerSongs = getSongs().songs.filter((song) => song.jurii === 'center');

  return (
    <BrowsePage>
      <header className="mb-6">
        <h1 className="text-title">{group.name} 成員介紹</h1>
        <p className={`mt-1 text-meta ${MUTED}`}>{group.reading}</p>
        <p className={`mt-2 max-w-[40em] ${PROSE}`}>
          {group.producer}製作，繼 {group.siblings.join('、')} 之後的第三組同門團體，通稱「{group.alias}」。{formatDebut(group.revealed)}公開 {members.length} 位成員，{formatDebut(group.debut)}以迷你專輯《{group.debutWork}》出道。直播裡大家多半互叫暱稱，這頁整理每位成員的本名、讀音、中文譯名與官方帳號。
        </p>
        <div className="mt-2">
          <OfficialLinks links={group.links} />
        </div>
      </header>

      {host && (
        <section aria-label="本站主角">
          <LeadCard
            image={<Portrait id={portraits[host.name]} name={host.name} sizes="(min-width: 768px) 300px, 100vw" className={`max-md:aspect-square md:mx-auto md:aspect-4/5 md:w-[300px] ${LEAD_IMAGE} ${FACE}`} />}
            left={
              <>
                <SideHeading>基本資料</SideHeading>
                <dl>
                  {[
                    ['暱稱', host.nicknames.join('、')],
                    ['生日', birthdayText(host)],
                    ['羅馬字', host.romaji],
                  ].map(([name, value]) => (
                    <div key={name} className="mt-3">
                      <dt className={`text-meta ${MUTED}`}>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                  {centerSongs.length > 0 && (
                    <div className="mt-3">
                      <dt className={`text-meta ${MUTED}`}>擔任 center 的歌</dt>
                      {centerSongs.map((song) => (
                        <dd key={song.slug} className="mt-1">
                          <Link href="/songs?jurii=center" className="group flex items-center gap-3.5 rounded-[10px]">
                            {song.video && (
                              <span className="w-30 shrink-0">
                                <VideoThumb id={song.video.id} />
                              </span>
                            )}
                            <span className="min-w-0 text-body font-bold transition-colors group-hover:text-brand-ochre dark:group-hover:text-brand-yellow">
                              <Words parts={breakable(song.title)} />
                            </span>
                          </Link>
                        </dd>
                      ))}
                    </div>
                  )}
                </dl>
              </>
            }
            right={
              <>
                <SideHeading>官方帳號</SideHeading>
                <MemberSnsLinks sns={host.sns} name={host.name} labelled />
              </>
            }
          >
            <p className={`mt-3 text-meta md:mt-3.5 ${MUTED}`}>{host.kana}</p>
            <h2 className="mt-1 text-section">{host.name}</h2>
            <p className="mt-1 text-zinc-700 dark:text-zinc-300">本站主角</p>
          </LeadCard>
        </section>
      )}

      <section className="mt-9 md:mt-11">
        <SectionHeading note={`${others.length} 名`}>其他成員</SectionHeading>
        <div className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3 min-[68.75rem]:grid-cols-4">
          {others.map((member) => (
            <article key={member.name} className={`overflow-hidden ${CARD}`}>
              <Portrait id={portraits[member.name]} name={member.name} sizes="(min-width: 768px) 280px, 50vw" className={`aspect-4/5 ${FACE}`} />
              <div className="px-3 pt-2.5 pb-1 md:px-4 md:pt-3.5 md:pb-2">
                <h3 className="text-item">
                  {member.name}
                  <span className={`text-meta font-normal max-md:block md:ml-2 ${TAG}`}>{member.zh}</span>
                </h3>
                <p className={`text-meta ${MUTED}`}>{member.kana}</p>
                <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 text-meta">
                  <dt className={MUTED}>暱稱</dt>
                  <dd>{member.nicknames.join('、')}</dd>
                  <dt className={MUTED}>生日</dt>
                  <dd>{birthdayText(member)}</dd>
                </dl>
                <div className="mt-1">
                  <MemberSnsLinks sns={member.sns} name={member.name} />
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <footer className={`mt-8 text-meta leading-reading ${MUTED}`}>
        <p>
          年齡以網站建置時間（{buildYear} 年）計算，官方連結取自官方 PROFILE 頁。照片是官方 YouTube 短片的縮圖。本頁為非官方粉絲整理，內容與 {group.name} 官方及所屬事務所無關。
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-5">
          資料來源
          {[{ label: `${group.name} 官方網站`, url: group.officialUrl }, ...sources]
            .filter((source, index, list) => list.findIndex((item) => item.url === source.url) === index)
            .map((source) => (
              <a
                key={source.url}
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center underline decoration-zinc-300 underline-offset-4 hover:text-foreground dark:decoration-zinc-700"
              >
                {source.label}
              </a>
            ))}
        </div>
      </footer>
    </BrowsePage>
  );
}
