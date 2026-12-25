import { ChevronDown } from 'lucide-react';
import { type PhaseGroup } from '@shared/pipeline';
import { cn } from '@/lib/cn';
import { usePipeline } from '@/lib/queries';
import { toneDot } from '@/lib/status-style';
import { buttonClasses } from '../ui/button';
import { Select, type SelectProps } from '../ui/field';
import { Menu, MenuItem, MenuLabel } from '../ui/menu';
import { t } from '@/lib/i18n';
import { GROUP_LABELS } from '@/lib/labels';
const GROUPS = Object.keys(GROUP_LABELS) as PhaseGroup[];

export function StatusDot({ status, className }: { status: string; className?: string }) {
  const { tone } = usePipeline().get(status);
  return <span className={cn('inline-block size-2 shrink-0 rounded-full', toneDot(tone), className)} aria-hidden />;
}

/** Pas de pastille colorée : le statut est une donnée courante, seul le point porte la couleur de la colonne. */
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const { label } = usePipeline().get(status);
  return (
    <span className={cn('inline-flex max-w-full items-center gap-2 text-sm whitespace-nowrap text-fg', className)}>
      <StatusDot status={status} />
      <span className="truncate">{label}</span>
    </span>
  );
}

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

export function StatusMenu({ value, onChange, disabled }: StatusMenuProps) {
  const pipeline = usePipeline();
  const { label } = pipeline.get(value);
  return (
    <Menu
      align="start"
      trigger={
        <button
          type="button"
          disabled={disabled}
          aria-label={t('Statut actuel : {0}. Changer', label)}
          className={buttonClasses('secondary', 'sm')}
        >
          <StatusDot status={value} />
          {label}
          <ChevronDown className="text-muted" />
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
