import { storedCvSchema, type StoredCv } from '../../shared/cv/model';
import type { SettingsRepo } from './settings-repo';

export interface CvRepo {
  get(): StoredCv | null;
  set(cv: StoredCv | null): StoredCv | null;
}

const KEY = 'cv';

/** Un seul CV, commun à toutes les recherches. */
export function createCvRepo(settings: SettingsRepo): CvRepo {
  return {
    get: () => settings.local(KEY, storedCvSchema.nullable(), null),
    set(cv) {
      settings.setLocal(KEY, cv);
      return cv;
    },
  };
}
