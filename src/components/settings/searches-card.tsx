import { Archive, ArchiveRestore, FolderOpen, FolderSearch, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { timestampToLocalDate } from '@shared/dates';
import type { SearchSummary } from '@shared/searches';
import { searchLabel, useActiveSearch } from '@/components/searches';
import { openNewSearch, useTutorialOpen } from '@/lib/dialogs';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Modal } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/menu';
import { formatDate, pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useActivateSearch, useDeleteSearch, useUpdateSearch } from '@/lib/queries';

const dayOf = (timestamp: string | null): string | null => (timestamp ? timestampToLocalDate(timestamp) : null);

function RenameForm({ search, onClose }: { search: SearchSummary; onClose: () => void }) {
  const update = useUpdateSearch();
  const [name, setName] = useState(searchLabel(search));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    update.mutate({ id: search.id, patch: { name: name.trim() } }, { onSuccess: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={t('Nom')} htmlFor="rename-search">
        <Input id="rename-search" value={name} maxLength={80} required autoFocus onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>{t('Annuler')}</Button>
        <Button type="submit" variant="primary" disabled={name.trim() === '' || update.isPending}>{t('Renommer')}</Button>
      </div>
    </form>
  );
}

function RenameDialog({ search, onClose }: { search: SearchSummary | null; onClose: () => void }) {
  return (
    <Modal open={search !== null} onOpenChange={(o) => { if (!o) onClose(); }} title={t('Renommer la recherche')}>
      {search && <RenameForm key={search.id} search={search} onClose={onClose} />}
    </Modal>
  );
}

interface SearchRowProps {
  search: SearchSummary;
  active: boolean;
  onRename: (search: SearchSummary) => void;
}

function SearchRow({ search, active, onRename }: SearchRowProps) {
  const activate = useActivateSearch();
  const update = useUpdateSearch();
  const remove = useDeleteSearch();
  const confirm = useConfirm();
  const archived = search.archivedAt !== null;
  const touring = useTutorialOpen();
  // Archiver ou supprimer la recherche ouverte en ouvrirait une autre pendant la visite.
  const locked = touring && active;

  const askDelete = async () => {
    const ok = await confirm({
      title: t('Supprimer « {0} » ?', searchLabel(search)),
      description: search.applications > 0
        ? t('{0} et leur historique seront supprimés. Pour les garder, archivez plutôt la recherche.', pluralize(search.applications, 'candidature'))
        : t('La recherche est vide.'),
      confirmLabel: t('Supprimer'),
      danger: true,
    });
    if (ok) remove.mutate(search.id, { onSuccess: () => toast.success(t('Recherche supprimée')) });
  };

  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="text-muted [&_svg]:size-4">{archived ? <Archive /> : <FolderOpen />}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-fg">
          {searchLabel(search)}
          {active && <span className="ml-2 rounded-full bg-accent/12 px-2 py-0.5 text-xs font-medium text-accent">{t('Ouverte')}</span>}
        </p>
        <p className="text-xs text-muted">
          {[
            pluralize(search.applications, 'candidature'),
            t('créée le {0}', formatDate(dayOf(search.createdAt))),
            archived ? t('archivée le {0}', formatDate(dayOf(search.archivedAt))) : null,
          ].filter(Boolean).join(' · ')}
        </p>
      </div>
      {!active && (
        <Button size="sm" onClick={() => activate.mutate(search.id)} disabled={touring || activate.isPending}>{t('Ouvrir')}</Button>
      )}
      <Menu trigger={<Button variant="ghost" size="icon-sm" aria-label={t('Actions pour « {0} »', searchLabel(search))}><MoreHorizontal /></Button>}>
        <MenuItem icon={<Pencil />} onSelect={() => onRename(search)}>{t('Renommer')}</MenuItem>
        <MenuItem disabled={locked} icon={archived ? <ArchiveRestore /> : <Archive />} onSelect={() => update.mutate({ id: search.id, patch: { archived: !archived } })}>
          {archived ? t('Rouvrir') : t('Archiver')}
        </MenuItem>
        <MenuSeparator />
        <MenuItem disabled={locked} icon={<Trash2 />} danger onSelect={() => void askDelete()}>{t('Supprimer…')}</MenuItem>
      </Menu>
    </li>
  );
}

export function SearchesCard() {
  const { active, searches } = useActiveSearch();
  const [renaming, setRenaming] = useState<SearchSummary | null>(null);
  const touring = useTutorialOpen();
  return (
    <Card>
      <CardHeader
        icon={<FolderSearch />}
        title={t('Recherches')}
        description={t('Une recherche par projet : « Stage M2 2026 », puis « CDI 2027 ». Archivez celle qui est terminée : rien n’est perdu.')}
        action={<Button size="sm" onClick={openNewSearch} disabled={touring}><Plus /> {t('Nouvelle recherche')}</Button>}
      />
      <CardBody>
        <ul className="divide-y divide-line">
          {searches.map((search) => (
            <SearchRow key={search.id} search={search} active={search.id === active?.id} onRename={setRenaming} />
          ))}
        </ul>
      </CardBody>
      <RenameDialog search={renaming} onClose={() => setRenaming(null)} />
    </Card>
  );
}
