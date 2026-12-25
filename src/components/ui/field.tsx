import { t, tl } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { Info } from 'lucide-react';
import { useId, type InputHTMLAttributes, type ReactNode, type Ref, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

const CONTROL =
  'w-full rounded-lg bg-surface text-sm text-fg ring-1 ring-inset ring-line shadow-xs transition ' +
  'placeholder:text-muted/70 hover:ring-muted/40 focus:outline-none focus:ring-2 focus:ring-accent ' +
  'disabled:cursor-not-allowed disabled:opacity-60';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  ref?: Ref<HTMLInputElement>;
  invalid?: boolean;
}

export function Input({ className, invalid, ...props }: InputProps) {
  return (
    <input
      className={cn(CONTROL, 'h-9 px-3', invalid && 'ring-rose-500 focus:ring-rose-500', className)}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  ref?: Ref<HTMLTextAreaElement>;
}

export function Textarea({ className, ...props }: TextareaProps) {
  return <textarea className={cn(CONTROL, 'min-h-20 px-3 py-2 leading-relaxed', className)} {...props} />;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  ref?: Ref<HTMLSelectElement>;
}

export function Select({ className, children, ...props }: SelectProps) {
  return (
    <select
      className={cn(
        CONTROL,
        'select-chevron h-9 pr-8 pl-3',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

interface FieldProps {
  label: string;
  htmlFor?: string;
  /** Précision utile mais secondaire, dans une infobulle à côté du libellé. */
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
}

/** Infobulle au survol, au clavier et au toucher ; elle prend la largeur du parent « relative », pour ne jamais en sortir. */
export function Hint({ text }: { text: string }) {
  const id = useId();
  return (
    <>
      <button type="button" aria-label={t('Aide')} aria-describedby={id} className="peer cursor-help rounded-full"><Info className="size-3.5" aria-hidden /></button>
      <span id={id} role="tooltip" className="pointer-events-none invisible absolute inset-x-0 top-5 z-20 rounded-lg bg-fg px-3 py-2 text-xs text-surface peer-hover:visible peer-focus:visible">{text}</span>
    </>
  );
}

export function Field({ label, htmlFor, hint, error, className, children }: FieldProps) {
  return (
    <div className={cn('relative flex flex-col gap-1.5', className)}>
      <div className="flex items-center gap-1.5 text-muted">
        <label htmlFor={htmlFor} className="text-xs font-medium">{label}</label>
        {hint && <Hint text={hint} />}
      </div>
      {children}
      {error && <p className="text-xs text-rose-600 dark:text-rose-400">{tl(error)}</p>}
    </div>
  );
}
