import { z } from 'zod';
import { searchProfileSchema } from './profile';

/**
 * Une recherche regroupe des candidatures et son propre profil (« Stage M2 2026 », puis « CDI 2027 »).
 * Une seule est ouverte à la fois : listes, statistiques, rappels et assistant ne voient qu'elle.
 */
export const DEFAULT_SEARCH_ID = 'default';
export const DEFAULT_SEARCH_NAME = 'Ma recherche';
export const MAX_SEARCHES = 50;

export interface Search {
  id: string;
  name: string;
  createdAt: string;
  /** Recherche terminée : rangée à part, consultable, jamais effacée. */
  archivedAt: string | null;
}

export interface SearchSummary extends Search {
  applications: number;
}

export interface SearchesState {
  active: string;
  searches: SearchSummary[];
}

const searchName = z.string().trim().min(1, 'Donnez un nom à la recherche').max(80);

export const searchCreateSchema = z.object({
  name: searchName,
  /** Reprend le profil de la recherche ouverte (métiers, lieux…), sinon part d'un profil vide. */
  copyProfile: z.boolean().default(true),
});
export type SearchCreate = z.infer<typeof searchCreateSchema>;

export const searchPatchSchema = z
  .object({ name: searchName, archived: z.boolean() })
  .partial()
  .refine((patch) => patch.name !== undefined || patch.archived !== undefined, 'Rien à modifier');
export type SearchPatch = z.infer<typeof searchPatchSchema>;

export const searchDeleteSchema = z.object({ confirm: z.literal('SUPPRIMER') });

/** Forme d'une recherche dans une sauvegarde. */
export const storedSearchSchema = z.object({
  id: z.string().min(1).max(100),
  name: searchName,
  createdAt: z.string().min(1),
  archivedAt: z.string().min(1).nullable(),
  profile: searchProfileSchema.optional(),
});
export type StoredSearch = z.infer<typeof storedSearchSchema>;
