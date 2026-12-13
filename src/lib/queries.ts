import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { DEFAULT_COLUMNS, createPipeline, type Pipeline, type PipelineColumn } from '@shared/pipeline';
import type { SearchPatch, SearchesState } from '@shared/searches';
import type { Application, ApplicationCreateInput, ApplicationPatch, ColumnPatch, EventInput, Settings } from '@shared/schema';
import { DEFAULT_SETTINGS } from '@shared/schema';
import type { AssistantState } from '@shared/assistant';
import { api } from './api';
import { localColumn } from './labels';
import { LANG } from './i18n';

const queryKeys = {
  applications: ['applications'] as const,
  application: (id: string) => ['applications', id] as const,
  events: ['events'] as const,
  settings: ['settings'] as const,
  columns: ['columns'] as const,
  profile: ['profile'] as const,
  searches: ['searches'] as const,
  schedule: ['schedule'] as const,
  assistant: ['assistant'] as const,
  sample: ['sample'] as const,
  autoBackup: ['auto-backup'] as const,
  syncOffer: ['sync-offer'] as const,
  system: ['system'] as const,
  updates: ['updates'] as const,
  extension: ['extension'] as const,
};

const invalidate = (qc: QueryClient, keys: readonly (readonly string[])[]): Promise<void> =>
  Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey }))).then(() => undefined);

/** Après un changement de candidatures ou d'historique (le nombre de candidatures de chaque recherche aussi). */
const invalidateApps = (qc: QueryClient) => invalidate(qc, [queryKeys.applications, queryKeys.events, queryKeys.searches]);

/** Après un changement qui peut aussi toucher aux colonnes. */
const invalidateData = (qc: QueryClient) =>
  invalidate(qc, [queryKeys.applications, queryKeys.events, queryKeys.searches, queryKeys.columns]);

/* ------------------------------ Lectures ------------------------------ */

export function useApplications() {
  return useQuery({ queryKey: queryKeys.applications, queryFn: api.listApplications });
}

export function useApplication(id: string | null) {
  return useQuery({
    queryKey: queryKeys.application(id ?? ''),
    queryFn: () => api.getApplication(id as string),
    enabled: id !== null && id !== '',
  });
}

export function useEvents() {
  return useQuery({ queryKey: queryKeys.events, queryFn: api.listEvents });
}

/**
 * La langue se choisit dans ce navigateur (lue avant le premier affichage) ; le serveur en garde
 * une copie pour écrire les prompts de recherche dans la même langue.
 */
export function useLanguageSync(): void {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: queryKeys.settings, queryFn: api.getSettings });
  const stale = data !== undefined && data.language !== LANG;
  useEffect(() => {
    if (!stale) return;
    void api.updateSettings({ language: LANG }).then((settings) => qc.setQueryData(queryKeys.settings, settings), () => undefined);
  }, [stale, qc]);
}

export function useSettings(): Settings {
  const { data } = useQuery({ queryKey: queryKeys.settings, queryFn: api.getSettings });
  return data ?? DEFAULT_SETTINGS;
}

const FALLBACK_PIPELINE = createPipeline(DEFAULT_COLUMNS.map(localColumn));

/**
 * Les libellés par défaut des colonnes sont traduits ici, une fois : tout l'affichage en profite.
 * Un seul objet Pipeline par version des colonnes, partagé par tous les composants
 * (sans ce cache, chaque badge de statut recalculerait le sien).
 */
const pipelines = new WeakMap<readonly PipelineColumn[], Pipeline>();
function sharedPipeline(columns: readonly PipelineColumn[]): Pipeline {
  let pipeline = pipelines.get(columns);
  if (!pipeline) {
    pipeline = createPipeline(columns.map(localColumn));
    pipelines.set(columns, pipeline);
  }
  return pipeline;
}

export function useColumns() {
  return useQuery({ queryKey: queryKeys.columns, queryFn: api.listColumns, select: sharedPipeline });
}

/** Pipeline de l'utilisateur. La mise en page attend son chargement : le repli ne sert qu'à garantir une valeur. */
export function usePipeline(): Pipeline {
  return useColumns().data ?? FALLBACK_PIPELINE;
}

export function useProfile() {
  return useQuery({ queryKey: queryKeys.profile, queryFn: api.getProfile });
}

const RUN_POLL_MS = 1500;

/** État de l'assistant, suivi en continu tant qu'une recherche est en cours. */
export function useAssistant() {
  const qc = useQueryClient();
  return useQuery({
    queryKey: queryKeys.assistant,
    queryFn: async () => {
      const previous = qc.getQueryData<AssistantState>(queryKeys.assistant);
      const next = await api.getAssistant();
      // Les offres sont écrites par un autre processus : on recharge la liste dès que le compteur bouge.
      // Au premier chargement, la liste est de toute façon lue : rien à recharger.
      if (previous && next.run && next.run.added !== (previous.run?.id === next.run.id ? previous.run.added : 0)) void invalidateApps(qc);
      return next;
    },
    refetchInterval: (query) => (query.state.data?.run?.status === 'running' ? RUN_POLL_MS : false),
  });
}

/* ------------------------------ Écritures ----------------------------- */

/** Mutation suivie d'un rechargement des données touchées. */
function useInvalidatingMutation<V, R>(mutationFn: (vars: V) => Promise<R>, reload = invalidateApps) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => reload(qc) });
}

/** Mutation dont la réponse est le nouvel état d'une requête : elle le remplace sans relecture. */
function useCachingMutation<V, R>(queryKey: readonly string[], mutationFn: (vars: V) => Promise<R>, scope?: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, scope: scope ? { id: scope } : undefined, onSuccess: (data) => qc.setQueryData(queryKey, data) });
}

/** Mutation qui remplace toutes les données (restauration, exemple) : tout est relu. */
function useResettingMutation<V, R>(mutationFn: (vars: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => qc.invalidateQueries() });
}

export const useCreateApplication = () => useInvalidatingMutation(api.createApplication);

interface UpdateVars {
  id: string;
  patch: ApplicationPatch;
}

const UPDATE_KEY = ['update-application'] as const;

/** Mise à jour optimiste : le pipeline réagit immédiatement au glisser-déposer. */
export function useUpdateApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: UPDATE_KEY,
    mutationFn: ({ id, patch }: UpdateVars) => api.updateApplication(id, patch),
    onMutate: async ({ id, patch }: UpdateVars) => {
      await qc.cancelQueries({ queryKey: queryKeys.applications, exact: true });
      const previous = qc.getQueryData<Application[]>(queryKeys.applications);
      qc.setQueryData<Application[]>(queryKeys.applications, (apps) =>
        apps?.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      );
      return { previous, search: qc.getQueryData<SearchesState>(queryKeys.searches)?.active };
    },
    onError: (_error, _vars, context) => {
      // Si la recherche a changé entre-temps, l'ancienne liste n'est plus la bonne : on la relira.
      const search = qc.getQueryData<SearchesState>(queryKeys.searches)?.active;
      if (context?.previous && context.search === search) qc.setQueryData(queryKeys.applications, context.previous);
    },
    // Ne recharge qu'une fois la dernière mise à jour terminée (déplacements successifs sans clignotement).
    onSettled: () => (qc.isMutating({ mutationKey: UPDATE_KEY }) === 1 ? invalidateApps(qc) : undefined),
  });
}

export function useDeleteApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteApplication,
    onSuccess: (_data, id) => {
      // La fiche est fermée sans attendre : on oublie son détail au lieu de le recharger (404).
      qc.removeQueries({ queryKey: queryKeys.application(id), exact: true });
      void invalidateApps(qc);
    },
  });
}

export const useBulkCreate = () =>
  useInvalidatingMutation(({ applications, skipDuplicates }: { applications: ApplicationCreateInput[]; skipDuplicates: boolean }) =>
    api.bulkCreate(applications, skipDuplicates));
export const useBulkDelete = () => useInvalidatingMutation(api.bulkDelete);
export const useBulkUpdate = () =>
  useInvalidatingMutation(({ ids, patch }: { ids: string[]; patch: Pick<ApplicationPatch, 'status' | 'interest'> }) => api.bulkUpdate(ids, patch));
/** Peut créer la colonne « Sans réponse ». */
export const useClassifyUnanswered = () => useInvalidatingMutation(api.classifyUnanswered, invalidateData);
export const useAddEvent = () =>
  useInvalidatingMutation(({ applicationId, input }: { applicationId: string; input: EventInput }) => api.addEvent(applicationId, input));
export const useDeleteEvent = () => useInvalidatingMutation(api.deleteEvent);

export const useUpdateSettings = () => useCachingMutation(queryKeys.settings, api.updateSettings);

export const useCreateColumn = () => useInvalidatingMutation(api.createColumn, invalidateData);
export const useUpdateColumn = () =>
  useInvalidatingMutation(({ id, patch }: { id: string; patch: ColumnPatch }) => api.updateColumn(id, patch), invalidateData);
export const useDeleteColumn = () =>
  useInvalidatingMutation(({ id, moveTo }: { id: string; moveTo?: string }) => api.deleteColumn(id, moveTo), invalidateData);

/** Réordonnancement optimiste : la colonne lâchée reste à sa nouvelle place, sans attendre le serveur. */
export function useReorderColumns() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.reorderColumns,
    scope: { id: 'reorder-columns' },
    onMutate: async (ids: string[]) => {
      await qc.cancelQueries({ queryKey: queryKeys.columns });
      const previous = qc.getQueryData<PipelineColumn[]>(queryKeys.columns);
      qc.setQueryData<PipelineColumn[]>(queryKeys.columns, (columns) =>
        columns?.map((c) => (ids.includes(c.id) ? { ...c, position: ids.indexOf(c.id) } : c)),
      );
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context?.previous) qc.setQueryData(queryKeys.columns, context.previous);
    },
    onSuccess: (columns) => qc.setQueryData<PipelineColumn[]>(queryKeys.columns, columns),
  });
}

/** Enregistrements successifs : l'ordre est garanti par le scope, la dernière saisie l'emporte. */
export const useUpdateProfile = () => useCachingMutation(queryKeys.profile, api.updateProfile, 'profile');

export const useStartSearch = () => useCachingMutation(queryKeys.assistant, api.startSearch);
export const useCancelSearch = () => useCachingMutation(queryKeys.assistant, api.cancelSearch);

export function useSchedule() {
  return useQuery({ queryKey: queryKeys.schedule, queryFn: api.getSchedule });
}

export const useUpdateSchedule = () =>
  useCachingMutation(queryKeys.schedule, api.updateSchedule, 'schedule');

export const useRestoreBackup = () => useResettingMutation(api.restoreBackup);

/* ------------------------------ Recherches ------------------------------ */

export function useSearches() {
  return useQuery({ queryKey: queryKeys.searches, queryFn: api.getSearches });
}

/**
 * Changer de recherche change tout ce qui s'affiche : les données de l'ancienne recherche sont
 * retirées aussitôt, pour ne jamais les montrer sous le nom de la nouvelle.
 */
function useSearchesMutation<V>(mutationFn: (variables: V) => Promise<SearchesState>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (state) => {
      const previous = qc.getQueryData<SearchesState>(queryKeys.searches);
      qc.setQueryData(queryKeys.searches, state);
      if (previous?.active !== state.active) {
        const scoped = new Set<unknown>([queryKeys.applications[0], queryKeys.events[0], queryKeys.profile[0]]);
        await qc.resetQueries({ predicate: (query) => scoped.has(query.queryKey[0]) });
      }
    },
  });
}

export const useCreateSearch = () => useSearchesMutation(api.createSearch);
export const useUpdateSearch = () =>
  useSearchesMutation(({ id, patch }: { id: string; patch: SearchPatch }) => api.updateSearch(id, patch));
export const useActivateSearch = () => useSearchesMutation(api.activateSearch);
export const useDeleteSearch = () => useSearchesMutation(api.deleteSearch);

/** Vrai tant que l'application affiche les données d'exemple. */
export function useSampleData(): boolean {
  const { data } = useQuery({ queryKey: queryKeys.sample, queryFn: api.getSample, staleTime: Infinity });
  return data?.active ?? false;
}

/** Charger ou effacer les données d'exemple change tout : candidatures, colonnes, profil, réglages. */
export const useLoadSample = () => useResettingMutation(api.loadSample);
export const useClearSample = () => useResettingMutation(api.clearSample);

/* ------------------------- Sauvegardes et système ------------------------- */

export function useAutoBackup() {
  return useQuery({ queryKey: queryKeys.autoBackup, queryFn: api.getAutoBackup });
}

export const useUpdateAutoBackup = () =>
  useCachingMutation(queryKeys.autoBackup, api.updateAutoBackup);

export function useRunAutoBackup() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.runAutoBackup, onSuccess: ({ status }) => qc.setQueryData(queryKeys.autoBackup, status) });
}

/** Restaurer une copie remplace toutes les données, et ajoute une copie de sécurité au dossier. */
export const useRestoreAutoBackup = () => useResettingMutation(api.restoreAutoBackup);

/**
 * Données plus récentes laissées par un autre ordinateur dans le dossier de sauvegarde ; revues de temps en temps.
 * Chaque lecture exporte toutes les données pour les comparer : pas à chaque retour sur la fenêtre.
 */
export function useSyncOffer() {
  return useQuery({
    queryKey: queryKeys.syncOffer, queryFn: api.getSyncOffer, select: (data) => data.offer,
    staleTime: 60_000, refetchInterval: 5 * 60_000,
  });
}

export const useDismissSyncOffer = () => useCachingMutation(queryKeys.syncOffer, api.dismissSyncOffer);

export function useSystem() {
  return useQuery({ queryKey: queryKeys.system, queryFn: api.getSystem });
}

export const useUpdateNotifications = () =>
  useCachingMutation(queryKeys.system, api.updateNotifications);
export const useSetAutostart = () => useCachingMutation(queryKeys.system, api.setAutostart);

/** Tout effacer touche aux données d'exemple, et ajoute une copie de sécurité au dossier des sauvegardes. */
export const useResetData = () => useResettingMutation(api.resetData);

/** Mises à jour : le serveur ne demande à GitHub qu'une fois par semaine, inutile de relire souvent. */
export function useUpdates() {
  return useQuery({ queryKey: queryKeys.updates, queryFn: api.getUpdates, staleTime: 60 * 60_000 });
}

export const useUpdateUpdates = () => useCachingMutation(queryKeys.updates, api.updateUpdates);
export const useCheckUpdates = () => useCachingMutation(queryKeys.updates, api.checkUpdates);
/** Installée, la nouvelle version redémarre l'application : rien à mettre en cache. */
export const useInstallUpdate = () => useMutation({ mutationFn: api.installUpdate });

export function useExtensionStatus() {
  return useQuery({ queryKey: queryKeys.extension, queryFn: api.getExtension });
}
