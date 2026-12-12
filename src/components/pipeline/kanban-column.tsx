import { useDraggable, useDroppable } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDownWideNarrow, ArrowLeft, ArrowRight, ArrowUpDown, ArrowUpNarrowWide, ChevronsRightLeft, Columns3, Ellipsis, GripVertical,
  PenLine, Plus, Trash2, type LucideIcon,
} from 'lucide-react';
import { memo, useCallback, useState, type CSSProperties, type HTMLAttributes } from 'react';
import type { PipelineColumn } from '@shared/pipeline';
import type { Reminder } from '@shared/rules';
import type { Application } from '@shared/schema';
import { cn } from '@/lib/cn';
import type { ColumnSort } from '@/lib/filters';
import { toneStyle } from '@/lib/status-style';
import { StatusDot } from '../applications/status-badge';
import { Button } from '../ui/button';
import { Menu, MenuItem, MenuSeparator } from '../ui/menu';
import { ApplicationCard } from './application-card';
import { t } from '@/lib/i18n';

/** Identifiants dnd-kit : une colonne est à la fois triable (en-tête) et cible de dépôt pour les cartes. */
export const COLUMN_DRAG_PREFIX = 'column:';
export const columnDragId = (id: string) => `${COLUMN_DRAG_PREFIX}${id}`;
export type DragKind = 'card' | 'column' | 'card-target';

interface DraggableCardProps {
  app: Application;
  reminder?: Reminder;
  onOpen: (id: string) => void;
}

const DraggableCard = memo(function DraggableCard({ app, reminder, onOpen }: DraggableCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: app.id, data: { kind: 'card' satisfies DragKind } });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={() => onOpen(app.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen(app.id);
        else listeners?.onKeyDown?.(e);
      }}
      className="cursor-grab touch-manipulation rounded-xl focus-visible:outline-2 focus-visible:outline-accent active:cursor-grabbing"
      aria-label={t('{0}{1} — glisser pour changer de statut', app.company, app.position ? `, ${app.position}` : '')}
    >
      <ApplicationCard app={app} reminder={reminder} dragging={isDragging} />
    </div>
  );
});

const SORT_BUTTONS: Record<ColumnSort, { icon: LucideIcon; label: string }> = {
  updated: { icon: ArrowUpDown, label: t('Trier par note') },
  interestDesc: { icon: ArrowDownWideNarrow, label: t('Meilleures notes en premier — cliquer pour inverser') },
  interestAsc: { icon: ArrowUpNarrowWide, label: t('Moins bonnes notes en premier — cliquer pour revenir au tri par date') },
};

/** Cartes affichées d'emblée : au-delà, le glisser-déposer ralentit et personne ne les lit toutes. */
const PAGE_SIZE = 30;

export interface ColumnActions {
  onAdd: (columnId: string) => void;
  onSortChange: (columnId: string) => void;
  onToggle: (columnId: string) => void;
  onMove: (columnId: string, offset: -1 | 1) => void;
  onEdit: (column: PipelineColumn) => void;
  onInsertAfter: (column: PipelineColumn) => void;
  onDelete: (column: PipelineColumn) => void;
}

interface KanbanColumnProps {
  column: PipelineColumn;
  apps: readonly Application[];
  sort: ColumnSort;
  collapsed: boolean;
  isFirst: boolean;
  isLast: boolean;
  reminders: ReadonlyMap<string, Reminder>;
  onOpen: (id: string) => void;
  actions: ColumnActions;
}

type ColumnMenuProps = Pick<KanbanColumnProps, 'column' | 'isFirst' | 'isLast' | 'actions'>;

function ColumnMenu({ column, isFirst, isLast, actions }: ColumnMenuProps) {
  return (
    <Menu
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label={t('Options de la colonne {0}', column.label)} title={t('Options de la colonne')}>
          <Ellipsis />
        </Button>
      }
    >
      <MenuItem icon={<PenLine />} onSelect={() => actions.onEdit(column)}>{t('Modifier la colonne')}</MenuItem>
      <MenuItem icon={<Columns3 />} onSelect={() => actions.onInsertAfter(column)}>{t('Insérer une colonne à droite')}</MenuItem>
      <MenuSeparator />
      <MenuItem icon={<ArrowLeft />} disabled={isFirst} onSelect={() => actions.onMove(column.id, -1)}>{t('Déplacer à gauche')}</MenuItem>
      <MenuItem icon={<ArrowRight />} disabled={isLast} onSelect={() => actions.onMove(column.id, 1)}>{t('Déplacer à droite')}</MenuItem>
      <MenuItem icon={<ChevronsRightLeft />} onSelect={() => actions.onToggle(column.id)}>{t('Réduire')}</MenuItem>
      <MenuSeparator />
      <MenuItem icon={<Trash2 />} danger onSelect={() => actions.onDelete(column)}>{t('Supprimer la colonne')}</MenuItem>
    </Menu>
  );
}

interface DragHandle {
  /** Écouteurs du glisser : sur tout l'en-tête, pour attraper la colonne n'importe où. */
  listeners: HTMLAttributes<HTMLElement>;
  /** Rôle et focus clavier : sur la seule poignée, pour ne pas englober les boutons de l'en-tête. */
  attributes: HTMLAttributes<HTMLElement>;
}

interface ColumnHeaderProps extends KanbanColumnProps {
  handle: DragHandle;
  /** Élément qui reçoit le focus clavier du glisser. */
  activatorRef: (node: HTMLElement | null) => void;
}

function ColumnHeader({ column, apps, sort, isFirst, isLast, actions, handle, activatorRef }: ColumnHeaderProps) {
  const { icon: SortIcon, label: sortLabel } = SORT_BUTTONS[sort];
  return (
    <header
      {...handle.listeners}
      className="group/header flex cursor-grab touch-manipulation items-center gap-2 rounded-t-2xl py-2 pr-2 pl-1 active:cursor-grabbing"
    >
      <span
        ref={activatorRef}
        {...handle.attributes}
        aria-label={t('Déplacer la colonne {0}', column.label)}
        title={t('Glisser pour déplacer la colonne')}
        className="flex h-6 w-4 shrink-0 items-center justify-center rounded text-muted/40 transition-colors group-hover/header:text-muted focus-visible:text-fg"
      >
        <GripVertical className="size-3.5" aria-hidden />
      </span>
      <StatusDot status={column.id} />
      <h2 className="truncate text-sm font-semibold text-fg" title={column.label}>{column.label}</h2>
      <span className="text-sm text-muted tabular-nums">{apps.length}</span>
      <div className="ml-auto flex cursor-default">
        <Button
          variant="ghost" size="icon-sm" onClick={() => actions.onSortChange(column.id)}
          className={cn(sort !== 'updated' && 'text-accent')}
          aria-label={`${column.label} : ${sortLabel}`} title={sortLabel}
        >
          <SortIcon />
        </Button>
        <Button
          variant="ghost" size="icon-sm" onClick={() => actions.onAdd(column.id)}
          aria-label={t('Ajouter dans {0}', column.label)} title={t('Ajouter dans « {0} »', column.label)}
        >
          <Plus />
        </Button>
        <ColumnMenu column={column} isFirst={isFirst} isLast={isLast} actions={actions} />
      </div>
    </header>
  );
}

interface CardListProps {
  column: PipelineColumn;
  apps: readonly Application[];
  reminders: ReadonlyMap<string, Reminder>;
  onOpen: (id: string) => void;
}

/** Liste mémoïsée : survoler une autre colonne pendant un glisser ne redessine pas les cartes. */
const CardList = memo(function CardList({ column, apps, reminders, onOpen }: CardListProps) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const hidden = apps.length - limit;
  return (
    <div className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto px-2 pt-0.5 pb-3">
      {apps.slice(0, limit).map((app) => (
        <DraggableCard key={app.id} app={app} reminder={reminders.get(app.id)} onOpen={onOpen} />
      ))}
      {hidden > 0 && (
        <Button variant="ghost" size="sm" onClick={() => setLimit(limit + PAGE_SIZE)}>
          {t('Afficher {0} de plus sur {1}', Math.min(hidden, PAGE_SIZE), hidden)}
        </Button>
      )}
      {apps.length === 0 && column.description && (
        <p className="px-3 py-6 text-center text-xs text-muted">{column.description}</p>
      )}
    </div>
  );
});

export const KanbanColumn = memo(function KanbanColumn(props: KanbanColumnProps) {
  const { column, apps, collapsed, reminders, onOpen, actions } = props;
  const {
    setNodeRef: setSortRef, setActivatorNodeRef, listeners, attributes, transform, transition, isDragging,
  } = useSortable({ id: columnDragId(column.id), data: { kind: 'column' satisfies DragKind } });
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: column.id, data: { kind: 'card-target' satisfies DragKind } });
  const ref = useCallback((node: HTMLElement | null) => {
    setSortRef(node);
    setDropRef(node);
  }, [setSortRef, setDropRef]);

  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition };
  const handle: DragHandle = {
    listeners: listeners ?? {},
    attributes: { ...attributes, 'aria-roledescription': t('poignée de colonne') },
  };
  const frame = cn(
    'flex shrink-0 flex-col rounded-2xl border-t-3 bg-subtle/70',
    toneStyle(column.tone).column,
    isOver && 'bg-accent/10 ring-2 ring-accent/50',
    isDragging && 'z-10 opacity-80 shadow-2xl ring-2 ring-accent/40',
  );

  if (collapsed) {
    return (
      <section ref={ref} style={style} className={cn(frame, 'w-11')} aria-label={column.label}>
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...handle.attributes}
          {...handle.listeners}
          onClick={() => actions.onToggle(column.id)}
          className="flex flex-1 cursor-grab flex-col items-center gap-3 rounded-2xl py-3 text-sm text-muted transition-colors hover:text-fg active:cursor-grabbing"
          aria-label={t('Déplier {0}', column.label)}
          title={t('Déplier « {0} » (glisser pour déplacer)', column.label)}
        >
          <span className="text-xs font-semibold tabular-nums">{apps.length}</span>
          <span className="font-medium whitespace-nowrap [writing-mode:vertical-rl]">{column.label}</span>
        </button>
      </section>
    );
  }

  return (
    <section ref={ref} style={style} className={cn(frame, 'w-72')} aria-label={column.label}>
      <ColumnHeader {...props} handle={handle} activatorRef={setActivatorNodeRef} />
      <CardList column={column} apps={apps} reminders={reminders} onOpen={onOpen} />
    </section>
  );
});
