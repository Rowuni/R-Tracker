import { z } from 'zod';
import { dueContacts } from '../../shared/contacts';
import { clockOf, toLocalISODate } from '../../shared/dates';
import { translator } from '../../shared/i18n';
import { activePause } from '../../shared/pause';
import { computeReminders } from '../../shared/rules';
import type { EventWithApplication } from '../../shared/schema';
import { DEFAULT_NOTIFICATIONS, notificationConfigSchema, type NotificationConfig } from '../../shared/system';
import type { Notification, SendNotification } from '../notify';
import type { Services } from '.';

const CONFIG_KEY = 'notifications';
const STATE_KEY = 'notificationState';

/** Survit au redémarrage, pour ne pas notifier deux fois. */
const stateSchema = z.object({
  summaryDay: z.string().nullable(),
  day: z.string(),
  sent: z.array(z.string()),
});
type State = z.infer<typeof stateSchema>;
const EMPTY_STATE: State = { summaryDay: null, day: '', sent: [] };

/** Pas de récapitulatif « du matin » en soirée. */
const SUMMARY_LAST_HOUR = 21;
const HEADS_UP_MINUTES = 60;
const MAX_LISTED = 3;
const DEADLINE_NOTICE_DAYS = 2;

export interface NotifierDeps {
  services: Services;
  send: SendNotification;
  url: string;
  supported: boolean;
}

export function createNotifier({ services, send, url, supported }: NotifierDeps) {
  const config = (): NotificationConfig => services.settings.local(CONFIG_KEY, notificationConfigSchema, DEFAULT_NOTIFICATIONS);
  const state = (): State => services.settings.local(STATE_KEY, stateSchema, EMPTY_STATE);
  const language = () => services.settings.get().language;
  const tr = () => translator(language());
  const time = (date: string) => clockOf(date, language());

  function eventLine(event: EventWithApplication, t: ReturnType<typeof translator>): string {
    const interview = event.type === 'interview';
    if (event.date.length > 10) {
      return interview ? t('Entretien à {0} : {1}', time(event.date), event.company) : t('Appel à {0} : {1}', time(event.date), event.company);
    }
    return interview ? t('Entretien aujourd’hui : {0}', event.company) : t('Appel aujourd’hui : {0}', event.company);
  }

  function summary(now: Date): Notification | null {
    const t = tr();
    const today = toLocalISODate(now);
    const settings = services.settings.get();
    const pipeline = services.pipeline.current();
    const events = services.events.findAll();
    const due = computeReminders(services.applications.list(), today, settings.followUpDays, events, pipeline, settings.language, settings.pauses)
      .filter((r) => r.overdueDays >= 0 || (r.kind === 'deadline' && r.overdueDays >= -DEADLINE_NOTICE_DAYS));
    const lines = services.events.scheduledOn(today).slice(0, MAX_LISTED).map((e) => eventLine(e, t));
    if (due.length === 1) lines.push(t('1 action à faire : {0}', due[0]!.application.company));
    else if (due.length > 1) lines.push(t('{0} actions à faire', due.length));
    const contacts = activePause(settings.pauses, today) === null ? dueContacts(services.contacts.list(), today) : [];
    if (contacts.length === 1) lines.push(t('Prendre des nouvelles de {0}', contacts[0]!.name));
    else if (contacts.length > 1) lines.push(t('Prendre des nouvelles de {0} contacts', contacts.length));
    if (lines.length === 0) return null;
    return { title: t('R-Tracker : votre journée'), body: lines.join('\n'), url };
  }

  function headsUps(now: Date): { id: string; notification: Notification }[] {
    const soon = services.events.scheduledOn(toLocalISODate(now)).filter((e) => {
      if (e.date.length <= 10) return false;
      const minutes = (new Date(e.date).getTime() - now.getTime()) / 60_000;
      return minutes > 0 && minutes <= HEADS_UP_MINUTES;
    });
    if (soon.length === 0) return [];
    const t = tr();
    return soon.map((e) => ({
        id: e.id,
        notification: {
          title: e.type === 'interview' ? t('Entretien à {0}', time(e.date)) : t('Appel à {0}', time(e.date)),
          body: [e.company, e.position, e.title].filter(Boolean).join(' · '),
          url,
        },
      }));
  }

  return {
    status: () => ({ ...config(), supported }),

    configure(patch: Partial<NotificationConfig>): void {
      services.settings.setLocal(CONFIG_KEY, notificationConfigSchema.parse({ ...config(), ...patch }));
    },

    async tick(): Promise<void> {
      const cfg = config();
      if (!cfg.enabled || !supported || services.settings.sampleData()) return;
      const now = services.now();
      const today = toLocalISODate(now);
      const current = state();
      const next: State = current.day === today ? { ...current, sent: [...current.sent] } : { ...current, day: today, sent: [] };
      const pending: Notification[] = [];

      const hour = now.getHours();
      if (next.summaryDay !== today && hour >= cfg.hour && (hour < SUMMARY_LAST_HOUR || cfg.hour >= SUMMARY_LAST_HOUR)) {
        next.summaryDay = today;
        const daily = summary(now);
        if (daily) pending.push(daily);
      }
      if (cfg.beforeInterview) {
        for (const { id, notification } of headsUps(now)) {
          if (next.sent.includes(id)) continue;
          next.sent.push(id);
          pending.push(notification);
        }
      }
      // Noté avant l'envoi : un refus du système n'est pas retenté chaque minute.
      if (pending.length > 0 || next.day !== current.day || next.summaryDay !== current.summaryDay) services.settings.setLocal(STATE_KEY, next);
      for (const notification of pending) await send(notification);
    },

    async test(): Promise<boolean> {
      if (!supported) return false;
      const t = tr();
      return send({ title: t('Les notifications fonctionnent'), body: t('R-Tracker vous préviendra ici des entretiens et des relances.'), url });
    },
  };
}
