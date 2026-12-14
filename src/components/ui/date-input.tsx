import { CalendarDays } from 'lucide-react';
import { useRef, useState } from 'react';
import { formatDateInput, parseDateInput } from '@shared/dates';
import { cn } from '@/lib/cn';
import { DATE_FORMAT_PATTERNS, useDateFormat } from '@/lib/date-format';
import { t } from '@/lib/i18n';
import { Input } from './field';

export interface DateInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  withTime?: boolean;
  invalid?: boolean;
  required?: boolean;
  className?: string;
  'aria-label'?: string;
}

/** Le champ natif impose le format du système : on saisit en texte. */
export function DateInput({ id, value, onChange, withTime = false, invalid, required, className, 'aria-label': ariaLabel }: DateInputProps) {
  const [format] = useDateFormat();
  const [draft, setDraft] = useState(() => formatDateInput(value, format));
  const [seen, setSeen] = useState({ value, format });
  const [editing, setEditing] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const parsed = parseDateInput(draft, withTime, format);

  // Valeur ou format changé de l'extérieur : le texte suit.
  if (value !== seen.value || format !== seen.format) {
    setSeen({ value, format });
    if (format !== seen.format || value !== (parsed ?? draft)) setDraft(formatDateInput(value, format));
  }

  const type = (text: string) => {
    setDraft(text);
    onChange(parseDateInput(text, withTime, format) ?? text);
  };

  const openPicker = () => {
    try {
      picker.current?.showPicker();
    } catch {
      picker.current?.focus();
    }
  };

  return (
    <div className={cn('relative', className)}>
      <Input
        id={id}
        value={draft}
        onChange={(e) => type(e.target.value)}
        onFocus={() => setEditing(true)}
        onBlur={() => {
          setEditing(false);
          if (parsed) setDraft(formatDateInput(parsed, format));
        }}
        placeholder={withTime ? `${DATE_FORMAT_PATTERNS[format]} hh:mm` : DATE_FORMAT_PATTERNS[format]}
        autoComplete="off"
        spellCheck={false}
        invalid={invalid || (!editing && parsed === null)}
        required={required}
        aria-label={ariaLabel}
        className="pr-9 tabular-nums"
      />
      <button
        type="button"
        onClick={openPicker}
        aria-label={t('Choisir dans le calendrier')}
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-lg text-muted transition hover:text-fg focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
      >
        <CalendarDays className="size-4" aria-hidden />
      </button>
      <input
        ref={picker}
        type={withTime ? 'datetime-local' : 'date'}
        value={parsed || ''}
        onChange={(e) => {
          setDraft(formatDateInput(e.target.value, format));
          onChange(e.target.value);
        }}
        tabIndex={-1}
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-0 h-px w-full opacity-0"
      />
    </div>
  );
}
