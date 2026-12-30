// Copies de plusieurs ordinateurs dans un même dossier : à qui est chacune, et laquelle proposer.
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { CopyOrigin } from '../../shared/system';
import type { SettingsRepo } from '../repos/settings-repo';
import { deviceOf, isSnapshot, type BackupFiles, type FileInfo } from './backup-files';

const SYNC_KEY = 'sync';

const syncStateSchema = z.object({
  device: z.string().regex(/^[0-9a-f]{6}$/),
  base: z.string().nullable(),
  /** Une date par ordinateur : une horloge déréglée ailleurs ne cache rien. */
  seen: z.preprocess((value) => (typeof value === 'object' && value !== null ? value : {}), z.record(z.string(), z.string())),
});
type SyncState = z.infer<typeof syncStateSchema>;

interface CopyElsewhere {
  name: string;
  info: FileInfo & { origin: CopyOrigin; exportedAt: string };
}

export function createBackupSync(settings: SettingsRepo, files: BackupFiles) {
  function state(): SyncState {
    const stored = settings.local<SyncState | null>(SYNC_KEY, syncStateSchema, null);
    if (stored) return stored;
    const created = { device: randomBytes(3).toString('hex'), base: null, seen: {} };
    settings.setLocal(SYNC_KEY, created);
    return created;
  }

  const update = (patch: Partial<SyncState>) => settings.setLocal(SYNC_KEY, { ...state(), ...patch });

  /** Copie de cet ordinateur, ou d'une version qui ne le notait pas. */
  const isOwn = (name: string, device = state().device) => [null, device].includes(deviceOf(name));

  return {
    state,
    isOwn,

    /** Contenu commun aux deux ordinateurs, après la reprise d'une copie. */
    setBase: (base: string) => update({ base }),

    markSeen(origin: CopyOrigin, exportedAt: string): void {
      const { seen } = state();
      const previous = seen[origin.id];
      if (previous === undefined || exportedAt > previous) update({ seen: { ...seen, [origin.id]: exportedAt } });
    },

    /** Ignore les copies de sécurité (état dépassé) et les reprises sans changement. */
    latestElsewhere(dir: string): CopyElsewhere | null {
      const { device, base, seen } = state();
      let latest: CopyElsewhere | null = null;
      for (const file of files.list(dir)) {
        if (isSnapshot(file.name) || isOwn(file.name, device)) continue;
        const info = files.inspect(dir, file);
        const { origin, exportedAt, fingerprint: content } = info;
        if (origin === null || origin.id === device || exportedAt === null || content === null) continue;
        if (content === origin.basedOn || content === base) continue;
        const previous = seen[origin.id];
        if (previous !== undefined && exportedAt <= previous) continue;
        if (!latest || exportedAt > latest.info.exportedAt) latest = { name: file.name, info: { ...info, origin, exportedAt } };
      }
      return latest;
    },
  };
}
