import type {
  AddEventResult,
  ApiErrorBody,
  ApiResponse,
  Application,
  ApplicationCreateInput,
  ApplicationPatch,
  ApplicationWithEvents,
  Backup,
  BulkCreateResult,
  ColumnCreateInput,
  ColumnPatch,
  EventInput,
  EventWithApplication,
  RestoreResult,
  Settings,
} from '@shared/schema';
import type { AssistantState } from '@shared/assistant';
import type { AutoBackupStatus, AutoBackupUpdate, ExperimentalStatus, ExtensionStatus, NotificationConfig, SyncOffer, SystemStatus, UninstallRequest, UninstallStarted, UpdateConfig, UpdateStatus } from '@shared/system';
import type { NewsId } from '@shared/news';
import type { Progress } from '@shared/progress';
import { CLIENT_HEADER } from '@shared/http';
import { TRIAL_HEADER, type Trial, type TrialKind } from '@shared/trials';
import { sessionToken } from './session';
import type { PipelineColumn } from '@shared/pipeline';
import type { SearchProfile } from '@shared/profile';
import type { SearchCreate, SearchPatch, SearchesState } from '@shared/searches';
import { LANG, t, tl, tt } from '@/lib/i18n';

export class ApiError extends Error {
  readonly status: number;
  readonly details: ApiErrorBody['details'];
  readonly text: ApiErrorBody['text'];

  constructor(status: number, message: string, details?: ApiErrorBody['details'], text?: ApiErrorBody['text']) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.text = text;
  }
}

/** keepalive : le navigateur le limite à 64 Ko. */
const KEEPALIVE_MAX_CHARS = 15_000;

/** Base d'essai ouverte par la console du jeu ; null : la vraie base. */
let trial: string | null = null;
export function setTrialBase(id: string | null): void {
  trial = id;
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const json = body === undefined ? undefined : JSON.stringify(body);
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { [CLIENT_HEADER]: sessionToken(), ...(trial !== null && { [TRIAL_HEADER]: trial }), ...(json === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: json,
      keepalive: json !== undefined && json.length <= KEEPALIVE_MAX_CHARS,
    });
  } catch {
    throw new ApiError(0, t('Serveur injoignable : vérifiez que l’application est bien démarrée.'));
  }
  const payload = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (payload === null) throw new ApiError(res.status, t('Réponse inattendue du serveur ({0})', res.status));
  if (!payload.success) throw new ApiError(res.status, payload.error.message, payload.error.details, payload.error.text);
  return payload.data;
}

const id = (value: string) => encodeURIComponent(value);

export const api = {
  listApplications: () => request<Application[]>('GET', '/applications'),
  getApplication: (appId: string) => request<ApplicationWithEvents>('GET', `/applications/${id(appId)}`),
  createApplication: (input: ApplicationCreateInput) => request<Application>('POST', '/applications', input),
  updateApplication: (appId: string, patch: ApplicationPatch) =>
    request<Application>('PATCH', `/applications/${id(appId)}`, patch),
  deleteApplication: (appId: string) => request<{ deleted: boolean }>('DELETE', `/applications/${id(appId)}`),
  bulkCreate: (applications: ApplicationCreateInput[], skipDuplicates: boolean) =>
    request<BulkCreateResult>('POST', '/applications/bulk', { applications, skipDuplicates }),
  bulkDelete: (ids: string[]) => request<{ deleted: number }>('POST', '/applications/bulk-delete', { ids }),
  bulkUpdate: (ids: string[], patch: Pick<ApplicationPatch, 'status' | 'interest'>) =>
    request<{ updated: number }>('POST', '/applications/bulk-update', { ids, patch }),
  addEvent: (appId: string, input: EventInput) =>
    request<AddEventResult>('POST', `/applications/${id(appId)}/events`, input),
  deleteEvent: (eventId: string) => request<{ deleted: boolean }>('DELETE', `/events/${id(eventId)}`),
  listEvents: () => request<EventWithApplication[]>('GET', '/events'),
  getSettings: () => request<Settings>('GET', '/settings'),
  updateSettings: (settings: Partial<Settings>) => request<Settings>('PUT', '/settings', settings),
  getProgress: () => request<Progress>('GET', '/progress'),
  listColumns: () => request<PipelineColumn[]>('GET', '/pipeline/columns'),
  createColumn: (input: ColumnCreateInput) => request<PipelineColumn>('POST', '/pipeline/columns', input),
  updateColumn: (columnId: string, patch: ColumnPatch) =>
    request<PipelineColumn>('PATCH', `/pipeline/columns/${id(columnId)}`, patch),
  reorderColumns: (ids: string[]) => request<PipelineColumn[]>('PUT', '/pipeline/columns/order', { ids }),
  deleteColumn: (columnId: string, moveTo?: string) =>
    request<{ moved: number }>('POST', `/pipeline/columns/${id(columnId)}/delete`, { moveTo }),
  classifyUnanswered: (ids: string[]) =>
    request<{ moved: number; column: PipelineColumn }>('POST', '/pipeline/no-answer', { ids }),
  getProfile: () => request<SearchProfile>('GET', '/profile'),
  updateProfile: (profile: SearchProfile) => request<SearchProfile>('PUT', '/profile', profile),
  getSearches: () => request<SearchesState>('GET', '/searches'),
  createSearch: (input: SearchCreate) => request<SearchesState>('POST', '/searches', input),
  updateSearch: (searchId: string, patch: SearchPatch) => request<SearchesState>('PATCH', `/searches/${id(searchId)}`, patch),
  activateSearch: (searchId: string) => request<SearchesState>('POST', `/searches/${id(searchId)}/activate`),
  deleteSearch: (searchId: string) => request<SearchesState>('DELETE', `/searches/${id(searchId)}`, { confirm: 'SUPPRIMER' }),
  getAssistant: () => request<AssistantState>('GET', '/assistant'),
  setMcpAccess: (write: boolean) => request<AssistantState>('PUT', '/assistant/mcp-access', { write }),
  getNews: () => request<NewsId[]>('GET', '/news'),
  markNewsSeen: (ids: NewsId[]) => request<NewsId[]>('POST', '/news/seen', { ids }),
  getBackup: () => request<Backup>('GET', '/backup'),
  restoreBackup: (backup: unknown) => request<RestoreResult>('POST', '/backup/restore', backup),
  resetData: () => request<{ reset: boolean }>('POST', '/backup/reset', { confirm: 'SUPPRIMER' }),
  getSample: () => request<{ active: boolean }>('GET', '/backup/sample'),
  clearSample: () => request<{ active: boolean }>('DELETE', '/backup/sample'),
  loadTourSample: () => request<RestoreResult>('POST', '/backup/sample/tour'),
  removeTourSample: () => request<{ removed: number }>('DELETE', '/backup/sample/tour'),

  getAutoBackup: () => request<AutoBackupStatus>('GET', '/backup/auto'),
  updateAutoBackup: (config: AutoBackupUpdate) => request<AutoBackupStatus>('PUT', '/backup/auto', config),
  runAutoBackup: () => request<{ unchanged: boolean; status: AutoBackupStatus }>('POST', '/backup/auto/run'),
  restoreAutoBackup: (name: string) => request<RestoreResult>('POST', '/backup/auto/restore', { name }),
  getSyncOffer: () => request<{ offer: SyncOffer | null }>('GET', '/backup/auto/sync'),
  dismissSyncOffer: ({ name, savedAt }: Pick<SyncOffer, 'name' | 'savedAt'>) =>
    request<{ offer: SyncOffer | null }>('POST', '/backup/auto/sync/dismiss', { name, savedAt }),
  openBackupFolder: () => request<{ opened: boolean }>('POST', '/backup/auto/open'),

  getSystem: () => request<SystemStatus>('GET', '/system'),
  updateNotifications: (config: Partial<NotificationConfig>) => request<SystemStatus>('PUT', '/system/notifications', config),
  testNotification: () => request<{ sent: boolean }>('POST', '/system/notifications/test'),
  setAutostart: (enabled: boolean) => request<SystemStatus>('PUT', '/system/autostart', { enabled }),
  setKeepRunning: (enabled: boolean) => request<SystemStatus>('PUT', '/system/keep-running', { enabled }),
  quit: () => request<{ quitting: boolean }>('POST', '/system/quit'),
  uninstall: (body: UninstallRequest) => request<UninstallStarted>('POST', '/system/uninstall', body),
  openErrorLog: () => request<{ opened: boolean }>('POST', '/system/log/open'),
  getUpdates: () => request<UpdateStatus>('GET', '/system/updates'),
  updateUpdates: (config: Partial<UpdateConfig>) => request<UpdateStatus>('PUT', '/system/updates', config),
  checkUpdates: () => request<UpdateStatus>('POST', '/system/updates/check'),
  installUpdate: () => request<{ version: string }>('POST', '/system/updates/install'),
  getExperimental: () => request<ExperimentalStatus>('GET', '/system/experimental'),
  findExperimental: (code?: string) => request<{ version: string }>('POST', '/system/experimental/find', { code }),
  installExperimental: (code?: string) => request<{ version: string }>('POST', '/system/experimental/install', { code }),
  leaveExperimental: () => request<{ version: string }>('POST', '/system/experimental/leave'),
  startTrial: (kind: TrialKind) => request<Trial>('POST', '/trials', { kind, language: LANG }),
  stopTrial: () => request<{ stopped: boolean }>('DELETE', '/trials'),
  getExtension: () => request<ExtensionStatus>('GET', '/system/extension'),
  renewPairing: () => request<ExtensionStatus>('POST', '/system/extension/pairing'),
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.details?.length) {
    return t('{0} : {1}', tl(error.message), error.details.map((d) => tl(d.message)).join(', '));
  }
  if (error instanceof ApiError && error.text) return tt(error.text);
  return error instanceof Error ? tl(error.message) : t('Une erreur inattendue est survenue');
}
