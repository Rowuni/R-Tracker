import { Archive, Check, ChevronsUpDown, FolderOpen, Plus, Settings2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import type { SearchSummary } from '@shared/searches';
import { cn } from '@/lib/cn';
import { closeNewSearch, openNewSearch, useNewSearchOpen } from '@/lib/dialogs';
import { t, tl } from '@/lib/i18n';
import { useActivateSearch, useCreateSearch, useSearches, useUpdateSearch } from '@/lib/queries';
import { Button } from './ui/button';
import { Modal } from './ui/dialog';
import { Field, Input } from './ui/field';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from './ui/menu';
import { Switch } from './ui/misc';

/** La recherche ouverte, et les autres. */
export function useActiveSearch(): { active: SearchSummary | null; searches: SearchSummary[] } {
  const { data } = useSearches();
  const searches = data?.searches ?? [];
  return { active: searches.find((s) => s.id === data?.active) ?? null, searches };
}

export const searchLabel = (search: Pick<SearchSummary, 'name'>): string => tl(search.name);

/* ------------------------------ Nouvelle recherche ------------------------------ */

function NewSearchForm({ onDone }: { onDone: () => void }) {
  const { active } = useActiveSearch();
  const create = useCreateSearch();
  const archive = useUpdateSearch();
  const [name, setName] = useState('');
  const [copyProfile, setCopyProfile] = useState(true);
  const [archivePrevious, setArchivePrevious] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await create.mutateAsync({ name: name.trim(), copyProfile });
      if (archivePrevious && active) await archive.mutateAsync({ id: active.id, patch: { archived: true } });
      toast.success(t('Recherche « {0} » ouverte', name.trim()), {
        description: active ? t('Retrouvez « {0} » à tout moment depuis le menu des recherches.', searchLabel(active)) : undefined,
      });
      onDone();
    } catch {
      // le message d'erreur est déjà affiché pour toute mutation (voir main.tsx)
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={t('Nom')} htmlFor="search-name" hint={t('Par exemple « Stage M2 2026 » ou « CDI 2027 ».')}>
        <Input id="search-name" value={name} maxLength={80} required autoFocus onChange={(e) => setName(e.target.value)} />
      </Field>
      <Switch
        checked={copyProfile}
        onChange={setCopyProfile}
        label={t('Reprendre le profil de recherche actuel')}
        description={t('Métiers, lieux, critères : à ajuster ensuite. Sinon, le profil part de zéro.')}
      />
      {active && (
        <Switch
          checked={archivePrevious}
          onChange={setArchivePrevious}
          label={t('Archiver « {0} »', searchLabel(active))}
          description={t('Une recherche archivée garde toutes ses candidatures et reste consultable.')}
        />
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>{t('Annuler')}</Button>
        <Button type="submit" variant="primary" disabled={name.trim() === '' || create.isPending}>{t('Créer et ouvrir')}</Button>
      </div>
    </form>
  );
}

export function NewSearchDialog() {
  const isOpen = useNewSearchOpen();
  return (
    <Modal
      open={isOpen}
      onOpenChange={(o) => { if (!o) closeNewSearch(); }}
      title={t('Nouvelle recherche')}
      description={t('Une recherche regroupe ses propres candidatures, statistiques et profil. Les autres restent intactes.')}
    >
      {isOpen && <NewSearchForm onDone={closeNewSearch} />}
    </Modal>
  );
}

/* ------------------------------ Menu des recherches ------------------------------ */

export function SearchSwitcher({ compact = false, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  const { active, searches } = useActiveSearch();
  const activate = useActivateSearch();
  const navigate = useNavigate();
  if (!active) return null;

  const current = searches.filter((s) => s.archivedAt === null);
  const archived = searches.filter((s) => s.archivedAt !== null);
  const choose = (search: SearchSummary) => {
    if (search.id === active.id) return;
    activate.mutate(search.id, {
      onSuccess: () => toast.success(t('Recherche « {0} » ouverte', searchLabel(search))),
    });
    onNavigate?.();
  };
  const item = (search: SearchSummary) => (
    <MenuItem key={search.id} onSelect={() => choose(search)} icon={search.id === active.id ? <Check /> : <span className="size-4" />}>
      <span className="min-w-0 flex-1 truncate">{searchLabel(search)}</span>
      <span className="text-xs text-muted tabular-nums">{search.applications}</span>
    </MenuItem>
  );

  return (
    <Menu
      align="start"
      trigger={
        <button
          type="button"
          aria-label={t('Recherche ouverte : {0}. Changer de recherche', searchLabel(active))}
          title={compact ? searchLabel(active) : undefined}
          className={cn(
            'flex h-8 w-full items-center gap-2 rounded-lg text-sm text-muted transition-colors hover:bg-subtle hover:text-fg',
            compact ? 'justify-center' : 'px-2',
          )}
        >
          {active.archivedAt !== null ? <Archive className="size-4 shrink-0" /> : <FolderOpen className="size-4 shrink-0" />}
          {!compact && (
            <>
              <span className="min-w-0 flex-1 truncate text-left font-medium text-fg">{searchLabel(active)}</span>
              <ChevronsUpDown className="size-3.5 shrink-0" />
            </>
          )}
        </button>
      }
    >
      <MenuLabel>{t('Recherches en cours')}</MenuLabel>
      {current.map(item)}
      {archived.length > 0 && (
        <>
          <MenuLabel>{t('Archivées')}</MenuLabel>
          {archived.map(item)}
        </>
      )}
      <MenuSeparator />
      <MenuItem icon={<Plus />} onSelect={() => { openNewSearch(); onNavigate?.(); }}>{t('Nouvelle recherche…')}</MenuItem>
      <MenuItem icon={<Settings2 />} onSelect={() => { void navigate('/parametres#recherches'); onNavigate?.(); }}>{t('Gérer les recherches')}</MenuItem>
    </Menu>
  );
}

/* ------------------------------ Recherche archivée ------------------------------ */

/** Rappelle qu'on consulte une recherche terminée, avec de quoi la rouvrir. */
export function ArchivedSearchBanner() {
  const { active } = useActiveSearch();
  const update = useUpdateSearch();
  if (!active || active.archivedAt === null) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-subtle px-4 py-2 text-sm text-muted sm:px-8">
      <Archive className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">{t('Vous consultez « {0} », une recherche archivée.', searchLabel(active))}</span>
      <Button
        size="sm"
        variant="ghost"
        disabled={update.isPending}
        onClick={() => update.mutate({ id: active.id, patch: { archived: false } })}
      >
        {t('Rouvrir')}
      </Button>
    </div>
  );
}
