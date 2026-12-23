/** Nouveautés signalées après une mise à jour. Pour une prochaine version : ajouter une ligne ici. */
export const NEWS = [
  { id: 'assistant', since: '3.1.0' },
  { id: 'assistant:profil', since: '3.1.0' },
  { id: 'assistant:recherche', since: '3.1.0' },
  { id: 'assistant:prompts', since: '3.1.0' },
] as const;

export type NewsId = (typeof NEWS)[number]['id'];
export const isNewsId = (value: unknown): value is NewsId => NEWS.some((item) => item.id === value);
