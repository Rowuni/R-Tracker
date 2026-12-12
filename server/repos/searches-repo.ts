import { DEFAULT_PROFILE, searchProfileSchema, type SearchProfile } from '../../shared/profile';
import { DEFAULT_SEARCH_ID, type Search, type SearchSummary, type StoredSearch } from '../../shared/searches';
import { z } from 'zod';
import type { Db } from '../db';
import type { SettingsRepo } from './settings-repo';

interface SearchRow {
  id: string;
  name: string;
  profile: string | null;
  created_at: string;
  archived_at: string | null;
  applications?: number;
}

function fromRow(row: SearchRow): Search {
  return { id: row.id, name: row.name, createdAt: row.created_at, archivedAt: row.archived_at };
}

/** Complète un profil enregistré par une version antérieure avec les champs apparus depuis. */
function parseProfile(raw: string | null): SearchProfile {
  if (raw === null) return DEFAULT_PROFILE;
  try {
    const stored = JSON.parse(raw) as Partial<SearchProfile>;
    const parsed = searchProfileSchema.safeParse({
      ...DEFAULT_PROFILE,
      ...stored,
      weights: { ...DEFAULT_PROFILE.weights, ...stored.weights },
    });
    if (parsed.success) return parsed.data;
    console.error('[profil] Profil enregistré invalide, valeurs par défaut utilisées :', parsed.error.message);
  } catch (error) {
    console.error('[profil] Profil enregistré illisible, valeurs par défaut utilisées :', error);
  }
  return DEFAULT_PROFILE;
}

export interface SearchesRepo {
  /** Les recherches, avec leur nombre de candidatures. */
  list(): SearchSummary[];
  findById(id: string): Search | null;
  /** La recherche ouverte ; à défaut (aucune choisie, ou supprimée), la plus récente en cours. */
  activeId(): string;
  setActive(id: string): void;
  insert(search: Search, profile: SearchProfile | null): void;
  update(search: Search): void;
  /** Supprime la recherche et ses candidatures (l'historique suit, par cascade). */
  delete(id: string): void;
  profile(id: string): SearchProfile;
  setProfile(id: string, profile: SearchProfile): void;
  exportAll(): StoredSearch[];
  /** Remplace toutes les recherches (restauration) ; les candidatures doivent avoir été effacées. */
  replaceAll(searches: readonly StoredSearch[]): void;
}

const ACTIVE_KEY = 'activeSearch';

/** La recherche ouverte est un réglage de cet ordinateur (comme le reste de l'état local) : rangée avec les réglages. */
export function createSearchesRepo(db: Db, settings: SettingsRepo): SearchesRepo {
  const listStmt = db.prepare(`SELECT s.*, (SELECT count(*) FROM applications a WHERE a.search_id = s.id) AS applications
    FROM searches s ORDER BY s.archived_at IS NOT NULL, s.created_at DESC`);
  const allStmt = db.prepare('SELECT * FROM searches ORDER BY created_at');
  const findStmt = db.prepare('SELECT * FROM searches WHERE id = ?');
  const fallbackStmt = db.prepare('SELECT id FROM searches ORDER BY archived_at IS NOT NULL, created_at DESC LIMIT 1');
  const insertStmt = db.prepare('INSERT INTO searches (id, name, profile, created_at, archived_at) VALUES (?, ?, ?, ?, ?)');
  const updateStmt = db.prepare('UPDATE searches SET name = ?, archived_at = ? WHERE id = ?');
  const deleteAppsStmt = db.prepare('DELETE FROM applications WHERE search_id = ?');
  const deleteStmt = db.prepare('DELETE FROM searches WHERE id = ?');
  const profileStmt = db.prepare('SELECT profile FROM searches WHERE id = ?');
  const setProfileStmt = db.prepare('UPDATE searches SET profile = ? WHERE id = ?');

  return {
    list: () =>
      (listStmt.all() as unknown as SearchRow[]).map((row) => ({ ...fromRow(row), applications: Number(row.applications ?? 0) })),
    findById(id) {
      const row = findStmt.get(id) as unknown as SearchRow | undefined;
      return row ? fromRow(row) : null;
    },
    activeId() {
      const stored = settings.local(ACTIVE_KEY, z.string(), null as string | null);
      if (stored !== null && findStmt.get(stored)) return stored;
      const fallback = fallbackStmt.get() as { id: string } | undefined;
      return fallback?.id ?? DEFAULT_SEARCH_ID;
    },
    setActive(id) {
      settings.setLocal(ACTIVE_KEY, id);
    },
    insert(search, profile) {
      insertStmt.run(search.id, search.name, profile ? JSON.stringify(profile) : null, search.createdAt, search.archivedAt);
    },
    update(search) {
      updateStmt.run(search.name, search.archivedAt, search.id);
    },
    delete(id) {
      deleteAppsStmt.run(id);
      deleteStmt.run(id);
    },
    profile(id) {
      const row = profileStmt.get(id) as { profile: string | null } | undefined;
      return parseProfile(row?.profile ?? null);
    },
    setProfile(id, profile) {
      setProfileStmt.run(JSON.stringify(profile), id);
    },
    exportAll: () =>
      (allStmt.all() as unknown as SearchRow[]).map((row) => ({ ...fromRow(row), profile: parseProfile(row.profile) })),
    replaceAll(searches) {
      db.exec('DELETE FROM searches');
      for (const s of searches) insertStmt.run(s.id, s.name, s.profile ? JSON.stringify(s.profile) : null, s.createdAt, s.archivedAt);
    },
  };
}
