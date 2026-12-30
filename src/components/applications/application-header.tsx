import { Ban, CircleX, ExternalLink, History, PenLine, Trash2 } from 'lucide-react';
import { timestampToLocalDate } from '@shared/dates';
import type { ApplicationWithEvents } from '@shared/schema';
import { formatRelative, hostname } from '@/lib/format';
import { t } from '@/lib/i18n';
import { usePipeline } from '@/lib/queries';
import { Button, buttonClasses } from '../ui/button';
import { Segmented } from '../ui/misc';
import { StatusMenu } from './status-badge';

export type Tab = 'details' | 'history';

interface ApplicationHeaderProps {
  app: ApplicationWithEvents;
  tab: Tab;
  onTab: (tab: Tab) => void;
  /** Changement de colonne en cours, ou retenu par la visite guidée. */
  moving: boolean;
  onMove: (status: string) => void;
  onDelete: () => void;
}

export function ApplicationHeader({ app, tab, onTab, moving, onMove, onDelete }: ApplicationHeaderProps) {
  const pipeline = usePipeline();
  const phase = pipeline.phaseOf(app.status);
  const rejected = pipeline.first('rejected');
  // Sans « Abandonnée », « Refusée » reçoit déjà les offres écartées.
  const withdrawn = pipeline.discard.id === rejected.id ? null : pipeline.discard;

  return (
    <header className="border-b border-line px-6 pt-5 pb-3">
      <div className="flex flex-wrap items-center gap-2 pr-8">
        <StatusMenu value={app.status} onChange={onMove} disabled={moving} />
        <span className="text-xs text-muted">{t('Modifiée {0}', formatRelative(timestampToLocalDate(app.updatedAt)))}</span>
      </div>
      <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight text-fg">{app.company}</h2>
      {app.position && <p className="text-sm text-muted">{app.position}</p>}
      <div className="mt-4">
        <Segmented<Tab>
          size="lg"
          label={t('Sections')}
          value={tab}
          onChange={onTab}
          options={[
            { value: 'details', label: t('Détails'), icon: <PenLine /> },
            { value: 'history', label: t('Suivi ({0})', app.events.length), icon: <History />, tour: 'tab-history' },
          ]}
        />
        <div className="mt-2 flex flex-wrap justify-end gap-1">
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
              disabled={moving}
              onClick={() => onMove(withdrawn.id)}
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
              disabled={moving}
              onClick={() => onMove(rejected.id)}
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
  );
}
