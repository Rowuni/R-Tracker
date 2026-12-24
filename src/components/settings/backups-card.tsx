import { Cloud, FolderOpen, Pencil, RotateCcw, Save, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { timestampToLocalDate, todayISO } from '@shared/dates';
import type { AutoBackupStatus, BackupFile } from '@shared/system';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Field, Input } from '@/components/ui/field';
import { Spinner, Switch } from '@/components/ui/misc';
import { ApiError, api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDateTime, formatSize, pluralize } from '@/lib/format';
import { LOCALE, t } from '@/lib/i18n';
import { useApplications, useAutoBackup, useRestoreAutoBackup, useRunAutoBackup, useUpdateAutoBackup } from '@/lib/queries';
import { ExportRows } from './export-rows';
import { DialogButton, InlineSelect, Panel } from './panel';
import { SettingRow } from './setting-row';

const KEEP_CHOICES = [3, 7, 14, 30, 60];
const LISTED = 3;

/** Enregistre le dossier ; un dossier réseau n'est accepté qu'après confirmation. */
function useChooseFolder() {
  const update = useUpdateAutoBackup();
  const confirm = useConfirm();
  const choose = (dir: string | null, onDone?: () => void, allowNetwork?: boolean) =>
    update.mutate({ dir, allowNetwork }, {
      onSuccess: () => {
        toast.success(t('Dossier de sauvegarde enregistré'));
        onDone?.();
      },
      onError: (error) => {
        if (!(error instanceof ApiError && error.status === 428)) return;
        void confirm({
          title: t('Sauvegarder sur un dossier réseau ?'),
          description: errorMessage(error),
          confirmLabel: t('Utiliser ce dossier'),
        }).then((ok) => ok && choose(dir, onDone, true));
      },
    });
  return { choose, isPending: update.isPending };
}

function FolderEditor({ status, onDone }: { status: AutoBackupStatus; onDone: () => void }) {
  const update = useChooseFolder();
  const [path, setPath] = useState(status.folder ?? '');
  const choose = (dir: string | null) => update.choose(dir, onDone);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (path.trim()) choose(path.trim());
  };
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl bg-subtle/60 p-3">
      <Field label={t('Chemin du dossier')} htmlFor="backup-dir">
        <Input id="backup-dir" value={path} onChange={(e) => setPath(e.target.value)} autoFocus spellCheck={false} className="font-mono text-xs" />
      </Field>
      {status.suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">{t('Dossiers synchronisés :')}</span>
          {status.suggestions.map((s) => (
            <Button key={s.path} size="sm" variant="outline" onClick={() => setPath(s.path)} title={s.path}>
              <Cloud /> {s.label}
            </Button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {status.dir !== null && status.defaultFolder !== null && (
          <Button size="sm" variant="ghost" className="mr-auto" onClick={() => choose(null)} disabled={update.isPending}>
            {t('Revenir au dossier par défaut')}
          </Button>
        )}
        <Button size="sm" onClick={onDone}>{t('Annuler')}</Button>
        <Button size="sm" type="submit" variant="primary" disabled={!path.trim() || update.isPending}>{t('Enregistrer')}</Button>
      </div>
    </form>
  );
}

function BackupList({ files }: { files: BackupFile[] }) {
  const { data: apps = [] } = useApplications();
  const restore = useRestoreAutoBackup();
  const confirm = useConfirm();
  const [all, setAll] = useState(false);
  const shown = all ? files : files.slice(0, LISTED);

  const restoreFile = async (file: BackupFile) => {
    const ok = await confirm({
      title: t('Restaurer la sauvegarde du {0} ?', formatDateTime(file.savedAt)),
      description: t(
        'Vos données actuelles ({0}) seront remplacées par celles de cette sauvegarde ({1}). Une copie de l’état actuel est faite juste avant, pour pouvoir revenir en arrière.',
        pluralize(apps.length, 'candidature'),
        pluralize(file.applications ?? 0, 'candidature'),
      ),
      confirmLabel: t('Restaurer'),
      danger: true,
    });
    if (!ok) return;
    restore.mutate(file.name, {
      onSuccess: (res) => toast.success(t('Restauration terminée : {0}, {1}', pluralize(res.applications, 'candidature'), pluralize(res.events, 'événement'))),
    });
  };

  return (
    <div>
      <ul className="divide-y divide-line rounded-xl ring-1 ring-line" aria-label={t('Sauvegardes disponibles')}>
        {shown.map((file) => (
          <li key={file.name} className="flex items-center gap-3 px-3 py-1.5 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-fg">{formatDateTime(file.savedAt)}</span>
              <span className="block text-xs text-muted">
                {file.applications === null ? t('Fichier illisible') : pluralize(file.applications, 'candidature')} · {formatSize(file.size)}
                {file.device && <> · {t('copie de {0}', file.device)}</>}
              </span>
            </span>
            <Button size="sm" variant="ghost" onClick={() => void restoreFile(file)} disabled={file.applications === null || restore.isPending}>
              <RotateCcw /> {t('Restaurer')}
            </Button>
          </li>
        ))}
      </ul>
      {files.length > LISTED && (
        <Button size="sm" variant="ghost" className="mt-1" onClick={() => setAll(!all)}>
          {all ? t('Voir moins') : t('Voir les {0} sauvegardes', files.length)}
        </Button>
      )}
    </div>
  );
}

/** Les 28 derniers jours, du plus ancien à aujourd'hui. */
function lastDays(today: string): string[] {
  const [y = 0, m = 1, d = 1] = today.split('-').map(Number);
  return Array.from({ length: 28 }, (_, i) => new Date(Date.UTC(y, m - 1, d - 27 + i)).toISOString().slice(0, 10));
}

function BackupCalendar({ files }: { files: readonly BackupFile[] }) {
  const today = todayISO();
  const saved = new Set(files.map((f) => timestampToLocalDate(f.savedAt)));
  return (
    <div className="grid w-fit grid-cols-7 gap-1.5" role="img" aria-label={t('Jours sauvegardés sur les quatre dernières semaines')}>
      {lastDays(today).map((day) => (
        <span
          key={day} title={new Date(`${day}T12:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' })}
          className={cn(
            'flex h-8 w-10 items-center justify-center rounded-xl text-sm tabular-nums',
            saved.has(day) ? 'bg-accent font-semibold text-accent-fg' : 'bg-subtle text-muted',
            day === today && 'ring-2 ring-accent ring-offset-2 ring-offset-surface',
          )}
        >
          {Number(day.slice(8))}
        </span>
      ))}
    </div>
  );
}

function FolderRow({ status }: { status: AutoBackupStatus }) {
  const folder = useChooseFolder();
  const [editing, setEditing] = useState(false);
  const openFolder = () => api.openBackupFolder().catch((error) => toast.error(errorMessage(error)));
  const cloud = status.dir === null ? status.suggestions[0] : undefined;
  if (editing) return <FolderEditor status={status} onDone={() => setEditing(false)} />;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-fg">{t('Dossier')}</span>
        <code className="min-w-0 flex-1 truncate rounded-md bg-subtle px-2 py-1 font-mono text-xs text-fg" title={status.folder ?? undefined}>
          {status.folder ?? t('Aucun dossier choisi')}
        </code>
        {status.folder && <Button size="sm" variant="ghost" onClick={() => void openFolder()}><FolderOpen /> {t('Ouvrir')}</Button>}
        <Button size="sm" variant="ghost" onClick={() => setEditing(true)}><Pencil /> {t('Changer')}</Button>
      </div>
      {cloud && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-accent/8 px-3 py-2 text-xs text-fg ring-1 ring-accent/20">
          <Cloud className="size-4 text-accent" />
          <span className="min-w-0 flex-1">{t('Dans {0}, vos sauvegardes survivraient à une panne de cet ordinateur.', cloud.label)}</span>
          <Button size="sm" variant="outline" onClick={() => folder.choose(cloud.path)}>{t('Utiliser {0}', cloud.label)}</Button>
        </div>
      )}
    </div>
  );
}

/** Ce qu'on change rarement : dans une fenêtre, pour alléger la page. */
function FolderAndExport({ status }: { status: AutoBackupStatus }) {
  const update = useUpdateAutoBackup();
  return (
    <div className="space-y-5">
      <FolderRow status={status} />
      <SettingRow label={t('Copies conservées')} htmlFor="backup-keep">
        <InlineSelect id="backup-keep" value={status.keep} onChange={(e) => update.mutate({ keep: Number(e.target.value) })}>
          {[...new Set([...KEEP_CHOICES, status.keep])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}</option>)}
        </InlineSelect>
      </SettingRow>
      <ExportRows />
    </div>
  );
}

function Backups({ status }: { status: AutoBackupStatus }) {
  const update = useUpdateAutoBackup();
  const run = useRunAutoBackup();
  const last = status.files[0];
  const saveNow = () =>
    run.mutate(undefined, {
      onSuccess: ({ unchanged }) =>
        unchanged ? toast.info(t('Rien n’a changé depuis la dernière sauvegarde.')) : toast.success(t('Sauvegarde enregistrée')),
    });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-6 gap-y-4">
        <BackupCalendar files={status.files} />
        <div className="min-w-44 flex-1 space-y-3">
          <p className="text-sm text-muted">{t('Dernière copie')}<span className="block font-semibold text-fg">{last ? formatDateTime(last.savedAt) : t('Aucune copie')}</span></p>
          <Switch
            checked={status.enabled} onChange={(enabled) => update.mutate({ enabled })} disabled={update.isPending}
            label={t('Sauvegarder automatiquement')}
          />
        </div>
      </div>
      {status.folder === null && <p className="text-sm text-muted">{t('Choisissez un dossier pour activer les sauvegardes automatiques.')}</p>}
      {status.lastError && (
        <p role="alert" className="flex items-start gap-2 text-xs text-rose-600 dark:text-rose-400">
          <TriangleAlert className="mt-px size-3.5 shrink-0" />
          {t('La dernière sauvegarde a échoué. Vérifiez que le dossier est toujours accessible (clé USB, disque réseau…).')}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" onClick={saveNow} disabled={run.isPending || status.folder === null}><Save /> {t('Sauvegarder maintenant')}</Button>
        {status.files.length > 0 && <DialogButton label={t('Restaurer…')} title={t('Sauvegardes disponibles')}><BackupList files={status.files} /></DialogButton>}
        <DialogButton label={t('Dossier et export…')} title={t('Dossier et export')}><FolderAndExport status={status} /></DialogButton>
      </div>
    </div>
  );
}

export function BackupsCard() {
  const { data: status } = useAutoBackup();
  return <Panel id="sauvegardes" title={t('Sauvegardes')}>{status ? <Backups status={status} /> : <Spinner />}</Panel>;
}
