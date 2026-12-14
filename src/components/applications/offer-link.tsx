import { ExternalLink } from 'lucide-react';
import type { SyntheticEvent } from 'react';
import { cn } from '@/lib/cn';
import { hostname } from '@/lib/format';
import { t } from '@/lib/i18n';

interface OfferLinkProps {
  url: string;
  className?: string;
}

/** N'ouvre ni la fiche ni le glisser-déposer. */
const stop = (e: SyntheticEvent) => e.stopPropagation();

export function OfferLink({ url, className }: OfferLinkProps) {
  const host = hostname(url);
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={stop}
      onPointerDown={stop}
      onKeyDown={stop}
      title={t('Ouvrir l’offre : {0}', url)}
      aria-label={t('Ouvrir l’offre sur {0}', host)}
      className={cn('inline-flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-accent transition hover:bg-accent/10', className)}
    >
      <ExternalLink className="size-3 shrink-0" />
      <span className="truncate">{host}</span>
    </a>
  );
}
