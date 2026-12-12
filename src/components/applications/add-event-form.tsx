import { cn } from '@/lib/cn';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { toLocalISODateTime } from '@shared/dates';
import { MANUAL_EVENT_TYPES, type ManualEventType } from '@shared/schema';
import { useAddEvent, usePipeline } from '@/lib/queries';
import { Button } from '../ui/button';
import { Input, Textarea } from '../ui/field';
import { EventIcon } from './event-icon';
import { t } from '@/lib/i18n';
import { EVENT_TYPE_LABELS } from '@/lib/labels';
const PLACEHOLDERS: Record<ManualEventType, string> = {
  interview: t('Ex. Entretien RH en visio'),
  follow_up: t('Ex. Relance par mail'),
  call: t('Ex. Appel avec le manager'),
  email: t('Ex. Réponse reçue'),
  note: t('Ex. Ce que j’ai appris sur l’équipe ou le poste'),
  other: t('Titre'),
};

export function AddEventForm({ applicationId }: { applicationId: string }) {
  const addEvent = useAddEvent();
  const pipeline = usePipeline();
  const [type, setType] = useState<ManualEventType>('note');
  const [date, setDate] = useState(() => toLocalISODateTime(new Date()));
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    addEvent.mutate(
      { applicationId, input: { type, date, title: title.trim(), description: description.trim() } },
      {
        onSuccess: ({ application }, vars) => {
          setTitle('');
          setDescription('');
          setDate(toLocalISODateTime(new Date()));
          toast.success(t('{0} ajouté(e)', EVENT_TYPE_LABELS[vars.input.type]), {
            description: t('Statut : {0}', pipeline.get(application.status).label),
          });
        },
      },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl bg-subtle/60 p-3 ring-1 ring-line">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('Type d’événement')}>
        {MANUAL_EVENT_TYPES.map((kind) => (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={type === kind}
            onClick={() => setType(kind)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-0.5 text-xs font-medium transition',
              type === kind ? 'bg-surface text-fg shadow-sm ring-1 ring-line' : 'text-muted hover:text-fg',
            )}
          >
            <EventIcon type={kind} className="size-5 [&_svg]:size-3" />
            {EVENT_TYPE_LABELS[kind]}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={PLACEHOLDERS[type]} aria-label={t('Titre')} />
        <Input
          type="datetime-local"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
          aria-label={t('Date')}
          className="sm:w-52"
        />
      </div>
      <Textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={2}
        placeholder={t('Détails (optionnel)')}
        className="min-h-14"
      />
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted">
          {type === 'interview' && t('Passe la candidature en « {0} » si besoin.', pipeline.first('interview').label)}
        </p>
        <Button type="submit" variant="primary" size="sm" disabled={addEvent.isPending || date === ''}>
          {t('Ajouter')}
        </Button>
      </div>
    </form>
  );
}
