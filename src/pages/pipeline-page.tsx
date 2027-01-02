import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, pointerWithin, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, horizontalListSortingStrategy } from '@dnd-kit/sortable';
import { Columns3, Download, Plus, Search, Upload } from 'lucide-react';
import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { deletionProblem, type Pipeline, type PipelineColumn } from '@shared/pipeline';
import type { Application } from '@shared/schema';
import { matchesSearch } from '@shared/text';
import { ExportDialog } from '@/components/export/export-dialog';
import { ApplicationCard } from '@/components/pipeline/application-card';
import { ColumnDialog, type ColumnDialogTarget } from '@/components/pipeline/column-dialog';
import { DeleteColumnDialog } from '@/components/pipeline/delete-column-dialog';
import {
  COLUMN_DRAG_PREFIX, KanbanColumn, columnDragId, type ColumnActions, type DragKind,
} from '@/components/pipeline/kanban-column';
import { Button, buttonClasses } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/field';
import { EmptyState, PageHeader, PageLoader } from '@/components/ui/misc';
import { useReminders } from '@/hooks/use-reminders';
import { useSheetActions } from '@/hooks/use-sheet';
import { isStringArray, useStoredState } from '@/hooks/use-stored-state';
import { tourApplicationIds, useTutorialOpen } from '@/lib/dialogs';
import { usePlaying } from '@/lib/game-mode';
import { nextColumnSort, sortColumn, type ColumnSort } from '@/lib/filters';
import { useApplications, usePipeline, useReorderColumns, useUpdateApplication } from '@/lib/queries';
import { t, tt } from '@/lib/i18n';

type ColumnSorts = Readonly<Record<string, ColumnSort | undefined>>;

const NO_APPS: readonly Application[] = [];

function groupByColumn(apps: readonly Application[], sorts: ColumnSorts, pipeline: Pipeline): Map<string, Application[]> {
  const buckets = new Map<string, Application[]>(pipeline.columns.map((c) => [c.id, []]));
  for (const app of apps) buckets.get(app.status)?.push(app);
  return new Map([...buckets].map(([id, list]) => [id, sortColumn(list, sorts[id] ?? 'updated', pipeline)]));
}

interface BoardFiltersProps {
  query: string;
  onQuery: (value: string) => void;
  minInterest: number;
  onMinInterest: (value: number) => void;
}

function BoardFilters({ query, onQuery, minInterest, onMinInterest }: BoardFiltersProps) {
  return (
    <>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <Input value={query} onChange={(e) => onQuery(e.target.value)} placeholder={t('Filtrer')} className="w-44 pl-9" aria-label={t('Filtrer')} />
      </div>
      <Select value={minInterest} onChange={(e) => onMinInterest(Number(e.target.value))} className="w-auto" aria-label={t('Intérêt minimum')}>
        <option value={0}>{t('Tout intérêt')}</option>
        {[3, 4, 5].map((n) => <option key={n} value={n}>{n === 5 ? t('5 étoiles') : t('{0} étoiles et plus', n)}</option>)}
      </Select>
    </>
  );
}

function EmptyBoard({ onNew }: { onNew: () => void }) {
  return (
    <EmptyState
      className="py-6"
      icon={<Columns3 />}
      title={t('Votre pipeline est vide')}
      description={t('Ajoutez une première candidature ou importez votre fichier de suivi existant.')}
      action={
        <>
          <Button variant="primary" onClick={onNew}><Plus /> {t('Nouvelle candidature')}</Button>
          <Link to="/import" className={buttonClasses('secondary')}><Upload /> {t('Importer')}</Link>
        </>
      }
    />
  );
}

function useBoardSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Appui long au doigt : un balayage fait défiler.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }),
  );
}

const kindOf = (data: { current?: Record<string, unknown> | undefined } | null | undefined): DragKind | undefined =>
  data?.current?.kind as DragKind | undefined;

const collisionDetection: CollisionDetection = (args) => {
  const draggingColumn = kindOf(args.active.data) === 'column';
  const droppableContainers = args.droppableContainers.filter(
    (c) => kindOf(c.data) === (draggingColumn ? 'column' : 'card-target'),
  );
  return draggingColumn ? closestCenter({ ...args, droppableContainers }) : pointerWithin({ ...args, droppableContainers });
};

/** Glisser une carte change sa colonne ; glisser un en-tête change l'ordre des colonnes. */
function useBoardDrag(apps: readonly Application[], reorder: (ids: string[]) => void) {
  const pipeline = usePipeline();
  const update = useUpdateApplication();
  const touring = useTutorialOpen();
  const sensors = useBoardSensors();
  const [active, setActive] = useState<{ kind: DragKind; id: string } | null>(null);
  const card = active?.kind === 'card' ? apps.find((a) => a.id === active.id) : undefined;

  const onDragStart = (e: DragStartEvent) => setActive({ kind: kindOf(e.active.data) ?? 'card', id: String(e.active.id) });
  const onDragEnd = (e: DragEndEvent) => {
    setActive(null);
    if (!e.over) return;
    if (kindOf(e.active.data) === 'column') {
      const ids = pipeline.columns.map((c) => c.id);
      const from = ids.indexOf(String(e.active.id).slice(COLUMN_DRAG_PREFIX.length));
      const to = ids.indexOf(String(e.over.id).slice(COLUMN_DRAG_PREFIX.length));
      if (from !== -1 && to !== -1 && from !== to) reorder(arrayMove(ids, from, to));
      return;
    }
    const target = String(e.over.id);
    const app = apps.find((a) => a.id === e.active.id);
    if (!app || !pipeline.isVisible(target) || target === app.status) return;
    // La candidature de la visite attend d'être triée.
    if (touring && app.status === pipeline.inbox.id && tourApplicationIds().includes(app.id)) {
      toast.info(t('{0} reste dans « {1} » jusqu’au tri de la visite.', app.company, pipeline.inbox.label));
      return;
    }
    update.mutate(
      { id: app.id, patch: { status: target } },
      { onSuccess: () => toast.success(`${app.company} → ${pipeline.get(target).label}`) },
    );
  };

  return { sensors, card, onDragStart, onDragEnd, onDragCancel: () => setActive(null) };
}

interface BoardState {
  pipeline: Pipeline;
  collapsed: string[];
}

function useColumnActions(
  state: BoardState,
  setters: {
    openNew: (status?: string) => void;
    setSorts: (update: (prev: ColumnSorts) => ColumnSorts) => void;
    setCollapsed: (value: string[]) => void;
    reorder: (ids: string[]) => void;
    setDialog: (target: ColumnDialogTarget) => void;
    setDeleting: (column: PipelineColumn) => void;
  },
): ColumnActions {
  const latest = useRef({ state, setters });
  // Les actions ne servent que dans des gestionnaires d'événements.
  useLayoutEffect(() => {
    latest.current = { state, setters };
  });
  return useMemo<ColumnActions>(() => {
    const get = () => latest.current;
    return {
      onAdd: (id) => get().setters.openNew(id),
      onSortChange: (id) => get().setters.setSorts((prev) => ({ ...prev, [id]: nextColumnSort(prev[id] ?? 'updated') })),
      onToggle: (id) => {
        const { state: { collapsed }, setters: s } = get();
        s.setCollapsed(collapsed.includes(id) ? collapsed.filter((c) => c !== id) : [...collapsed, id]);
      },
      onMove: (id, offset) => {
        const ids = get().state.pipeline.columns.map((c) => c.id);
        const from = ids.indexOf(id);
        get().setters.reorder(arrayMove(ids, from, from + offset));
      },
      onEdit: (column) => get().setters.setDialog({ mode: 'edit', column }),
      onInsertAfter: (after) => get().setters.setDialog({ mode: 'create', after }),
      onDelete: (column) => {
        const problem = deletionProblem(get().state.pipeline, column.id);
        if (problem) toast.error(tt(problem));
        else get().setters.setDeleting(column);
      },
    };
  }, []);
}

export function PipelinePage() {
  const { data: apps = NO_APPS, isLoading } = useApplications();
  const pipeline = usePipeline();
  const reorder = useReorderColumns();
  const sheet = useSheetActions();
  const playing = usePlaying();
  const drag = useBoardDrag(apps, reorder.mutate);
  const { byId: reminders } = useReminders();
  const [query, setQuery] = useState('');
  const [minInterest, setMinInterest] = useState(0);
  const [sorts, setSorts] = useState<ColumnSorts>({});
  const [collapsed, setCollapsed] = useStoredState<string[]>('collapsed-columns', [], isStringArray);
  const [dialog, setDialog] = useState<ColumnDialogTarget | null>(null);
  const [deleting, setDeleting] = useState<PipelineColumn | null>(null);
  const [exporting, setExporting] = useState(false);
  const deferredQuery = useDeferredValue(query);

  const matching = useMemo(
    () => (deferredQuery === '' && minInterest === 0
      ? apps
      : apps.filter((a) => a.interest >= minInterest && matchesSearch([a.company, a.position, a.location, a.source, ...a.tags], deferredQuery))),
    [apps, deferredQuery, minInterest],
  );
  const groups = useMemo(() => groupByColumn(matching, sorts, pipeline), [matching, sorts, pipeline]);
  const columnIds = useMemo(() => pipeline.columns.map((c) => columnDragId(c.id)), [pipeline]);

  const actions = useColumnActions(
    { pipeline, collapsed },
    {
      openNew: sheet.openNew, setSorts, setCollapsed, setDialog, setDeleting,
      reorder: (ids) => reorder.mutate(ids),
    },
  );

  const filtered = matching.length !== apps.length;

  return (
    <div className="flex h-full flex-col px-4 pt-6 sm:px-6">
      <PageHeader
        title={t('Pipeline')}
        description={t('Glissez les cartes ou les en-têtes de colonne pour tout réorganiser.')}
        actions={
          <>
            <BoardFilters query={query} onQuery={setQuery} minInterest={minInterest} onMinInterest={setMinInterest} />
            <Button onClick={() => setExporting(true)} disabled={apps.length === 0} title={filtered ? t('Exporter les candidatures filtrées') : t('Exporter toutes les candidatures')}>
              <Download /> {t('Exporter')}
            </Button>
            <Button data-tour="new-column" onClick={() => setDialog({ mode: 'create' })}><Columns3 /> {t('Nouvelle colonne')}</Button>
          </>
        }
      />

      {isLoading ? (
        <PageLoader className="flex-1 items-center py-0" />
      ) : (
        <DndContext
          sensors={drag.sensors}
          collisionDetection={collisionDetection}
          onDragStart={drag.onDragStart}
          onDragEnd={drag.onDragEnd}
          onDragCancel={drag.onDragCancel}
        >
          {apps.length === 0 && <EmptyBoard onNew={() => sheet.openNew()} />}
          <div data-tour="board" className="-mx-4 flex min-h-0 flex-1 gap-2.5 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6">
            <SortableContext items={columnIds} strategy={horizontalListSortingStrategy}>
              {pipeline.columns.map((column, i) => (
                <KanbanColumn
                  key={column.id}
                  column={column}
                  apps={groups.get(column.id) ?? NO_APPS}
                  sort={sorts[column.id] ?? 'updated'}
                  collapsed={collapsed.includes(column.id)}
                  isFirst={i === 0}
                  isLast={i === pipeline.columns.length - 1}
                  reminders={reminders}
                  onOpen={sheet.open}
                  actions={actions}
                />
              ))}
            </SortableContext>
          </div>
          {/* Hors de la page : dans le jeu, elle est posée sur un tableau, et la carte s'écarterait de la souris. */}
          {createPortal(
            <DragOverlay dropAnimation={null} className={playing ? 'game' : undefined}>
              {drag.card && <div className="w-68"><ApplicationCard app={drag.card} reminder={reminders.get(drag.card.id)} overlay /></div>}
            </DragOverlay>,
            document.body,
          )}
        </DndContext>
      )}

      <ColumnDialog target={dialog} onClose={() => setDialog(null)} />
      <DeleteColumnDialog column={deleting} count={apps.filter((a) => a.status === deleting?.id).length} onClose={() => setDeleting(null)} />
      <ExportDialog
        open={exporting}
        onOpenChange={setExporting}
        applications={matching}
        scope={filtered ? t('Candidatures affichées (filtres appliqués)') : undefined}
      />
    </div>
  );
}
