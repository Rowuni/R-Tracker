import type { SearchRun } from '../../shared/assistant';
import { translator } from '../../shared/i18n';
import {
  DEFAULT_SCHEDULE,
  EMPTY_SCHEDULE_STATE,
  isScheduleDue,
  nextSlot,
  scheduleConfigSchema,
  scheduleStateSchema,
  type ScheduleConfig,
  type ScheduleState,
  type ScheduleStatus,
} from '../../shared/schedule';
import type { Notification } from '../notify';
import type { Services } from '.';

const CONFIG_KEY = 'scheduledSearch';
const STATE_KEY = 'scheduledSearchState';

/** Ce que le programme attend du lanceur de recherche (voir createSearchRunner). */
export interface ScheduleRunner {
  isAvailable(): boolean;
  current(): SearchRun | null;
}

export interface ScheduledSearchDeps {
  services: Services;
  /** null : pas de Claude Code ici (démo, base en mémoire) ; le programme ne lance rien. */
  runner: ScheduleRunner | null;
  /** Lance la recherche sur le profil ouvert ; lève une erreur si c'est impossible. */
  start: () => SearchRun;
  /** Envoie une notification si l'utilisateur les a activées. */
  notify: (notification: Notification) => Promise<unknown>;
  /** Adresse de l'application. */
  url: string;
}

/**
 * Recherche programmée : vérifiée chaque minute, elle lance Claude Code au créneau prévu,
 * puis annonce le résultat (« 12 nouvelles offres à trier ») par une notification.
 */
export function createScheduledSearch({ services, runner, start, notify, url }: ScheduledSearchDeps) {
  const config = (): ScheduleConfig => services.settings.local(CONFIG_KEY, scheduleConfigSchema, DEFAULT_SCHEDULE);
  const state = (): ScheduleState => services.settings.local(STATE_KEY, scheduleStateSchema, EMPTY_SCHEDULE_STATE);
  const save = (patch: Partial<ScheduleState>): void => services.settings.setLocal(STATE_KEY, { ...state(), ...patch });

  function status(): ScheduleStatus {
    const cfg = config();
    return { ...cfg, lastRunAt: state().lastRunAt, nextRunAt: nextSlot(cfg, services.now())?.toISOString() ?? null };
  }

  function announce(run: SearchRun): Promise<unknown> | null {
    const t = translator(services.settings.get().language);
    if (run.status === 'done') {
      const title = run.added === 0
        ? t('Recherche programmée terminée')
        : run.added === 1 ? t('1 nouvelle offre à trier') : t('{0} nouvelles offres à trier', run.added);
      const body = run.added === 0 ? t('Aucune nouvelle offre cette fois.') : t('Recherche programmée terminée : ouvrez R-Tracker pour les trier.');
      return notify({ title, body, url: run.added === 0 ? url : `${url}/tri` });
    }
    if (run.status === 'failed') {
      // Le message d'erreur peut venir du modèle, donc d'une page web : il n'est montré que dans l'application.
      return notify({ title: t('La recherche programmée a échoué'), body: t('Ouvrez R-Tracker pour en voir la raison.'), url: `${url}/assistant?vue=recherche` });
    }
    return null;
  }

  /** Annonce la fin de la recherche lancée par le programme, une seule fois. */
  async function followUp(): Promise<void> {
    const { runId } = state();
    if (runId === null) return;
    const run = runner?.current() ?? null;
    if (run?.id === runId && run.status === 'running') return;
    save({ runId: null });
    if (run?.id === runId) await announce(run);
  }

  return {
    status,

    configure(patch: Partial<ScheduleConfig>): ScheduleStatus {
      const next = scheduleConfigSchema.parse({ ...config(), ...patch, days: [...new Set(patch.days ?? config().days)].sort() });
      services.settings.setLocal(CONFIG_KEY, next);
      // Les créneaux déjà passés ne déclenchent rien : seul le prochain compte.
      save({ since: services.now().toISOString() });
      return status();
    },

    /** Appelée chaque minute par le serveur. */
    async tick(): Promise<void> {
      await followUp();
      const now = services.now();
      if (runner === null || !isScheduleDue(config(), state(), now)) return;
      if (runner.current()?.status === 'running') return; // une recherche manuelle est en cours : on réessaie
      const { active, searches } = services.searches.state();
      const archived = searches.some((s) => s.id === active && s.archivedAt !== null);
      // Données d'exemple, recherche terminée ou Claude Code absent : ce créneau passe sans recherche.
      if (services.settings.sampleData() || archived || !runner.isAvailable()) {
        save({ lastRunAt: now.toISOString() });
        return;
      }
      try {
        const run = start();
        save({ lastRunAt: now.toISOString(), runId: run.id });
      } catch (error) {
        // Profil vide, Claude Code introuvable… : ce créneau est passé, le suivant réessaiera.
        save({ lastRunAt: now.toISOString() });
        console.error('[recherche programmée]', error instanceof Error ? error.message : error);
      }
    },
  };
}
