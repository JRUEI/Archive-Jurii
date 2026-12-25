import { ArrowUpRight } from 'lucide-react';
import type { OfficialLink } from '@/lib/members';
import { TEXT_BUTTON } from './PageParts';

export default function OfficialLinks({ links }: { links: OfficialLink[] }) {
  return (
    <div className="-ml-3 flex flex-wrap">
      {links.map((link) => (
        <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" aria-label={`≒JOY ${link.label}`} className={TEXT_BUTTON}>
          {link.label}
          <ArrowUpRight size={16} aria-hidden="true" className="shrink-0" />
        </a>
      ))}
    </div>
  );
}
