import * as Radix from '@radix-ui/react-dropdown-menu';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { usePortalContainer } from './portal-container';

interface MenuProps {
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
  disabled?: boolean;
}

/** `trigger` doit accepter une ref. */
export function Menu({ trigger, children, align = 'end', disabled }: MenuProps) {
  return (
    <Radix.Root modal={false}>
      <Radix.Trigger asChild disabled={disabled}>{trigger}</Radix.Trigger>
      <Radix.Portal container={usePortalContainer()}>
        <Radix.Content
          align={align}
          sideOffset={6}
          collisionPadding={8}
          className="z-60 max-h-[70vh] min-w-52 [-webkit-app-region:no-drag] overflow-y-auto rounded-xl bg-surface p-1 shadow-xl ring-1 ring-line animate-fade-in"
        >
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

interface MenuItemProps {
  children: ReactNode;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
}

export function MenuItem({ children, icon, onSelect, disabled, danger }: MenuItemProps) {
  return (
    <Radix.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cn(
        'flex cursor-default items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm outline-none select-none [&_svg]:size-4 [&_svg]:shrink-0',
        'data-[disabled]:opacity-40 data-[highlighted]:bg-subtle',
        danger ? 'text-rose-600 dark:text-rose-400' : 'text-fg [&_svg]:text-muted',
      )}
    >
      {icon}
      {children}
    </Radix.Item>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <Radix.Label className="px-2.5 pt-2 pb-1 text-xs font-medium text-muted">{children}</Radix.Label>;
}

export function MenuSeparator() {
  return <Radix.Separator className="my-1 h-px bg-line" />;
}
