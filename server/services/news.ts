import { z } from 'zod';
import { NEWS, type NewsId } from '../../shared/news';
import { CREATED_WITH_KEY } from '../db';
import type { SettingsRepo } from '../repos/settings-repo';
import { isNewer } from './updates';

const SEEN_KEY = 'newsSeen';
/** Jusqu'à la 3.0.0, une base ne disait pas quelle version l'avait créée. */
const BEFORE_NEWS = '0.0.0';

export function createNewsService(settings: SettingsRepo) {
  const seen = () => settings.local(SEEN_KEY, z.array(z.string()), []);
  const pending = (): NewsId[] => {
    const createdWith = settings.local(CREATED_WITH_KEY, z.string(), BEFORE_NEWS);
    const known = new Set(seen());
    return NEWS.filter(({ id, since }) => isNewer(since, createdWith) && !known.has(id)).map(({ id }) => id);
  };
  return {
    pending,
    markSeen(ids: readonly NewsId[]): NewsId[] {
      settings.setLocal(SEEN_KEY, [...new Set([...seen(), ...ids])]);
      return pending();
    },
  };
}
