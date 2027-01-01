import { Download, List, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { ApplicationsTable } from '@/components/applications/applications-table';
import { StatusOptions } from '@/components/applications/status-badge';
import { ExportDialog } from '@/components/export/export-dialog';
import { Button, buttonClasses } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Input, Select } from '@/components/ui/field';
import { EmptyState, PageHeader, PageLoader } from '@/components/ui/misc';
import { useReminders } from '@/hooks/use-reminders';
import { useSheetActions } from '@/hooks/use-sheet';
import {
  EMPTY_FILTERS,
  distinctValues,
  filterApplications,
  nextSort,
  sortApplications,
  type Filters,
  type SortState,
} from '@/lib/filters';
import { pluralize } from '@/lib/format';
import { useApplications, useBulkDelete, useBulkUpdate, usePipeline } from '@/lib/queries';
import { t } from '@/lib/i18n';

function FilterBar({ filters, onChange, sources, tags }: { filters: Filters; onChange: (f: Filters) => void; sources: string[]; tags: string[] }) {
  const active = filters.query || filters.status !== 'all' || filters.source || filters.tag;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <div className="relative min-w-56 flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <Input
          value={filters.query}
          onChange={(e) => onChange({ ...filters, query: e.target.value })}
          placeholder={t('Entreprise, poste, notes…')}
          className="pl-9"
          aria-label={t('Filtrer les candidatures')}
        />
      </div>
      <Select value={filters.status} onChange={(e) => onChange({ ...filters, status: e.target.value })} className="w-auto" aria-label={t('Statut')}>
        <option value="all">{t('Tous les statuts')}</option>
        <option value="prospect">{t('Prospection')}</option>
        <option value="active">{t('En cours')}</option>
        <option value="closed">{t('Clôturées')}</option>
        <StatusOptions />
      </Select>
      {sources.length > 0 && (
        <Select value={filters.source} onChange={(e) => onChange({ ...filters, source: e.target.value })} className="w-auto" aria-label={t('Source')}>
          <option value="">{t('Toutes les sources')}</option>
          {sources.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      )}
      {tags.length > 0 && (
        <Select value={filters.tag} onChange={(e) => onChange({ ...filters, tag: e.target.value })} className="w-auto" aria-label={t('Tag')}>
          <option value="">{t('Tous les tags')}</option>
          {tags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
        </Select>
      )}
      {active && (
        <Button variant="ghost" size="sm" onClick={() => onChange(EMPTY_FILTERS)}>
          <X /> {t('Réinitialiser')}
        </Button>
      )}
    </div>
  );
}

/** Reste dans la page : la barre disparaît dès que la sélection est vide, avant la réponse du serveur. */
function useBulkActions(ids: string[], onDeleted: () => void) {
  const pipeline = usePipeline();
  const confirm = useConfirm();
  const bulkDelete = useBulkDelete();
  const bulkUpdate = useBulkUpdate();

  const setStatus = (value: string) => {
    if (!pipeline.isVisible(value)) return;
    bulkUpdate.mutate(
      { ids, patch: { status: value } },
      { onSuccess: ({ updated }) => toast.success(`${pluralize(updated, 'candidature')} → ${pipeline.get(value).label}`) },
    );
  };

  const remove = async () => {
    const ok = await confirm({
      title: t('Supprimer {0} ?', pluralize(ids.length, 'candidature')),
      description: t('Cette action est définitive (pensez à exporter une sauvegarde avant).'),
      confirmLabel: t('Supprimer'),
      danger: true,
    });
    if (!ok) return;
    bulkDelete.mutate(ids, {
      onSuccess: ({ deleted }) => {
        onDeleted();
        toast.success(pluralize(deleted, 'candidature supprimée', 'candidatures supprimées'));
      },
    });
  };

  return { setStatus, remove };
}

interface SelectionBarProps {
  count: number;
  onStatus: (status: string) => void;
  onExport: () => void;
  onDelete: () => void;
  onClear: () => void;
}

function SelectionBar({ count, onStatus, onExport, onDelete, onClear }: SelectionBarProps) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-accent/5 px-3 py-2 ring-1 ring-accent/20">
      <span className="text-sm font-medium text-fg">{pluralize(count, 'sélectionnée', 'sélectionnées')}</span>
      <Select value="" onChange={(e) => onStatus(e.target.value)} className="h-8 w-auto text-xs" aria-label={t('Changer le statut')}>
        <option value="" disabled>{t('Changer le statut…')}</option>
        <StatusOptions />
      </Select>
      <Button size="sm" onClick={onExport}><Download /> {t('Exporter')}</Button>
      <Button size="sm" variant="ghost" className="text-rose-600 hover:text-rose-700" onClick={onDelete}><Trash2 /> {t('Supprimer')}</Button>
      <Button size="sm" variant="ghost" className="ml-auto" onClick={onClear}>{t('Désélectionner')}</Button>
    </div>
  );
}

export function ApplicationsPage() {
  const { data: apps = [], isLoading } = useApplications();
  const pipeline = usePipeline();
  const sheet = useSheetActions();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<SortState>({ key: 'updatedAt', dir: 'desc' });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [exportOpen, setExportOpen] = useState(false);

  const rows = useMemo(() => sortApplications(filterApplications(apps, filters, pipeline), sort, pipeline), [apps, filters, sort, pipeline]);
  const { byId: reminders } = useReminders();
  const sources = useMemo(() => distinctValues(apps, (a) => [a.source]), [apps]);
  const tags = useMemo(() => distinctValues(apps, (a) => a.tags), [apps]);
  const selectedIds = rows.filter((a) => selected.has(a.id)).map((a) => a.id);

  const clearSelection = () => setSelected(new Set());
  const bulk = useBulkActions(selectedIds, clearSelection);

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const toggleAll = () => setSelected(selectedIds.length === rows.length ? new Set() : new Set(rows.map((a) => a.id)));

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
      <PageHeader
        title={t('Candidatures')}
        description={apps.length > 0 ? t('{0} sur {1}', pluralize(rows.length, 'résultat'), apps.length) : undefined}
        actions={
          <>
            <Button onClick={() => setExportOpen(true)} disabled={rows.length === 0}><Download /> {t('Exporter…')}</Button>
            <Button variant="primary" onClick={() => sheet.openNew()}><Plus /> {t('Ajouter')}</Button>
          </>
        }
      />

      {isLoading ? (
        <PageLoader className="py-20" />
      ) : apps.length === 0 ? (
        <EmptyState
          icon={<List />}
          title={t('Aucune candidature')}
          description={t('Commencez par en ajouter une, ou importez un fichier Excel / JSON.')}
          action={
            <>
              <Button variant="primary" onClick={() => sheet.openNew()}><Plus /> {t('Nouvelle candidature')}</Button>
              <Link to="/import" className={buttonClasses('secondary')}><Upload /> {t('Importer')}</Link>
            </>
          }
        />
      ) : (
        <>
          <FilterBar filters={filters} onChange={setFilters} sources={sources} tags={tags} />
          {selectedIds.length > 0 && (
            <SelectionBar count={selectedIds.length} onStatus={bulk.setStatus} onExport={() => setExportOpen(true)} onDelete={bulk.remove} onClear={clearSelection} />
          )}
          {rows.length === 0 ? (
            <EmptyState icon={<Search />} title={t('Aucun résultat')} description={t('Essayez d’élargir vos filtres.')} />
          ) : (
            <ApplicationsTable
              apps={rows}
              reminders={reminders}
              selected={selected}
              onToggle={toggle}
              onToggleAll={toggleAll}
              sort={sort}
              onSort={(key) => setSort(nextSort(sort, key))}
              onOpen={sheet.open}
            />
          )}
        </>
      )}

      <ExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        applications={selectedIds.length > 0 ? rows.filter((a) => selected.has(a.id)) : rows}
        scope={selectedIds.length > 0 ? t('Candidatures sélectionnées') : rows.length < apps.length ? t('Candidatures affichées (filtres appliqués)') : undefined}
      />
    </div>
  );
}
