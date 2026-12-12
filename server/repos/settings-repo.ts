import type { ZodType } from 'zod';
import { DEFAULT_SETTINGS, settingsSchema, type Settings } from '../../shared/schema';
import { transaction, type Db } from '../db';

export interface SettingsRepo {
  get(): Settings;
  /** Ne modifie que les réglages fournis. */
  set(settings: Partial<Settings>): Settings;
  /** Vrai tant que la base contient les données d'exemple (hors réglages exportés). */
  sampleData(): boolean;
  setSampleData(active: boolean): void;
  /** Réglage propre à cet ordinateur, hors sauvegarde ; la valeur par défaut si absent ou invalide. */
  local<T>(key: string, schema: ZodType<T>, fallback: T): T;
  setLocal(key: string, value: unknown): void;
}

const SAMPLE_KEY = 'sampleData';

export function createSettingsRepo(db: Db): SettingsRepo {
  const allStmt = db.prepare('SELECT key, value FROM settings');
  const oneStmt = db.prepare('SELECT value FROM settings WHERE key = ?');
  const upsertStmt = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  );

  return {
    get() {
      // Réglage par réglage : une valeur invalide (édition manuelle, ancien format) ne remet qu'elle-même à zéro.
      const stored: Partial<Record<keyof Settings, unknown>> = {};
      for (const { key, value } of allStmt.all() as unknown as { key: string; value: string }[]) {
        if (!Object.hasOwn(settingsSchema.shape, key)) continue;
        const field = key as keyof Settings;
        try {
          const parsed = settingsSchema.shape[field].safeParse(JSON.parse(value));
          if (parsed.success) stored[field] = parsed.data;
        } catch {
          // valeur corrompue : on retombe sur la valeur par défaut
        }
      }
      return { ...DEFAULT_SETTINGS, ...stored } as Settings;
    },
    set(settings) {
      transaction(db, () => {
        for (const [key, value] of Object.entries(settings)) upsertStmt.run(key, JSON.stringify(value));
      });
      return this.get();
    },
    sampleData() {
      const row = oneStmt.get(SAMPLE_KEY) as { value: string } | undefined;
      return row?.value === 'true';
    },
    setSampleData(active) {
      upsertStmt.run(SAMPLE_KEY, JSON.stringify(active));
    },
    local(key, schema, fallback) {
      const row = oneStmt.get(key) as { value: string } | undefined;
      if (!row) return fallback;
      try {
        const parsed = schema.safeParse(JSON.parse(row.value));
        return parsed.success ? parsed.data : fallback;
      } catch {
        return fallback;
      }
    },
    setLocal(key, value) {
      upsertStmt.run(key, JSON.stringify(value));
    },
  };
}
