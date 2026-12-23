import { Sparkles } from 'lucide-react';
import chatgpt from '@/assets/ai/chatgpt.svg';
import claude from '@/assets/ai/claude.svg';
import copilot from '@/assets/ai/copilot.svg';
import gemini from '@/assets/ai/gemini.svg';
import mistral from '@/assets/ai/mistral.svg';
import perplexity from '@/assets/ai/perplexity.svg';
import { useStoredState } from '@/hooks/use-stored-state';
import { CHAT_TARGETS, type ChatTarget } from '@/lib/ai-links';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';

/** « other » : toute autre IA, prompt à copier. */
export type AiId = ChatTarget['id'] | 'other';

/** Logos tirés de @lobehub/icons-static-svg (licence MIT, jointe dans public/ai-logos-license.txt) ; les marques restent à leurs propriétaires. */
const LOGOS: Readonly<Record<ChatTarget['id'], string>> = { chatgpt, claude, gemini, mistral, perplexity, copilot };

const AI_OPTIONS: readonly { id: AiId; label: string; detail: string }[] = [
  ...CHAT_TARGETS.map(({ id, label, maker }) => ({ id, label, detail: maker })),
  { id: 'other', label: t('Autre IA'), detail: t('Prompt à copier') },
];

const isAi = (value: unknown): value is AiId => AI_OPTIONS.some((option) => option.id === value);

/** Dernière IA choisie, commune à la recherche et aux prompts. */
export const useChosenAi = () => useStoredState<AiId>('assistant-ai', 'chatgpt', isAi);

export const chatTarget = (id: AiId): ChatTarget | null => CHAT_TARGETS.find((target) => target.id === id) ?? null;

function AiLogo({ id, className }: { id: AiId; className: string }) {
  if (id === 'other') return <Sparkles className={cn('shrink-0 text-muted', className)} />;
  // Logo noir, illisible sur fond sombre.
  return <img src={LOGOS[id]} alt="" className={cn('shrink-0', id === 'chatgpt' && 'dark:invert', className)} />;
}

interface AiPickerProps {
  value: AiId;
  onChange: (id: AiId) => void;
  /** Sur une ligne, sans l'éditeur de chaque IA. */
  compact?: boolean;
}

export function AiPicker({ value, onChange, compact = false }: AiPickerProps) {
  return (
    <div role="group" aria-label={t('Quelle IA utilisez-vous ?')} className={compact ? 'flex flex-wrap gap-1.5' : 'grid grid-cols-2 gap-2 sm:grid-cols-4'}>
      {AI_OPTIONS.map(({ id, label, detail }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            'flex items-center text-left ring-1 transition-colors ring-inset',
            compact ? 'h-9 gap-2 rounded-lg px-3' : 'gap-3 rounded-xl px-3.5 py-3',
            value === id ? 'bg-accent/10 ring-2 ring-accent' : 'ring-line hover:bg-subtle',
          )}
        >
          <AiLogo id={id} className={compact ? 'size-4' : 'size-6'} />
          <span className="min-w-0">
            <span className="block text-sm font-medium text-fg">{label}</span>
            {!compact && <span className="block text-xs text-muted">{detail}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
