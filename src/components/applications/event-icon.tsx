import { cn } from '@/lib/cn';
import { ArrowRightLeft, CircleDot, Mail, MessageSquareText, Phone, Plus, Send, Users } from 'lucide-react';
import type { EventType } from '@shared/schema';

const ICONS: Record<EventType, typeof Plus> = {
  created: Plus,
  status_change: ArrowRightLeft,
  interview: Users,
  follow_up: Send,
  call: Phone,
  email: Mail,
  note: MessageSquareText,
  other: CircleDot,
};

const COLORS: Record<EventType, string> = {
  created: 'bg-subtle text-muted',
  status_change: 'bg-accent/10 text-accent',
  interview: 'bg-violet-500/10 text-violet-600 dark:text-violet-300',
  follow_up: 'bg-amber-500/10 text-amber-600 dark:text-amber-300',
  call: 'bg-sky-500/10 text-sky-600 dark:text-sky-300',
  email: 'bg-blue-500/10 text-blue-600 dark:text-blue-300',
  note: 'bg-subtle text-muted',
  other: 'bg-subtle text-muted',
};

export function EventIcon({ type, className }: { type: EventType; className?: string }) {
  const Icon = ICONS[type];
  return (
    <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', COLORS[type], className)}>
      <Icon className="size-3.5" />
    </span>
  );
}
