import { ChevronDown } from 'lucide-react';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { cn } from '@/lib/cn';

const BOX = 'min-w-0 scroll-mt-4 rounded-2xl bg-surface ring-1 ring-line';
const TITLE = 'font-display text-lg font-semibold text-fg';

interface PanelProps {
  /** Sert aux liens (/parametres#sauvegardes) et à la visite guidée. */
  id: string;
  title: string;
  action?: ReactNode;
  /** Le contenu occupe toute la hauteur de la carte. */
  fill?: boolean;
  children: ReactNode;
}

export function Panel({ id, title, action, fill, children }: PanelProps) {
  return (
    <section id={id} className={cn(BOX, 'p-5', fill && 'flex flex-col')}>
      <div className="mb-4 flex min-h-6 items-center justify-between gap-3"><h2 className={TITLE}>{title}</h2>{action}</div>
      {children}
    </section>
  );
}

/** Bloc déroulé au départ, que l'on peut replier. */
export function FoldPanel({ id, title, children }: Omit<PanelProps, 'action' | 'fill'>) {
  return (
    <details id={id} open className={cn(BOX, 'group')}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <h2 className={TITLE}>{title}</h2>
        <ChevronDown className="size-5 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-5 pb-5">{children}</div>
    </details>
  );
}

/** Valeur que l'on change là où elle se lit. */
export function InlineSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn('select-chevron h-8 max-w-full shrink-0 cursor-pointer rounded-lg bg-accent/12 pr-8 pl-2.5 text-sm font-semibold text-fg [field-sizing:content] transition hover:bg-accent/20 focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50', className)}
      {...props}
    />
  );
}

/** Bouton qui ouvre le détail dans une fenêtre. */
export function DialogButton({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>{label}</Button>
      <Modal open={open} onOpenChange={setOpen} title={title} className="max-w-xl">{children}</Modal>
    </>
  );
}
