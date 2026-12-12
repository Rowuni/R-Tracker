import { z } from 'zod';

/**
 * Recherche programmée : Claude Code cherche des offres seul, certains jours à une heure donnée,
 * tant que l'application tourne. Réglage propre à l'ordinateur (hors sauvegarde).
 */
export const scheduleConfigSchema = z.object({
  enabled: z.boolean(),
  /** Jours de la semaine, 0 = dimanche (comme Date.getDay). */
  days: z.array(z.number().int().min(0).max(6)).max(7),
  hour: z.number().int().min(0).max(23),
});
export type ScheduleConfig = z.infer<typeof scheduleConfigSchema>;

export const DEFAULT_SCHEDULE: Readonly<ScheduleConfig> = { enabled: false, days: [1], hour: 9 };

/** Ce qui a déjà eu lieu : survit à un redémarrage. */
export const scheduleStateSchema = z.object({
  /** Réglage modifié à cet instant : les créneaux antérieurs ne comptent pas. */
  since: z.string().nullable(),
  lastRunAt: z.string().nullable(),
  /** Recherche lancée par le programme, dont il faut annoncer le résultat. */
  runId: z.string().nullable(),
});
export type ScheduleState = z.infer<typeof scheduleStateSchema>;

export const EMPTY_SCHEDULE_STATE: Readonly<ScheduleState> = { since: null, lastRunAt: null, runId: null };

export interface ScheduleStatus extends ScheduleConfig {
  lastRunAt: string | null;
  nextRunAt: string | null;
}

/** Ordre d'affichage : la semaine commence le lundi. */
export const WEEK_DAYS = [1, 2, 3, 4, 5, 6, 0] as const;

function slotOn(now: Date, offsetDays: number, hour: number): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays, hour, 0, 0, 0);
}

function active(config: ScheduleConfig): boolean {
  return config.enabled && config.days.length > 0;
}

/** Dernier créneau passé (ou en cours), dans la semaine écoulée. */
export function previousSlot(config: ScheduleConfig, now: Date): Date | null {
  if (!active(config)) return null;
  for (let offset = 0; offset >= -7; offset -= 1) {
    const slot = slotOn(now, offset, config.hour);
    if (config.days.includes(slot.getDay()) && slot <= now) return slot;
  }
  return null;
}

/** Prochain créneau à venir. */
export function nextSlot(config: ScheduleConfig, now: Date): Date | null {
  if (!active(config)) return null;
  for (let offset = 0; offset <= 7; offset += 1) {
    const slot = slotOn(now, offset, config.hour);
    if (config.days.includes(slot.getDay()) && slot > now) return slot;
  }
  return null;
}

/**
 * Une recherche est due quand un créneau est passé depuis le dernier lancement et depuis le réglage.
 * Un créneau manqué (ordinateur éteint) est rattrapé une fois, au prochain démarrage.
 */
export function isScheduleDue(config: ScheduleConfig, state: ScheduleState, now: Date): boolean {
  const slot = previousSlot(config, now);
  if (slot === null) return false;
  const after = [state.since, state.lastRunAt].filter((v): v is string => v !== null).map((v) => Date.parse(v));
  return after.every((time) => slot.getTime() > time);
}
