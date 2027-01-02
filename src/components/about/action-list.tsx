import { ArrowRight, ArrowUpRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { TONES, type Tone } from '@/lib/tones';

/** Relief d'un élément cliquable : plus clair que la carte en sombre, ombré en clair. */
const RAISED = 'group relative rounded-xl bg-surface shadow-sm ring-1 ring-line transition hover:shadow-md dark:bg-subtle';
const LINK_FOCUS = 'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

function Badge({ icon: Icon, tone }: { icon: LucideIcon; tone: Tone }) {
  return (
    <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg transition-transform group-hover:scale-105', TONES[tone].solid)}>
      <Icon className="size-5" aria-hidden />
    </span>
  );
}

/** Ligne qui ouvre une page de l'application. */
export function PageRow({ icon, tone, to, title, detail }: { icon: LucideIcon; tone: Tone; to: string; title: string; detail: string }) {
  return (
    <li>
      <Link to={to} className={cn(RAISED, TONES[tone].hover, LINK_FOCUS, 'flex items-center gap-3 p-3')}>
        <Badge icon={icon} tone={tone} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-fg">{title}</span>
          <span className="block text-xs text-muted">{detail}</span>
        </span>
        <ArrowRight className="size-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-fg" aria-hidden />
      </Link>
    </li>
  );
}

interface ActionTileProps {
  icon: LucideIcon;
  tone: Tone;
  /** Adresse externe ou action : une seule des deux. */
  href?: string;
  onClick?: () => void;
  /** Bouton de la case, en plus du clic sur la case elle-même. */
  extra?: ReactNode;
  children: ReactNode;
}

/** Case entièrement cliquable : le lien ou le bouton est étendu à toute sa surface. */
export function ActionTile({ icon, tone, href, onClick, extra, children }: ActionTileProps) {
  const className = 'min-w-0 flex-1 basis-40 cursor-pointer text-left text-sm font-medium wrap-anywhere text-fg after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent sm:flex-none sm:basis-auto sm:text-center';
  const web = href?.startsWith('http');
  return (
    <li className={cn(RAISED, TONES[tone].hover, 'flex flex-wrap items-center gap-3 p-3 sm:flex-col sm:flex-nowrap sm:justify-center sm:p-4')}>
      <Badge icon={icon} tone={tone} />
      {href !== undefined
        ? <a href={href} {...(web && { target: '_blank', rel: 'noopener noreferrer' })} className={className}>{children}</a>
        : <button type="button" onClick={onClick} className={className}>{children}</button>}
      {web && <ArrowUpRight className="size-4 shrink-0 text-muted transition-colors group-hover:text-fg sm:absolute sm:top-3 sm:right-3" aria-hidden />}
      {extra && <span className="relative z-1">{extra}</span>}
    </li>
  );
}
