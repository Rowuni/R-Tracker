import type { ZodType } from 'zod';
import { DEFAULT_SETTINGS, settingsSchema, type Settings } from '../../shared/schema';
import { transaction, type Db } from '../db';

export interface SettingsRepo {
  get(): Settings;
  set(settings: Partial<Settings>): Settings;
  sampleData(): boolean;
  setSampleData(active: boolean): void;
  /** Exemples chargés le temps de la visite guidée : retirés sans toucher au reste. */
  tourSample(): boolean;
  setTourSample(): void;
  local<T>(key: string, schema: ZodType<T>, fallback: T): T;
  setLocal(key: string, value: unknown): void;
}

const SAMPLE_KEY = 'sampleData';
const TOUR_SAMPLE = JSON.stringify('tour');

export function createSettingsRepo(db: Db): SettingsRepo {
  const allStmt = db.prepare('SELECT key, value FROM settings');
  const oneStmt = db.prepare('SELECT value FROM settings WHERE key = ?');
  const upsertStmt = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  );

  return {
    get() {
      // Une valeur invalide ne réinitialise qu'elle-même.
      const stored: Partial<Record<keyof Settings, unknown>> = {};
      for (const { key, value } of allStmt.all() as unknown as { key: string; value: string }[]) {
        if (!Object.hasOwn(settingsSchema.shape, key)) continue;
        const field = key as keyof Settings;
        try {
          const parsed = settingsSchema.shape[field].safeParse(JSON.parse(value));
          if (parsed.success) stored[field] = parsed.data;
        } catch {
          // valeur corrompue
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
      return row?.value === 'true' || row?.value === TOUR_SAMPLE;
    },
    setSampleData(active) {
      upsertStmt.run(SAMPLE_KEY, JSON.stringify(active));
    },
    tourSample() {
      const row = oneStmt.get(SAMPLE_KEY) as { value: string } | undefined;
      return row?.value === TOUR_SAMPLE;
    },
    setTourSample() {
      upsertStmt.run(SAMPLE_KEY, TOUR_SAMPLE);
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
