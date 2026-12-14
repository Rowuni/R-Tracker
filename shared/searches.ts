import { z } from 'zod';
import { searchProfileSchema } from './profile';

export const DEFAULT_SEARCH_ID = 'default';
export const DEFAULT_SEARCH_NAME = 'Ma recherche';
export const MAX_SEARCHES = 50;

export interface Search {
  id: string;
  name: string;
  createdAt: string;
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
  copyProfile: z.boolean().default(true),
});
export type SearchCreate = z.infer<typeof searchCreateSchema>;

export const searchPatchSchema = z
  .object({ name: searchName, archived: z.boolean() })
  .partial()
  .refine((patch) => patch.name !== undefined || patch.archived !== undefined, 'Rien à modifier');
export type SearchPatch = z.infer<typeof searchPatchSchema>;

export const searchDeleteSchema = z.object({ confirm: z.literal('SUPPRIMER') });

export const storedSearchSchema = z.object({
  id: z.string().min(1).max(100),
  name: searchName,
  createdAt: z.string().min(1),
  archivedAt: z.string().min(1).nullable(),
  profile: searchProfileSchema.optional(),
});
export type StoredSearch = z.infer<typeof storedSearchSchema>;
