import type { SearchProfile } from '../../shared/profile';
import type { SearchesRepo } from './searches-repo';

/** Le profil de la recherche ouverte. */
export interface ProfileRepo {
  get(): SearchProfile;
  set(profile: SearchProfile): SearchProfile;
}

export function createProfileRepo(searches: SearchesRepo, activeSearch: () => string): ProfileRepo {
  return {
    get: () => searches.profile(activeSearch()),
    set(profile) {
      searches.setProfile(activeSearch(), profile);
      return profile;
    },
  };
}
