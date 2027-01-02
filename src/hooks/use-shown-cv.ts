import { useCvs } from '@/lib/queries';
import { useStoredState } from './use-stored-state';

const isString = (value: unknown): value is string => typeof value === 'string';

/** Le CV choisi en dernier, commun à la page Mon CV et au profil. À défaut, le plus récent. */
export function useShownCv() {
  const { data, error } = useCvs();
  const [shown, setShown] = useStoredState('cv-shown', '', isString);
  const cvs = data ?? [];
  return { cvs, isLoading: data === undefined, error, cv: cvs.find(({ id }) => id === shown) ?? cvs.at(-1), setShown };
}
