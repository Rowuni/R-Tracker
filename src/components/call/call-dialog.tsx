import { ArrowLeft, CornerDownLeft, ExternalLink, Phone } from 'lucide-react';
import { useEffect, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { contactsAt } from '@shared/contacts';
import type { Application } from '@shared/schema';
import { hostname, matchesSearch } from '@shared/text';
import { useWindowKeydown } from '@/hooks/use-hotkeys';
import { useSheetActions } from '@/hooks/use-sheet';
import { cn } from '@/lib/cn';
import { closeCall, openCall, useCallOpen } from '@/lib/dialogs';
import { formatDate, formatRelative } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useApplications, useContacts, usePipeline, useSaveDebrief } from '@/lib/queries';
import { StatusBadge } from '../applications/status-badge';
import { emptyDebrief, isPromiseValid, replacedAction } from '../notebook/debrief-form';
import { Button, buttonClasses } from '../ui/button';
import { DateInput } from '../ui/date-input';
import { Palette } from '../ui/dialog';
import { Field, Textarea } from '../ui/field';
import { Kbd } from '../ui/misc';

/** Envoyé par l'application de bureau (desktop/call-shortcut.ts). */
const CALL_EVENT = 'r-tracker:call';
const CALL_PARAM = 'appel';
const MAX_RESULTS = 6;

const NO_APPS: readonly Application[] = [];

interface CallNote {
  appId: string | null;
  notes: string;
  answerBy: string | null;
}

const EMPTY_NOTE: CallNote = { appId: null, notes: '', answerBy: null };

/** Celles qui peuvent rappeler d'abord : en cours, puis les autres, les plus récentes en tête. */
function useCallers(query: string): { app: Application; contact: string }[] {
  const { data: apps = NO_APPS } = useApplications();
  const { data: contacts = [] } = useContacts();
  const pipeline = usePipeline();
  const rank = (app: Application) => {
    if (pipeline.groupOf(app.status) === 'active') return 0;
    return pipeline.phaseOf(app.status) === 'prospect' ? 2 : 1;
  };
  return apps
    .map((app) => ({ app, people: [app.contactName, ...contactsAt(app, contacts).map((c) => c.name)].filter(Boolean) }))
    .filter(({ app, people }) => matchesSearch([app.company, app.position, app.location, ...people], query))
    .sort((a, b) => rank(a.app) - rank(b.app) || (b.app.appliedAt ?? '').localeCompare(a.app.appliedAt ?? ''))
    .slice(0, MAX_RESULTS)
    .map(({ app, people }) => ({ app, contact: people[0] ?? '' }));
}

function CallerSearch({ onSelect }: { onSelect: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const callers = useCallers(query);
  const current = Math.min(active, Math.max(callers.length - 1, 0));

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step !== undefined && callers.length > 0) {
      e.preventDefault();
      setActive((current + step + callers.length) % callers.length);
    } else if (e.key === 'Enter' && callers[current]) {
      e.preventDefault();
      onSelect(callers[current].app.id);
    }
  };

  return (
    <div>
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Phone className="size-4 text-accent" aria-hidden />
        <input
          autoFocus value={query} onKeyDown={onKeyDown}
          onChange={(e) => { setQuery(e.target.value); setActive(0); }}
          placeholder={t('Qui appelle ? Entreprise, poste, contact…')} aria-label={t('Qui appelle ?')}
          className="h-14 min-w-0 flex-1 bg-transparent text-base text-fg placeholder:text-muted focus:outline-none"
        />
        <Kbd>{t('Échap')}</Kbd>
      </div>
      <ul className="max-h-[55vh] overflow-y-auto p-2" role="listbox" aria-label={t('Candidatures')}>
        {callers.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">{t('Aucun résultat')}</li>}
        {callers.map(({ app, contact }, i) => (
          <li key={app.id}>
            <button
              type="button" role="option" aria-selected={i === current} onMouseMove={() => setActive(i)} onClick={() => onSelect(app.id)}
              className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left', i === current && 'bg-subtle')}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-fg">{app.company}</span>
                <span className="block truncate text-xs text-muted">{[app.position, contact].filter(Boolean).join(' · ')}</span>
              </span>
              <StatusBadge status={app.status} />
              {i === current && <CornerDownLeft className="hidden size-3.5 text-muted sm:block" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-sm break-words text-fg">{children}</dd>
    </div>
  );
}

interface CallerCardProps {
  app: Application;
  note: CallNote;
  onNote: (patch: Partial<CallNote>) => void;
  onBack: () => void;
  onSaved: () => void;
  onOpenSheet: () => void;
}

function CallerCard({ app, note, onNote, onBack, onSaved, onOpenSheet }: CallerCardProps) {
  const { data: contacts = [] } = useContacts();
  const save = useSaveDebrief();
  const people = [...new Set([app.contactName, ...contactsAt(app, contacts).map((c) => [c.name, c.role].filter(Boolean).join(', '))].filter(Boolean))];
  const valid = isPromiseValid(note.answerBy);
  const ready = valid && (note.notes.trim() !== '' || note.answerBy !== null) && !save.isPending;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!ready) return;
    const input = { ...emptyDebrief('call'), notes: note.notes, answerBy: note.answerBy };
    save.mutate({ applicationId: app.id, input }, { onSuccess: () => { toast.success(t('Appel noté pour {0}', app.company)); onSaved(); } });
  };

  return (
    <form onSubmit={submit} className="flex max-h-[80vh] flex-col">
      <header className="flex items-start gap-2 border-b border-line px-4 py-3">
        <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label={t('Choisir une autre candidature')}><ArrowLeft /></Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-xl font-semibold text-fg">{app.company}</h2>
          <p className="text-sm text-muted">{app.position || t('Poste non précisé')}</p>
        </div>
        <StatusBadge status={app.status} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          {app.appliedAt && <Fact label={t('Envoyée')}>{formatDate(app.appliedAt)} <span className="text-muted">({formatRelative(app.appliedAt)})</span></Fact>}
          {app.location && <Fact label={t('Lieu')}>{app.location}</Fact>}
          {app.salary && <Fact label={t('Rémunération')}>{app.salary}</Fact>}
          {app.duration && <Fact label={t('Durée')}>{app.duration}</Fact>}
          {app.source && <Fact label={t('Source')}>{app.source}</Fact>}
          {people.length > 0 && <Fact label={t('Contact')}>{people.join(' ; ')}</Fact>}
          {app.nextActionAt && <Fact label={t('Prochaine action')}>{[app.nextAction, formatDate(app.nextActionAt)].filter(Boolean).join(' · ')}</Fact>}
        </dl>
        {app.notes && <p className="mt-4 max-h-44 overflow-y-auto rounded-lg bg-subtle/60 p-3 text-sm break-words whitespace-pre-wrap text-fg/90">{app.notes}</p>}
        <div className="mt-3 flex flex-wrap gap-1">
          {app.url && <a href={app.url} target="_blank" rel="noopener noreferrer" className={buttonClasses('ghost', 'sm')}><ExternalLink /> {hostname(app.url)}</a>}
          <Button variant="ghost" size="sm" onClick={onOpenSheet}>{t('Ouvrir la fiche')}</Button>
        </div>
      </div>
      <div className="space-y-3 border-t border-line bg-surface px-5 py-4">
        <Field label={t('Notes de l’appel')} htmlFor="call-notes">
          <Textarea
            id="call-notes" rows={3} autoFocus maxLength={5000} value={note.notes} onChange={(e) => onNote({ notes: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(); }}
          />
        </Field>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Field label={t('Réponse promise pour le')} htmlFor="call-answer-by" error={valid ? undefined : t('Date invalide')} className="w-44">
            <DateInput id="call-answer-by" value={note.answerBy ?? ''} invalid={!valid} onChange={(v) => onNote({ answerBy: v === '' ? null : v })} />
          </Field>
          <Button type="submit" variant="primary" disabled={!ready} title={t('Ctrl Entrée')}>{t('Enregistrer l’appel')}</Button>
        </div>
        {note.answerBy !== null && app.nextActionAt !== null && (
          <p className="text-xs text-muted">{replacedAction({ action: app.nextAction, date: app.nextActionAt })}</p>
        )}
      </div>
    </form>
  );
}

/** Fermer sans enregistrer garde les notes : elles reviennent à la prochaine ouverture. */
export function CallDialog() {
  const open = useCallOpen();
  const { data: apps = NO_APPS } = useApplications();
  const sheet = useSheetActions();
  const [note, setNote] = useState<CallNote>(EMPTY_NOTE);
  const [params, setParams] = useSearchParams();

  useEffect(() => {
    // preventDefault : la page répond qu'elle a bien reçu l'appel.
    const onCall = (e: Event) => { e.preventDefault(); openCall(); };
    window.addEventListener(CALL_EVENT, onCall);
    return () => window.removeEventListener(CALL_EVENT, onCall);
  }, []);

  // Fenêtre ouverte par le raccourci alors que la page n'était pas chargée.
  const asked = params.has(CALL_PARAM);
  useEffect(() => {
    if (!asked) return;
    openCall();
    setParams((p) => { const next = new URLSearchParams(p); next.delete(CALL_PARAM); return next; }, { replace: true });
  }, [asked, setParams]);

  useWindowKeydown((e) => {
    if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'r') {
      e.preventDefault();
      openCall();
    }
  });

  const app = apps.find((a) => a.id === note.appId);
  const done = () => {
    setNote(EMPTY_NOTE);
    closeCall();
  };
  const onOpenChange = (next: boolean) => {
    if (next) return;
    closeCall();
    if (note.notes.trim() === '' && note.answerBy === null) setNote(EMPTY_NOTE);
  };
  const patchNote = (patch: Partial<CallNote>) => setNote((n) => ({ ...n, ...patch }));

  return (
    <Palette open={open} onOpenChange={onOpenChange} title={t('On m’appelle')}>
      {open && (app
        ? <CallerCard app={app} note={note} onNote={patchNote} onBack={() => patchNote({ appId: null })} onSaved={done} onOpenSheet={() => { onOpenChange(false); sheet.open(app.id); }} />
        : <CallerSearch onSelect={(appId) => patchNote({ appId })} />)}
    </Palette>
  );
}
