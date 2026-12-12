import { Ban, CircleAlert, CircleX, CopyCheck, ExternalLink, History, PenLine, Trash2 } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useWindowKeydown } from '@/hooks/use-hotkeys';
import { timestampToLocalDate } from '@shared/dates';
import { findDuplicates, type DuplicateReason } from '@shared/duplicates';
import { APPLICATION_DEFAULTS, type Application, type ApplicationData, type ApplicationPatch } from '@shared/schema';
import { collectTags, diffData, sameData, toApplicationData, validateApplication } from '@/lib/application-data';
import { formatRelative, hostname } from '@/lib/format';
import {
  useApplication,
  useApplications,
  useCreateApplication,
  useDeleteApplication,
  usePipeline,
  useUpdateApplication,
} from '@/lib/queries';
import { Button, buttonClasses } from '../ui/button';
import { useConfirm } from '../ui/confirm';
import { Kbd, PageLoader, Segmented } from '../ui/misc';
import { AddEventForm } from './add-event-form';
import { ApplicationForm, type FormErrors } from './application-form';
import { StatusBadge, StatusMenu } from './status-badge';
import { Timeline } from './timeline';
import { t } from '@/lib/i18n';
interface FooterProps {
  dirty: boolean;
  saving: boolean;
  onCancel: () => void;
  onSave: () => void;
  saveLabel: string;
}

function SaveFooter({ dirty, saving, onCancel, onSave, saveLabel }: FooterProps) {
  return (
    <footer className="flex items-center justify-between gap-3 border-t border-line bg-surface px-6 py-3">
      <p className="hidden text-xs text-muted sm:block">
        {dirty ? t('Modifications non enregistrées') : t('À jour')} · <Kbd>{t('Ctrl')}</Kbd> <Kbd>S</Kbd>
      </p>
      <div className="ml-auto flex gap-2">
        <Button onClick={onCancel} disabled={!dirty || saving}>{t('Annuler')}</Button>
        <Button variant="primary" onClick={onSave} disabled={!dirty || saving}>{saveLabel}</Button>
      </div>
    </footer>
  );
}

/** Raccourci Ctrl/Cmd + S pour enregistrer. */
function useSaveShortcut(onSave: () => void): void {
  useWindowKeydown((e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onSave();
    }
  });
}

function Scroll({ children }: { children: ReactNode }) {
  return <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>;
}

/* ------------------------------ Création ------------------------------ */

const DUPLICATE_REASONS: Readonly<Record<DuplicateReason, string>> = {
  url: t('Même annonce'),
  offer: t('Même entreprise et même poste'),
  company: t('Même entreprise'),
};

/** Avertit, sans bloquer, qu'une candidature semblable est déjà suivie. */
function DuplicateWarning({ draft, apps, onOpen }: { draft: ApplicationData; apps: readonly Application[]; onOpen: (id: string) => void }) {
  const company = useDeferredValue(draft.company);
  const position = useDeferredValue(draft.position);
  const url = useDeferredValue(draft.url);
  const matches = useMemo(() => findDuplicates({ company, position, url }, apps), [company, position, url, apps]);
  if (matches.length === 0) return null;
  const sure = matches[0].reason !== 'company';
  return (
    <div
      role="status"
      className={`mb-5 rounded-xl p-3.5 ring-1 ${sure ? 'bg-amber-500/10 ring-amber-500/30' : 'bg-subtle ring-line'}`}
    >
      <p className="flex items-center gap-2 text-sm font-medium text-fg">
        <CopyCheck className={`size-4 shrink-0 ${sure ? 'text-amber-600 dark:text-amber-300' : 'text-muted'}`} />
        {sure ? t('Cette offre est peut-être déjà suivie') : t('Vous suivez déjà cette entreprise')}
      </p>
      <ul className="mt-2 space-y-1.5">
        {matches.map(({ application: a, reason }) => (
          <li key={a.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="min-w-0 truncate text-fg">{a.company}{a.position && ` · ${a.position}`}</span>
            <StatusBadge status={a.status} />
            <span className="text-xs text-muted">{DUPLICATE_REASONS[reason]}</span>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => onOpen(a.id)}>{t('Ouvrir')}</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface NewPanelProps {
  defaultStatus: string;
  onDirtyChange: (dirty: boolean) => void;
  onCreated: (id: string) => void;
  /** Ouvre une candidature existante (doublon signalé). */
  onOpen: (id: string) => void;
}

const NO_APPS: readonly Application[] = [];

export function NewApplicationPanel({ defaultStatus, onDirtyChange, onCreated, onOpen }: NewPanelProps) {
  const initial = useMemo<ApplicationData>(() => ({ ...APPLICATION_DEFAULTS, company: '', status: defaultStatus }), [defaultStatus]);
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const create = useCreateApplication();
  const { data: apps = NO_APPS } = useApplications();
  const dirty = !sameData(draft, initial);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const save = () => {
    const found = validateApplication(draft);
    setErrors(found);
    if (Object.keys(found).length > 0 || create.isPending) return;
    create.mutate(draft, {
      onSuccess: (app) => {
        toast.success(t('{0} ajoutée', app.company));
        onCreated(app.id);
      },
    });
  };
  useSaveShortcut(save);

  return (
    <>
      <header className="border-b border-line px-6 pt-5 pb-4">
        <p className="text-xs font-medium text-accent">{t('Nouvelle candidature')}</p>
        <h2 className="mt-1 pr-8 font-display text-2xl font-semibold tracking-tight text-fg">{draft.company || t('Sans nom')}</h2>
      </header>
      <Scroll>
        <DuplicateWarning draft={draft} apps={apps} onOpen={onOpen} />
        <ApplicationForm value={draft} onChange={setDraft} errors={errors} tagSuggestions={collectTags(apps)} autoFocus />
      </Scroll>
      <SaveFooter dirty={dirty} saving={create.isPending} onCancel={() => setDraft(initial)} onSave={save} saveLabel={t('Créer')} />
    </>
  );
}

/* ------------------------------ Édition ------------------------------- */

interface EditPanelProps {
  id: string;
  onDirtyChange: (dirty: boolean) => void;
  onDeleted: () => void;
}

type Tab = 'details' | 'history';

export function EditApplicationPanel({ id, onDirtyChange, onDeleted }: EditPanelProps) {
  const { data: app, isLoading, error } = useApplication(id);
  const { data: apps } = useApplications();
  const update = useUpdateApplication();
  const remove = useDeleteApplication();
  const confirm = useConfirm();
  const pipeline = usePipeline();
  const [tab, setTab] = useState<Tab>('details');
  // Seuls les champs modifiés sont conservés : un changement fait ailleurs (ex. statut avancé
  // automatiquement par un entretien) reste visible et n'est pas écrasé à l'enregistrement.
  const [edits, setEdits] = useState<ApplicationPatch>({});
  const [errors, setErrors] = useState<FormErrors>({});

  const server = useMemo(() => (app ? toApplicationData(app) : null), [app]);
  const value = useMemo(() => (server ? { ...server, ...edits } : null), [server, edits]);
  const patch = useMemo(() => (server && value ? diffData(value, server) : {}), [server, value]);
  const dirty = Object.keys(patch).length > 0;

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const onFormChange = (next: ApplicationData) => {
    if (server) setEdits(diffData(next, server));
  };

  const save = () => {
    if (!value || !dirty || update.isPending) return;
    const found = validateApplication(value);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    update.mutate(
      { id, patch },
      {
        onSuccess: () => {
          setEdits({});
          toast.success(t('Modifications enregistrées'));
        },
      },
    );
  };
  useSaveShortcut(save);

  const moveTo = (status: string) => {
    if (!app) return;
    update.mutate(
      { id, patch: { status } },
      { onSuccess: () => toast.success(`${app.company} → ${pipeline.get(status).label}`) },
    );
  };

  const onDelete = async () => {
    if (!app) return;
    const ok = await confirm({
      title: t('Supprimer {0} ?', app.company),
      description: t('La candidature et tout son historique seront définitivement supprimés.'),
      confirmLabel: t('Supprimer'),
      danger: true,
    });
    if (!ok) return;
    remove.mutate(id, {
      onSuccess: () => {
        onDirtyChange(false);
        toast.success(t('{0} supprimée', app.company));
        onDeleted();
      },
    });
  };

  if (isLoading) return <PageLoader className="flex-1 items-center py-0" />;
  if (error || !app || !value) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <CircleAlert className="size-8 text-rose-500" />
        <p className="text-sm font-medium text-fg">{t('Candidature introuvable')}</p>
        <p className="text-sm text-muted">{t('Elle a peut-être été supprimée.')}</p>
      </div>
    );
  }

  const phase = pipeline.phaseOf(app.status);
  const rejected = pipeline.first('rejected');
  // Sans colonne « Abandonnée », c'est « Refusée » qui reçoit les offres écartées : un seul bouton suffit.
  const withdrawn = pipeline.discard.id === rejected.id ? null : pipeline.discard;

  return (
    <>
      <header className="border-b border-line px-6 pt-5 pb-3">
        <div className="flex flex-wrap items-center gap-2 pr-8">
          <StatusMenu value={app.status} onChange={moveTo} disabled={update.isPending} />
          <span className="text-xs text-muted">{t('Modifiée {0}', formatRelative(timestampToLocalDate(app.updatedAt)))}</span>
        </div>
        <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight text-fg">{app.company}</h2>
        {app.position && <p className="text-sm text-muted">{app.position}</p>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <Segmented<Tab>
            label={t('Sections')}
            value={tab}
            onChange={setTab}
            options={[
              { value: 'details', label: t('Détails'), icon: <PenLine /> },
              { value: 'history', label: t('Suivi ({0})', app.events.length), icon: <History /> },
            ]}
          />
          <div className="flex flex-wrap gap-1">
            {app.url && (
              <a href={app.url} target="_blank" rel="noopener noreferrer" className={buttonClasses('ghost', 'sm')} title={app.url}>
                <ExternalLink /> {hostname(app.url)}
              </a>
            )}
            {withdrawn && pipeline.groupOf(app.status) !== 'closed' && (
              <Button
                variant="ghost"
                size="sm"
                title={t('Offre qui ne m’intéresse finalement plus')}
                disabled={update.isPending}
                onClick={() => moveTo(withdrawn.id)}
              >
                <Ban /> {withdrawn.label}
              </Button>
            )}
            {phase !== 'rejected' && (
              <Button
                variant="ghost"
                size="sm"
                className="hover:text-rose-600"
                title={withdrawn ? t('Réponse négative de l’entreprise') : t('Refus de l’entreprise, ou offre qui ne vous intéresse plus')}
                disabled={update.isPending}
                onClick={() => moveTo(rejected.id)}
              >
                <CircleX /> {rejected.label}
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={onDelete} className="hover:text-rose-600" aria-label={t('Supprimer')}>
              <Trash2 />
            </Button>
          </div>
        </div>
      </header>

      <Scroll>
        {tab === 'details' ? (
          <ApplicationForm value={value} onChange={onFormChange} errors={errors} tagSuggestions={collectTags(apps)} />
        ) : (
          <div className="space-y-5">
            <AddEventForm applicationId={app.id} />
            <Timeline events={app.events} application={app} />
          </div>
        )}
      </Scroll>

      {tab === 'details' && (
        <SaveFooter
          dirty={dirty}
          saving={update.isPending}
          onCancel={() => {
            setEdits({});
            setErrors({});
          }}
          onSave={save}
          saveLabel={t('Enregistrer')}
        />
      )}
    </>
  );
}
