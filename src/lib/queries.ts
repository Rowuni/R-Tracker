import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { DEFAULT_COLUMNS, createPipeline, type Pipeline, type PipelineColumn } from '@shared/pipeline';
import type { SearchPatch, SearchesState } from '@shared/searches';
import type { AnswerInput, Application, ApplicationCreateInput, ApplicationPatch, ColumnPatch, ContactInput, DebriefInput, EventInput, Settings } from '@shared/schema';
import { DEFAULT_SETTINGS } from '@shared/schema';
import { api } from './api';
import { localColumn } from './labels';
import { LANG } from './i18n';

const queryKeys = {
  applications: ['applications'] as const,
  application: (id: string) => ['applications', id] as const,
  events: ['events'] as const,
  debriefs: ['debriefs'] as const,
  contacts: ['contacts'] as const,
  answers: ['answers'] as const,
  settings: ['settings'] as const,
  columns: ['columns'] as const,
  profile: ['profile'] as const,
  searches: ['searches'] as const,
  assistant: ['assistant'] as const,
  news: ['news'] as const,
  sample: ['sample'] as const,
  autoBackup: ['auto-backup'] as const,
  syncOffer: ['sync-offer'] as const,
  system: ['system'] as const,
  updates: ['updates'] as const,
  extension: ['extension'] as const,
};

const invalidate = (qc: QueryClient, keys: readonly (readonly string[])[]): Promise<void> =>
  Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey }))).then(() => undefined);

const invalidateApps = (qc: QueryClient) => invalidate(qc, [queryKeys.applications, queryKeys.events, queryKeys.searches, queryKeys.debriefs, queryKeys.contacts]);

const invalidateData = (qc: QueryClient) =>
  invalidate(qc, [queryKeys.applications, queryKeys.events, queryKeys.searches, queryKeys.columns]);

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

/** Le serveur garde une copie de la langue pour les prompts. */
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

/** Un seul Pipeline par version des colonnes, partagé par tous les composants. */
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

export function usePipeline(): Pipeline {
  return useColumns().data ?? FALLBACK_PIPELINE;
}

export function useProfile() {
  return useQuery({ queryKey: queryKeys.profile, queryFn: api.getProfile });
}

export function useAssistant() {
  return useQuery({ queryKey: queryKeys.assistant, queryFn: api.getAssistant });
}

function useInvalidatingMutation<V, R>(mutationFn: (vars: V) => Promise<R>, reload = invalidateApps) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => reload(qc) });
}

function useCachingMutation<V, R>(queryKey: readonly string[], mutationFn: (vars: V) => Promise<R>, scope?: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, scope: scope ? { id: scope } : undefined, onSuccess: (data) => qc.setQueryData(queryKey, data) });
}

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
      // Recherche changée entre-temps : l'ancienne liste sera relue.
      const search = qc.getQueryData<SearchesState>(queryKeys.searches)?.active;
      if (context?.previous && context.search === search) qc.setQueryData(queryKeys.applications, context.previous);
    },
    // Recharger après la dernière mise à jour seulement, sans clignotement.
    onSettled: () => (qc.isMutating({ mutationKey: UPDATE_KEY }) === 1 ? invalidateApps(qc) : undefined),
  });
}

export function useDeleteApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteApplication,
    onSuccess: (_data, id) => {
      // Oublier le détail plutôt que le recharger (404).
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
export const useClassifyUnanswered = () => useInvalidatingMutation(api.classifyUnanswered, invalidateData);
export const useAddEvent = () =>
  useInvalidatingMutation(({ applicationId, input }: { applicationId: string; input: EventInput }) => api.addEvent(applicationId, input));
export const useDeleteEvent = () => useInvalidatingMutation(api.deleteEvent);

export function useDebriefs() {
  return useQuery({ queryKey: queryKeys.debriefs, queryFn: api.listDebriefs });
}

/** Sans identifiant : une nouvelle note. La candidature et son historique peuvent changer aussi. */
export const useSaveDebrief = () =>
  useInvalidatingMutation(({ id, applicationId, input }: { id?: string; applicationId: string; input: DebriefInput }) =>
    id === undefined ? api.createDebrief(applicationId, input) : api.updateDebrief(id, input));
export const useDeleteDebrief = () => useInvalidatingMutation(api.deleteDebrief);

const reloadContacts = (qc: QueryClient) => invalidate(qc, [queryKeys.contacts]);

export function useContacts() {
  return useQuery({ queryKey: queryKeys.contacts, queryFn: api.listContacts });
}
export const useSaveContact = () =>
  useInvalidatingMutation(({ id, input }: { id?: string; input: ContactInput }) =>
    id === undefined ? api.createContact(input) : api.updateContact(id, input), reloadContacts);
export const useDeleteContact = () => useInvalidatingMutation(api.deleteContact, reloadContacts);
export const useImportContacts = () => useInvalidatingMutation((_: void) => api.importContacts(), reloadContacts);

const reloadAnswers = (qc: QueryClient) => invalidate(qc, [queryKeys.answers]);

export function useAnswers() {
  return useQuery({ queryKey: queryKeys.answers, queryFn: api.listAnswers });
}
export const useSaveAnswer = () =>
  useInvalidatingMutation(({ id, input }: { id?: string; input: AnswerInput }) =>
    id === undefined ? api.createAnswer(input) : api.updateAnswer(id, input), reloadAnswers);
export const useDeleteAnswer = () => useInvalidatingMutation(api.deleteAnswer, reloadAnswers);

export const useUpdateSettings = () => useCachingMutation(queryKeys.settings, api.updateSettings);

export const useCreateColumn = () => useInvalidatingMutation(api.createColumn, invalidateData);
export const useUpdateColumn = () =>
  useInvalidatingMutation(({ id, patch }: { id: string; patch: ColumnPatch }) => api.updateColumn(id, patch), invalidateData);
export const useDeleteColumn = () =>
  useInvalidatingMutation(({ id, moveTo }: { id: string; moveTo?: string }) => api.deleteColumn(id, moveTo), invalidateData);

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

/** `scope` garantit l'ordre : la dernière saisie l'emporte. */
export const useUpdateProfile = () => useCachingMutation(queryKeys.profile, api.updateProfile, 'profile');

export const useSetMcpAccess = () => useCachingMutation(queryKeys.assistant, api.setMcpAccess);

export function useNews() {
  return useQuery({ queryKey: queryKeys.news, queryFn: api.getNews });
}
export const useMarkNewsSeen = () => useCachingMutation(queryKeys.news, api.markNewsSeen, 'news');

export const useRestoreBackup = () => useResettingMutation(api.restoreBackup);

export function useSearches() {
  return useQuery({ queryKey: queryKeys.searches, queryFn: api.getSearches });
}

/** Retire aussitôt les données de l'ancienne recherche. */
function useSearchesMutation<V>(mutationFn: (variables: V) => Promise<SearchesState>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (state) => {
      const previous = qc.getQueryData<SearchesState>(queryKeys.searches);
      qc.setQueryData(queryKeys.searches, state);
      if (previous?.active !== state.active) {
        const scoped = new Set<unknown>([queryKeys.applications[0], queryKeys.events[0], queryKeys.debriefs[0], queryKeys.profile[0]]);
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

export function useSampleData(): boolean {
  const { data } = useQuery({ queryKey: queryKeys.sample, queryFn: api.getSample, staleTime: Infinity });
  return data?.active ?? false;
}

export const useClearSample = () => useResettingMutation(api.clearSample);
export const useLoadTourSample = () => useResettingMutation(api.loadTourSample);

export function useRemoveTourSample() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.removeTourSample,
    onSuccess: ({ removed }) => (removed > 0 ? qc.invalidateQueries() : undefined),
  });
}

export function useAutoBackup() {
  return useQuery({ queryKey: queryKeys.autoBackup, queryFn: api.getAutoBackup });
}

export const useUpdateAutoBackup = () =>
  useCachingMutation(queryKeys.autoBackup, api.updateAutoBackup);

export function useRunAutoBackup() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.runAutoBackup, onSuccess: ({ status }) => qc.setQueryData(queryKeys.autoBackup, status) });
}

export const useRestoreAutoBackup = () => useResettingMutation(api.restoreAutoBackup);

/** Chaque lecture exporte toutes les données : pas à chaque retour sur la fenêtre. */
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
export const useSetKeepRunning = () => useCachingMutation(queryKeys.system, api.setKeepRunning);
export const useSetCallShortcut = () => useCachingMutation(queryKeys.system, api.setCallShortcut);
/** L'application se ferme ensuite : rien à recharger. */
export const useUninstall = () => useMutation({ mutationFn: api.uninstall });

export const useResetData = () => useResettingMutation(api.resetData);

export function useUpdates() {
  return useQuery({ queryKey: queryKeys.updates, queryFn: api.getUpdates, staleTime: 60 * 60_000 });
}

export const useUpdateUpdates = () => useCachingMutation(queryKeys.updates, api.updateUpdates);
export const useCheckUpdates = () => useCachingMutation(queryKeys.updates, api.checkUpdates);
export const useInstallUpdate = () => useMutation({ mutationFn: api.installUpdate });

export function useExtensionStatus() {
  return useQuery({ queryKey: queryKeys.extension, queryFn: api.getExtension });
}

export const useRenewPairing = () => useCachingMutation(queryKeys.extension, api.renewPairing);
