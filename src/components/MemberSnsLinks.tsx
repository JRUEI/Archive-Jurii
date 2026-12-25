import { Radio } from 'lucide-react';
import type { MemberSns } from '@/lib/members';
import { InstagramIcon, TikTokIcon, XIcon } from '@/components/BrandIcons';
import { MUTED, TEXT_BUTTON } from './PageParts';

const SERVICES = [
  { key: 'x', label: 'X', Icon: XIcon },
  { key: 'instagram', label: 'Instagram', Icon: InstagramIcon },
  { key: 'tiktok', label: 'TikTok', Icon: TikTokIcon },
  { key: 'showroom', label: 'SHOWROOM', Icon: Radio },
] as const;

/** 成員的官方帳號。labelled 給主角那張大卡，圖示旁邊寫出名稱；其他人只放圖示，點擊範圍 44 */
export default function MemberSnsLinks({ sns, name, labelled = false }: { sns: MemberSns; name: string; labelled?: boolean }) {
  return (
    <div className={labelled ? '-ml-3 flex flex-wrap' : '-ml-3.5 flex'}>
      {SERVICES.map(({ key, label, Icon }) => {
        const url = sns[key];
        if (!url) return null;
        return (
          <a
            key={key}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            title={`${name} ${label}`}
            aria-label={`${name} ${label}`}
            className={
              labelled
                ? TEXT_BUTTON
                : `inline-flex size-11 items-center justify-center rounded-[10px] transition-colors hover:bg-brand-yellow/14 hover:text-foreground ${MUTED}`
            }
          >
            <Icon size={16} />
            {labelled && label}
          </a>
        );
      })}
    </div>
  );
}
