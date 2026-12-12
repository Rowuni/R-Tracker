import { randomUUID } from 'node:crypto';
import { MAX_SEARCHES, type Search, type SearchCreate, type SearchPatch, type SearchesState } from '../../shared/searches';
import { normalizeText } from '../../shared/text';
import { transaction, type Db } from '../db';
import { NotFoundError, RuleError } from '../errors';
import type { SearchesRepo } from '../repos/searches-repo';

export interface SearchesDeps {
  db: Db;
  searches: SearchesRepo;
  /** Vrai tant que les données d'exemple sont chargées : elles seront effacées d'un bloc. */
  sampleData: () => boolean;
  now?: () => Date;
}

export function createSearchesService({ db, searches, sampleData, now = () => new Date() }: SearchesDeps) {
  function state(): SearchesState {
    return { active: searches.activeId(), searches: searches.list() };
  }

  function find(id: string): Search {
    const search = searches.findById(id);
    if (!search) throw new NotFoundError('Recherche introuvable');
    return search;
  }

  function assertFreeName(name: string, exceptId?: string): void {
    const key = normalizeText(name);
    if (searches.list().some((s) => s.id !== exceptId && normalizeText(s.name) === key)) {
      throw new RuleError('Une recherche s’appelle déjà « {0} »', name);
    }
  }

  /** Une autre recherche à ouvrir : en cours de préférence. */
  function otherThan(id: string): string | null {
    const others = searches.list().filter((s) => s.id !== id);
    return (others.find((s) => s.archivedAt === null) ?? others[0])?.id ?? null;
  }

  return {
    state,

    /** Crée une recherche et l'ouvre. */
    create({ name, copyProfile }: SearchCreate): SearchesState {
      if (sampleData()) throw new RuleError('Effacez d’abord les données d’exemple.');
      if (searches.list().length >= MAX_SEARCHES) throw new RuleError('{0} recherches au plus', MAX_SEARCHES);
      assertFreeName(name);
      return transaction(db, () => {
        const profile = copyProfile ? searches.profile(searches.activeId()) : null;
        const search: Search = { id: randomUUID(), name, createdAt: now().toISOString(), archivedAt: null };
        searches.insert(search, profile);
        searches.setActive(search.id);
        return state();
      });
    },

    update(id: string, patch: SearchPatch): SearchesState {
      const search = find(id);
      if (patch.name !== undefined) assertFreeName(patch.name, id);
      return transaction(db, () => {
        const archivedAt = patch.archived === undefined ? search.archivedAt : patch.archived ? (search.archivedAt ?? now().toISOString()) : null;
        if (archivedAt !== null && search.archivedAt === null) {
          const open = searches.list().filter((s) => s.archivedAt === null && s.id !== id);
          if (open.length === 0) throw new RuleError('Créez d’abord la recherche suivante : il faut au moins une recherche en cours.');
          if (searches.activeId() === id) searches.setActive(open[0].id);
        }
        searches.update({ ...search, name: patch.name ?? search.name, archivedAt });
        return state();
      });
    },

    activate(id: string): SearchesState {
      find(id);
      searches.setActive(id);
      return state();
    },

    /** Supprime la recherche et toutes ses candidatures. */
    remove(id: string): SearchesState {
      find(id);
      const next = otherThan(id);
      if (next === null) throw new RuleError('Impossible de supprimer la seule recherche.');
      return transaction(db, () => {
        if (searches.activeId() === id) searches.setActive(next);
        searches.delete(id);
        return state();
      });
    },
  };
}

export type SearchesService = ReturnType<typeof createSearchesService>;
