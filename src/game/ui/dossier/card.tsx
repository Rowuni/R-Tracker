import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { IconId } from '../../core/bitmap';
import { PixelIcon } from '../pixels';

export const Card = ({ title, icon, className, children }: { title: string; icon: IconId; className?: string; children: ReactNode }) => (
  <section aria-label={title} className={cn('flex flex-col border-3 border-(--g-line) bg-white', className)}>
    <h4 className="flex items-center gap-2 border-b-3 border-(--g-line) bg-(--g-soft) px-3 py-1.5 font-display text-sm font-bold"><PixelIcon id={icon} className="size-5" /> {title}</h4>
    {children}
  </section>
);
