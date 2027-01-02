import * as RadixDialog from '@radix-ui/react-dialog';
import { cn } from '@/lib/cn';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { usePortalContainer } from './portal-container';

interface BaseProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Un clic dans la bulle de la visite ne ferme pas la fenêtre. */
function keepOpenForTour(event: { target: EventTarget | null; preventDefault: () => void }): void {
  if (event.target instanceof Element && event.target.closest('[data-tour-card]')) event.preventDefault();
}

// Pas de flou d'arrière-plan : trop coûteux. Sous la barre de titre : la fenêtre se déplace toujours.
const OVERLAY = 'fixed inset-x-0 top-(--titlebar) bottom-0 z-40 bg-zinc-950/45 animate-fade-in dark:bg-black/65';

function CloseButton() {
  return (
    <RadixDialog.Close
      data-close
      className="absolute top-3.5 right-3.5 rounded-md p-1.5 text-muted transition hover:bg-subtle hover:text-fg"
      aria-label={t('Fermer')}
    >
      <X className="size-4" />
    </RadixDialog.Close>
  );
}

export function Modal({ open, onOpenChange, title, description, children, className }: BaseProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal container={usePortalContainer()}>
        <RadixDialog.Overlay className={OVERLAY} />
        <RadixDialog.Content
          className={cn(
            'fixed top-[calc(50%+var(--titlebar)/2)] left-1/2 z-50 max-h-[calc(90vh-var(--titlebar))] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2',
            'overflow-y-auto rounded-2xl bg-surface p-6 shadow-2xl ring-1 ring-line animate-pop-in focus:outline-none',
            className,
          )}
        >
          <RadixDialog.Title className="pr-8 text-base font-semibold text-fg">{title}</RadixDialog.Title>
          {description ? (
            <RadixDialog.Description className="mt-1 text-sm text-muted">{description}</RadixDialog.Description>
          ) : (
            <RadixDialog.Description className="sr-only">{title}</RadixDialog.Description>
          )}
          <div className="mt-5">{children}</div>
          <CloseButton />
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

export function Sheet({ open, onOpenChange, title, children, className }: Omit<BaseProps, 'description'>) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal container={usePortalContainer()}>
        <RadixDialog.Overlay className={OVERLAY} />
        <RadixDialog.Content
          data-tour="sheet"
          onInteractOutside={keepOpenForTour}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            const content = e.currentTarget as HTMLElement;
            (content.querySelector<HTMLElement>('[data-autofocus]') ?? content).focus();
          }}
          className={cn(
            'fixed top-(--titlebar) bottom-0 right-0 z-50 flex w-full max-w-2xl flex-col bg-surface shadow-2xl ring-1 ring-line',
            'animate-sheet-in focus:outline-none',
            className,
          )}
        >
          <RadixDialog.Title className="sr-only">{title}</RadixDialog.Title>
          <RadixDialog.Description className="sr-only">{title}</RadixDialog.Description>
          {children}
          <CloseButton />
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

export function Palette({ open, onOpenChange, title, children }: Omit<BaseProps, 'description' | 'className'>) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal container={usePortalContainer()}>
        <RadixDialog.Overlay className={OVERLAY} />
        <RadixDialog.Content className="fixed top-[calc(12vh+var(--titlebar))] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl bg-surface shadow-2xl ring-1 ring-line animate-fade-in focus:outline-none">
          <RadixDialog.Title className="sr-only">{title}</RadixDialog.Title>
          <RadixDialog.Description className="sr-only">{title}</RadixDialog.Description>
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
