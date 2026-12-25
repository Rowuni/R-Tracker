import { Download, List, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ApplicationsTable } from '@/components/applications/applications-table';
import { StatusOptions } from '@/components/applications/status-badge';
import { ExportDialog } from '@/components/export-dialog';
import { Button, buttonClasses } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Input, Select } from '@/components/ui/field';
import { EmptyState, Page, PageHeader, PageLoader } from '@/components/ui/misc';
import { useReminders } from '@/hooks/use-reminders';
import { useSheetActions } from '@/hooks/use-sheet';
import { useUrlText, useUrlUpdate } from '@/hooks/use-url-state';
import {
  EMPTY_FILTERS,
  distinctValues,
  filterApplications,
  formatSort,
  nextSort,
  parseSort,
  sortApplications,
  type Filters,
} from '@/lib/filters';
import { pluralize } from '@/lib/format';
import { GROUP_LABELS } from '@/lib/labels';
import { useApplications, useBulkDelete, useBulkUpdate, usePipeline } from '@/lib/queries';
import { t } from '@/lib/i18n';

/** Filtres et tri gardés dans l'adresse. Une valeur qui n'existe plus est ignorée. */
function useFilters(sources: readonly string[], tags: readonly string[]) {
  const pipeline = usePipeline();
  const [params] = useSearchParams();
  const update = useUrlUpdate();
  const [query, setQuery, flushQuery] = useUrlText('q');
  const status = params.get('statut') ?? '';
  const source = params.get('source') ?? '';
  const tag = params.get('tag') ?? '';
  const rawSort = params.get('tri');
  const known = Object.hasOwn(GROUP_LABELS, status) || pipeline.isVisible(status);

  const filters = useMemo<Filters>(() => ({
    query,
    status: known ? status : EMPTY_FILTERS.status,
    source: sources.includes(source) ? source : '',
    tag: tags.includes(tag) ? tag : '',
  }), [query, known, status, source, sources, tag, tags]);
  const sort = useMemo(() => parseSort(rawSort), [rawSort]);

  const setFilters = (next: Filters) => {
    if (next.query !== query) setQuery(next.query);
    if (next.status === filters.status && next.source === filters.source && next.tag === filters.tag) return;
    update({
      statut: next.status === EMPTY_FILTERS.status ? null : next.status,
      source: next.source || null,
      tag: next.tag || null,
    }, { replace: true });
  };
  return { filters, setFilters, flushQuery, sort, setSort: (next: typeof sort) => update({ tri: formatSort(next) }, { replace: true }) };
}

interface FilterBarProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
  onQueryBlur: () => void;
  sources: readonly string[];
  tags: readonly string[];
  found: number;
}

function FilterBar({ filters, onChange, onQueryBlur, sources, tags, found }: FilterBarProps) {
  const active = filters.query || filters.status !== 'all' || filters.source || filters.tag;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <div className="relative min-w-56 flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <Input
          value={filters.query}
          onChange={(e) => onChange({ ...filters, query: e.target.value })}
          onBlur={onQueryBlur}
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
        <>
          <Button variant="ghost" onClick={() => onChange(EMPTY_FILTERS)}>
            <X /> {t('Réinitialiser')}
          </Button>
          <span role="status" className="text-sm text-muted">{pluralize(found, 'résultat')}</span>
        </>
      )}
    </div>
  );
}

export function ApplicationsPage() {
  const { data: apps = [], isLoading } = useApplications();
  const pipeline = usePipeline();
  const sheet = useSheetActions();
  const confirm = useConfirm();
  const bulkDelete = useBulkDelete();
  const bulkUpdate = useBulkUpdate();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [exportOpen, setExportOpen] = useState(false);

  const sources = useMemo(() => distinctValues(apps, (a) => [a.source]), [apps]);
  const tags = useMemo(() => distinctValues(apps, (a) => a.tags), [apps]);
  const { filters, setFilters, flushQuery, sort, setSort } = useFilters(sources, tags);
  const rows = useMemo(() => sortApplications(filterApplications(apps, filters, pipeline), sort, pipeline), [apps, filters, sort, pipeline]);
  const { byId: reminders } = useReminders();
  const selectedIds = rows.filter((a) => selected.has(a.id)).map((a) => a.id);

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const toggleAll = () => setSelected(selectedIds.length === rows.length ? new Set() : new Set(rows.map((a) => a.id)));

  const onBulkStatus = (value: string) => {
    if (!pipeline.isVisible(value)) return;
    bulkUpdate.mutate(
      { ids: selectedIds, patch: { status: value } },
      { onSuccess: ({ updated }) => toast.success(`${pluralize(updated, 'candidature')} → ${pipeline.get(value).label}`) },
    );
  };

  const onBulkDelete = async () => {
    const ok = await confirm({
      title: t('Supprimer {0} ?', pluralize(selectedIds.length, 'candidature')),
      description: t('Cette action est définitive (pensez à exporter une sauvegarde avant).'),
      confirmLabel: t('Supprimer'),
      danger: true,
    });
    if (!ok) return;
    bulkDelete.mutate(selectedIds, {
      onSuccess: ({ deleted }) => {
        setSelected(new Set());
        toast.success(pluralize(deleted, 'candidature supprimée', 'candidatures supprimées'));
      },
    });
  };

  return (
    <Page>
      <PageHeader
        title={t('Candidatures')}
        actions={apps.length > 0 && <Button onClick={() => setExportOpen(true)} disabled={rows.length === 0}><Download /> {t('Exporter')}</Button>}
      />

      {isLoading ? (
        <PageLoader className="py-20" />
      ) : apps.length === 0 ? (
        <EmptyState
          icon={<List />}
          title={t('Aucune candidature')}
          action={
            <>
              <Button variant="primary" onClick={() => sheet.openNew()}><Plus /> {t('Nouvelle candidature')}</Button>
              <Link to="/import" className={buttonClasses('secondary')}><Upload /> {t('Importer')}</Link>
            </>
          }
        />
      ) : (
        <>
          <FilterBar filters={filters} onChange={setFilters} onQueryBlur={flushQuery} sources={sources} tags={tags} found={rows.length} />
          {selectedIds.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-accent/8 px-3 py-2">
              <span className="text-sm font-medium text-fg">{pluralize(selectedIds.length, 'sélectionnée', 'sélectionnées')}</span>
              <Select value="" onChange={(e) => onBulkStatus(e.target.value)} className="h-8 w-auto text-xs" aria-label={t('Changer le statut')}>
                <option value="" disabled>{t('Changer le statut…')}</option>
                <StatusOptions />
              </Select>
              <Button size="sm" onClick={() => setExportOpen(true)}><Download /> {t('Exporter')}</Button>
              <Button size="sm" variant="ghost" className="text-rose-600 hover:text-rose-700" onClick={onBulkDelete}><Trash2 /> {t('Supprimer')}</Button>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected(new Set())}>{t('Désélectionner')}</Button>
            </div>
          )}
          {rows.length === 0 ? (
            <EmptyState icon={<Search />} title={t('Aucun résultat')} />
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
      />
    </Page>
  );
}
