import { tl } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import type { InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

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
  /** Précision courte, sur la ligne du libellé. */
  note?: ReactNode;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, note, hint, error, className, children }: FieldProps) {
  const heading = (
    <label htmlFor={htmlFor} className="text-xs font-medium text-muted">
      {label}
    </label>
  );
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {note
        ? <div className="flex flex-wrap items-baseline gap-x-2">{heading}<span className="text-xs text-muted">{note}</span></div>
        : heading}
      {children}
      {error ? (
        <p className="text-xs text-rose-600 dark:text-rose-400">{tl(error)}</p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
