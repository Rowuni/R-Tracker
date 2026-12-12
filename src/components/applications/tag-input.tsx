import { X } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { parseTags, type ListLimits } from '@shared/import/normalizers';
import { t } from '@/lib/i18n';

export interface TagInputProps {
  id?: string;
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions?: readonly string[];
  placeholder?: string;
  limits?: ListLimits;
}

export function TagInput({ id, value, onChange, suggestions = [], placeholder = t('Ajouter un tag puis Entrée…'), limits }: TagInputProps) {
  const [draft, setDraft] = useState('');
  const listId = id ? `${id}-suggestions` : undefined;

  const commit = (text: string) => {
    const tags = parseTags([...value, ...parseTags(text, limits)], limits);
    if (tags.length !== value.length) onChange(tags);
    setDraft('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && draft.trim()) {
      e.preventDefault();
      commit(draft);
    } else if (e.key === 'Backspace' && draft === '' && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg bg-surface px-2 py-1.5 ring-1 ring-line shadow-xs ring-inset focus-within:ring-2 focus-within:ring-accent">
      {value.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded-md bg-subtle px-1.5 py-0.5 text-xs font-medium text-fg">
          {tag}
          <button
            type="button"
            onClick={() => onChange(value.filter((other) => other !== tag))}
            className="text-muted hover:text-fg"
            aria-label={t('Retirer {0}', tag)}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        list={listId}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => draft.trim() && commit(draft)}
        placeholder={value.length === 0 ? placeholder : ''}
        className="min-w-24 flex-1 bg-transparent text-sm text-fg placeholder:text-muted/70 focus:outline-none"
      />
      {listId && (
        <datalist id={listId}>
          {suggestions.filter((s) => !value.includes(s)).map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </div>
  );
}
