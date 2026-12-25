import { ArrowUpRight, Radio } from 'lucide-react';
import type { MemberSns } from '@/lib/members';
import { InstagramIcon, TikTokIcon, XIcon } from '@/components/BrandIcons';
import { MUTED, ROW_LINK } from './PageParts';

const SERVICES = [
  { key: 'x', label: 'X', Icon: XIcon },
  { key: 'instagram', label: 'Instagram', Icon: InstagramIcon },
  { key: 'tiktok', label: 'TikTok', Icon: TikTokIcon },
  { key: 'showroom', label: 'SHOWROOM', Icon: Radio },
] as const;

/** 成員的官方帳號。labelled 給主角那張大卡，一列一個、寫出名稱；其他人只放圖示，點擊範圍 44 */
export default function MemberSnsLinks({ sns, name, labelled = false }: { sns: MemberSns; name: string; labelled?: boolean }) {
  return (
    <ul className={labelled ? '-mx-1.5' : '-ml-3 flex md:-ml-3.5'}>
      {SERVICES.map(({ key, label, Icon }) => {
        const url = sns[key];
        if (!url) return null;
        return (
          <li key={key}>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              title={`${name} ${label}`}
              aria-label={`${name} ${label}`}
              className={
                labelled
                  ? `${ROW_LINK} min-h-11 items-center font-bold`
                  : `inline-flex h-11 w-[calc((50vw-26px)/4)] max-w-11 items-center justify-center rounded-[10px] transition-colors hover:bg-brand-yellow/14 hover:text-foreground md:w-11 ${MUTED}`
              }
            >
              <Icon size={18} />
              {labelled && (
                <>
                  <span className="text-foreground">{label}</span>
                  <ArrowUpRight size={16} aria-hidden="true" className={`ml-auto ${MUTED}`} />
                </>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
