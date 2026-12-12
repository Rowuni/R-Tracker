import { ArrowRight, Ban, ExternalLink, Lightbulb, Plus, Send } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { timestampToLocalDate } from '@shared/dates';
import { parseUrl } from '@shared/import/normalizers';
import type { Application } from '@shared/schema';
import { StatusDot } from '@/components/applications/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { EmptyState, PageHeader, PageLoader } from '@/components/ui/misc';
import { Stars } from '@/components/ui/stars';
import { useSheetActions } from '@/hooks/use-sheet';
import { formatRelative, hostname } from '@/lib/format';
import { useApplications, useCreateApplication, usePipeline, useUpdateApplication } from '@/lib/queries';
import { t } from '@/lib/i18n';

function QuickIdeaForm() {
  const create = useCreateApplication();
  const pipeline = usePipeline();
  const [company, setCompany] = useState('');
  const [position, setPosition] = useState('');
  const [link, setLink] = useState('');
  const [notes, setNotes] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!company.trim()) return;
    const url = parseUrl(link);
    if (url.invalid) {
      toast.error(t('Le lien doit être une adresse web (https://…)'));
      return;
    }
    create.mutate(
      { company, position, url: url.value, notes, status: pipeline.defaultColumn.id },
      {
        onSuccess: (app) => {
          toast.success(t('Idée ajoutée : {0}', app.company));
          setCompany('');
          setPosition('');
          setLink('');
          setNotes('');
        },
      },
    );
  };

  return (
    <Card className="mb-8 p-4">
      <form onSubmit={submit} className="grid grid-cols-1 gap-2 md:grid-cols-[1.2fr_1.2fr_1fr_1.5fr_auto]">
        <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder={t('Entreprise *')} aria-label={t('Entreprise')} required />
        <Input value={position} onChange={(e) => setPosition(e.target.value)} placeholder={t('Poste ou piste')} aria-label={t('Poste')} />
        <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder={t('Lien (optionnel)')} aria-label={t('Lien')} />
        <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('Pourquoi cette idée ?')} aria-label={t('Note')} />
        <Button type="submit" variant="primary" disabled={!company.trim() || create.isPending}>
          <Plus /> {t('Ajouter')}
        </Button>
      </form>
    </Card>
  );
}

interface IdeaCardProps {
  app: Application;
  onOpen: (id: string) => void;
  onMove: (app: Application, status: string) => void;
}

function IdeaCard({ app, onOpen, onMove }: IdeaCardProps) {
  const pipeline = usePipeline();
  const { ready } = pipeline;
  const isReady = app.status === ready.id;
  return (
    <Card className="flex flex-col p-4">
      <button type="button" onClick={() => onOpen(app.id)} className="text-left">
        <div className="flex items-start justify-between gap-2">
          <p className="font-semibold text-fg">{app.company}</p>
          <Stars value={app.interest} size="xs" className="mt-1" />
        </div>
        {app.position && <p className="mt-0.5 text-sm text-muted">{app.position}</p>}
        {app.notes && <p className="mt-2 line-clamp-3 text-sm text-fg/80">{app.notes}</p>}
      </button>
      <div className="mt-3 flex items-center gap-2 text-xs text-muted">
        <span>{t('Ajoutée {0}', formatRelative(timestampToLocalDate(app.createdAt)))}</span>
        {app.url && (
          <a href={app.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-accent">
            <ExternalLink className="size-3" /> {hostname(app.url)}
          </a>
        )}
      </div>
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        {!isReady && (
          <Button size="sm" onClick={() => onMove(app, ready.id)}>
            <ArrowRight /> {ready.label}
          </Button>
        )}
        <Button size="sm" variant={isReady ? 'primary' : 'ghost'} onClick={() => onMove(app, pipeline.first('sent').id)}>
          <Send /> {t('J’ai postulé')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          title={t('Classer dans « {0} »', pipeline.discard.label)}
          onClick={() => onMove(app, pipeline.discard.id)}
        >
          <Ban /> {t('Abandonner')}
        </Button>
      </div>
    </Card>
  );
}

function sortIdeas(apps: Application[]): Application[] {
  return [...apps].sort((a, b) => b.interest - a.interest || b.createdAt.localeCompare(a.createdAt));
}

export function IdeasPage() {
  const { data: apps = [], isLoading } = useApplications();
  const update = useUpdateApplication();
  const sheet = useSheetActions();
  const pipeline = usePipeline();
  // La boîte de réception a sa propre page (Trier), sauf si c'est la seule colonne de prospection.
  const sections = useMemo(() => {
    const prospects = pipeline.inPhase('prospect');
    const columns = prospects.length > 1 ? prospects.filter((c) => c.id !== pipeline.inbox.id) : prospects;
    return columns.map((column) => ({ column, items: sortIdeas(apps.filter((a) => a.status === column.id)) }));
  }, [apps, pipeline]);

  const onMove = (app: Application, status: string) => {
    update.mutate(
      { id: app.id, patch: { status } },
      { onSuccess: () => toast.success(`${app.company} → ${pipeline.get(status).label}`) },
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
      <PageHeader
        title={t('Idées')}
        description={t('Notez les entreprises et offres repérées, puis transformez-les en candidatures.')}
      />
      <QuickIdeaForm />

      {isLoading ? (
        <PageLoader className="py-20" />
      ) : sections.every((s) => s.items.length === 0) ? (
        <EmptyState
          icon={<Lightbulb />}
          title={t('Aucune idée pour l’instant')}
          description={t('Une entreprise ou une annonce vous intéresse ? Notez-la ci-dessus pour ne pas l’oublier.')}
        />
      ) : (
        <div className="space-y-10">
          {sections.map(({ column, items }) => (
            <section key={column.id}>
              <div className="mb-3 flex items-center gap-2">
                <StatusDot status={column.id} />
                <h2 className="text-sm font-semibold text-fg">{column.label}</h2>
                <span className="text-sm text-muted">{items.length}</span>
              </div>
              {items.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                  {column.description || t('Aucune candidature dans cette colonne.')}
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {items.map((app) => <IdeaCard key={app.id} app={app} onOpen={sheet.open} onMove={onMove} />)}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
