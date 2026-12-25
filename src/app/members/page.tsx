import type { Metadata } from 'next';
import { getMembersData, getAge, type Member } from '@/lib/members';
import MemberSnsLinks from '@/components/MemberSnsLinks';
import OfficialLinks from '@/components/OfficialLinks';
import { BrowsePage, MUTED, PROSE, RULE, SectionHeading, TAG } from '@/components/PageParts';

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

function MemberFacts({ member }: { member: Member }) {
  return (
    <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-meta md:mt-3">
      <dt className={MUTED}>暱稱</dt>
      <dd>{member.nicknames.join('、')}</dd>
      <dt className={MUTED}>生日</dt>
      <dd>
        {formatBirthday(member.birthday)}（{getAge(member.birthday)} 歲）
      </dd>
    </dl>
  );
}

export default function MembersPage() {
  const { group, sources, members } = getMembersData();
  const buildYear = new Date().getFullYear();
  const host = members.find((member) => member.isHost);
  const others = members.filter((member) => member !== host);

  return (
    <BrowsePage>
      <header className="mb-8 md:mb-(--space-500)">
        <h1 className="text-title">{group.name} 成員介紹</h1>
        <p className={`mt-1 text-meta ${MUTED}`}>{group.reading}</p>
        <p className={`mt-2 max-w-[40em] ${PROSE}`}>
          {group.producer}製作，繼 {group.siblings.join('、')} 之後的第三組同門團體，通稱「{group.alias}」。{formatDebut(group.revealed)}公開 {members.length} 位成員，{formatDebut(group.debut)}以迷你專輯《{group.debutWork}》出道。直播裡大家多半互叫暱稱，這頁整理每位成員的本名、讀音、中文譯名與官方帳號。
        </p>
        <div className="mt-4">
          <OfficialLinks links={group.links} />
        </div>
      </header>

      {host && (
        <section
          aria-label="本站主角"
          className="mb-10 grid grid-cols-1 items-center gap-x-10 gap-y-3 rounded-2xl border border-brand-yellow/60 bg-white p-5 dark:bg-zinc-900 md:grid-cols-[minmax(0,1fr)_auto] md:p-6"
        >
          <div>
            <h2 className="text-section">
              {host.name} <span className={`text-body font-bold ${TAG}`}>{host.zh}</span>
            </h2>
            <p className={`text-meta ${MUTED}`}>{host.kana}　本站主角</p>
            <MemberFacts member={host} />
          </div>
          <MemberSnsLinks sns={host.sns} name={host.name} labelled />
        </section>
      )}

      <section>
        <SectionHeading note={`${others.length} 名`}>其他成員</SectionHeading>
        {/* 手機一人一列、用細線分開；md 起變成卡片 */}
        <div className="mt-2 grid grid-cols-1 md:mt-4 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
          {others.map((member) => (
            <article
              key={member.name}
              className={`grid grid-cols-[minmax(0,1fr)_auto] items-center border-b py-4 md:block md:rounded-2xl md:border md:bg-white md:px-6 md:pt-5 md:pb-2 dark:md:bg-zinc-900 ${RULE}`}
            >
              <div>
                <div className="flex items-baseline gap-3 md:justify-between">
                  <h3 className="text-item">{member.name}</h3>
                  <span className={`text-body ${TAG}`}>{member.zh}</span>
                </div>
                <p className={`text-meta ${MUTED}`}>{member.kana}</p>
                <MemberFacts member={member} />
              </div>
              <div className="max-md:-mr-3.5 max-md:ml-3.5 md:mt-2">
                <MemberSnsLinks sns={member.sns} name={member.name} />
              </div>
            </article>
          ))}
        </div>
      </section>

      <footer className={`mt-8 text-meta leading-reading ${MUTED}`}>
        <p>
          年齡以網站建置時間（{buildYear} 年）計算，官方連結取自官方 PROFILE 頁。本頁為非官方粉絲整理，內容與 {group.name} 官方及所屬事務所無關。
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
