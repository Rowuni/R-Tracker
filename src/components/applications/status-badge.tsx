import { ChevronDown } from 'lucide-react';
import { type PhaseGroup } from '@shared/pipeline';
import { cn } from '@/lib/cn';
import { usePipeline } from '@/lib/queries';
import { toneStyle } from '@/lib/status-style';
import { Select, type SelectProps } from '../ui/field';
import { Menu, MenuItem, MenuLabel } from '../ui/menu';
import { t } from '@/lib/i18n';
import { GROUP_LABELS } from '@/lib/labels';
const GROUPS = Object.keys(GROUP_LABELS) as PhaseGroup[];

export function StatusDot({ status, className }: { status: string; className?: string }) {
  const { tone } = usePipeline().get(status);
  return <span className={cn('inline-block size-2 shrink-0 rounded-full', toneStyle(tone).dot, className)} aria-hidden />;
}

const BADGE = 'inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset';

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const { label, tone } = usePipeline().get(status);
  return (
    <span className={cn(BADGE, toneStyle(tone).badge, className)}>
      <span className={cn('inline-block size-1.5 shrink-0 rounded-full', toneStyle(tone).dot)} aria-hidden />
      <span className="truncate">{label}</span>
    </span>
  );
}

/** Options de colonnes regroupées par phase, pour une liste <select>. */
export function StatusOptions() {
  const pipeline = usePipeline();
  return GROUPS.map((group) => (
    <optgroup key={group} label={GROUP_LABELS[group]}>
      {pipeline.columns.filter((c) => pipeline.groupOf(c.id) === group).map((c) => (
        <option key={c.id} value={c.id}>{c.label}</option>
      ))}
    </optgroup>
  ));
}

interface StatusSelectProps extends Omit<SelectProps, 'value' | 'onChange'> {
  value: string;
  onChange: (status: string) => void;
}

export function StatusSelect({ value, onChange, ...props }: StatusSelectProps) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} {...props}>
      <StatusOptions />
    </Select>
  );
}

interface StatusMenuProps {
  value: string;
  onChange: (status: string) => void;
  disabled?: boolean;
}

/** Badge cliquable : change de colonne immédiatement. */
export function StatusMenu({ value, onChange, disabled }: StatusMenuProps) {
  const pipeline = usePipeline();
  const { label, tone } = pipeline.get(value);
  return (
    <Menu
      align="start"
      trigger={
        <button
          type="button"
          disabled={disabled}
          aria-label={t('Statut actuel : {0}. Changer', label)}
          className={cn(BADGE, 'py-1 transition hover:brightness-95 disabled:opacity-60 dark:hover:brightness-125', toneStyle(tone).badge)}
        >
          <StatusDot status={value} className="size-1.5" />
          {label}
          <ChevronDown className="size-3 opacity-70" />
        </button>
      }
    >
      {GROUPS.map((group) => (
        <div key={group}>
          <MenuLabel>{GROUP_LABELS[group]}</MenuLabel>
          {pipeline.columns.filter((c) => pipeline.groupOf(c.id) === group).map((c) => (
            <MenuItem key={c.id} icon={<StatusDot status={c.id} />} disabled={c.id === value} onSelect={() => onChange(c.id)}>
              {c.label}
            </MenuItem>
          ))}
        </div>
      ))}
    </Menu>
  );
}
