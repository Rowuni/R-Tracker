import { ArrowUpRight, ChevronRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';

const ROW = 'flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-medium text-fg';
const ACTION = 'cursor-pointer transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent';

export function ActionList({ label, children }: { label: string; children: ReactNode }) {
  return <ul aria-label={label} className="divide-y divide-line overflow-hidden rounded-xl bg-canvas ring-1 ring-line">{children}</ul>;
}

interface ActionRowProps {
  icon?: LucideIcon;
  /** Page de l'application, adresse externe ou action : une seule des trois. */
  to?: string;
  href?: string;
  onClick?: () => void;
  children: ReactNode;
}

/** Ligne entièrement cliquable. */
export function ActionRow({ icon: Icon, to, href, onClick, children }: ActionRowProps) {
  const End = href ? ArrowUpRight : ChevronRight;
  const content = (
    <>
      {Icon && <Icon className="size-4.5 shrink-0 text-accent" aria-hidden />}
      <span className="min-w-0 flex-1">{children}</span>
      <End className="size-4 shrink-0 text-muted" aria-hidden />
    </>
  );
  const className = cn(ROW, ACTION);
  return (
    <li>
      {to !== undefined && <Link to={to} className={className}>{content}</Link>}
      {href !== undefined && <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{content}</a>}
      {onClick && <button type="button" onClick={onClick} className={className}>{content}</button>}
    </li>
  );
}

/** Ligne qui contient ses propres boutons. */
export function StaticRow({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return <li className={cn(ROW, 'flex-wrap')}><Icon className="size-4.5 shrink-0 text-accent" aria-hidden />{children}</li>;
}
