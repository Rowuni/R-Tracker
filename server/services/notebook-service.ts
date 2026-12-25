import { randomUUID } from 'node:crypto';
import { translate } from '../../shared/i18n';
import { normalizeText } from '../../shared/text';
import type { Answer, AnswerInput, Contact, ContactData, Debrief, DebriefData, DebriefWithApplication } from '../../shared/schema';
import { transaction, type Db } from '../db';
import { NotFoundError, RuleError } from '../errors';
import type { AnswersRepo } from '../repos/answers-repo';
import type { ContactsRepo } from '../repos/contacts-repo';
import type { DebriefsRepo } from '../repos/debriefs-repo';
import type { SettingsRepo } from '../repos/settings-repo';
import type { ApplicationsService } from './applications-service';

export interface NotebookDeps {
  db: Db;
  debriefs: DebriefsRepo;
  contacts: ContactsRepo;
  answers: AnswersRepo;
  applications: ApplicationsService;
  settings: SettingsRepo;
  now: () => Date;
}

const PROMISED = 'Réponse promise par l’entreprise';
const MAX_ANSWERS = 100;

export function createDebriefsService({ db, debriefs, applications, settings, now }: NotebookDeps) {
  const promised = () => translate(settings.get().language, PROMISED);
  const isPromise = (action: string) => action === PROMISED || action === translate('en', PROMISED);

  function requireDebrief(id: string): Debrief {
    const debrief = debriefs.findById(id);
    if (!debrief) throw new NotFoundError('Note d’entretien introuvable');
    return debrief;
  }

  /** La date annoncée devient la prochaine action ; retirée, elle n'efface que le rappel qu'elle avait posé. */
  function syncReminder(applicationId: string, before: string | null, after: string | null): void {
    if (before === after) return;
    if (after !== null) {
      applications.update(applicationId, { nextActionAt: after, nextAction: promised() });
      return;
    }
    const { nextActionAt, nextAction } = applications.get(applicationId);
    if (nextActionAt === before && isPromise(nextAction)) applications.update(applicationId, { nextActionAt: null, nextAction: '' });
  }

  return {
    list: (): DebriefWithApplication[] => debriefs.list(),

    /** L'échange rejoint aussi l'historique, sauf s'il y était déjà noté ce jour-là. */
    create({ applicationId, ...data }: DebriefData & { applicationId: string }): Debrief {
      return transaction(db, () => {
        const { events } = applications.get(applicationId);
        const day = data.date.slice(0, 10);
        if (!events.some((e) => e.type === data.kind && e.date.startsWith(day))) {
          applications.addEvent(applicationId, { type: data.kind, date: data.date, title: '', description: '' });
        }
        const debrief: Debrief = { ...data, id: randomUUID(), applicationId, createdAt: now().toISOString() };
        debriefs.insert(debrief);
        syncReminder(applicationId, null, data.answerBy);
        return debrief;
      });
    },

    update(id: string, data: DebriefData): Debrief {
      return transaction(db, () => {
        const current = requireDebrief(id);
        const updated: Debrief = { ...current, ...data };
        debriefs.update(updated);
        syncReminder(current.applicationId, current.answerBy, data.answerBy);
        return updated;
      });
    },

    remove(id: string): void {
      transaction(db, () => {
        const { applicationId, answerBy } = requireDebrief(id);
        debriefs.delete(id);
        syncReminder(applicationId, answerBy, null);
      });
    },
  };
}

export function createContactsService({ db, contacts, applications, now }: NotebookDeps) {
  const insert = (data: ContactData): Contact => {
    const contact: Contact = { ...data, id: randomUUID(), createdAt: now().toISOString() };
    contacts.insert(contact);
    return contact;
  };
  const keyOf = ({ name, company }: { name: string; company: string }) => `${normalizeText(name)}|${normalizeText(company)}`;

  return {
    list: (): Contact[] => contacts.list(),
    create: (data: ContactData): Contact => transaction(db, () => insert(data)),

    update(id: string, data: ContactData): Contact {
      return transaction(db, () => {
        const current = contacts.list().find((c) => c.id === id);
        if (!current) throw new NotFoundError('Contact introuvable');
        const updated: Contact = { ...current, ...data };
        contacts.update(updated);
        return updated;
      });
    },

    remove(id: string): void {
      if (!contacts.delete(id)) throw new NotFoundError('Contact introuvable');
    },

    /** Reprend les contacts déjà saisis sur les fiches de la recherche ouverte. */
    importFromApplications(): { created: number } {
      return transaction(db, () => {
        const known = new Set(contacts.list().map(keyOf));
        const found = new Map<string, ContactData>();
        for (const app of applications.list()) {
          if (app.contactName === '') continue;
          const key = keyOf({ name: app.contactName, company: app.company });
          if (known.has(key)) continue;
          const seen = found.get(key);
          found.set(key, {
            name: app.contactName, company: app.company, role: '', phone: '', link: '', notes: '', lastContactAt: null, nextContactAt: null,
            email: seen?.email || app.contactEmail,
            applicationIds: [...(seen?.applicationIds ?? []), app.id],
          });
        }
        for (const data of found.values()) insert(data);
        return { created: found.size };
      });
    },
  };
}

export function createAnswersService({ db, answers }: NotebookDeps) {
  return {
    list: (): Answer[] => answers.list(),
    create(input: AnswerInput): Answer {
      return transaction(db, () => {
        if (answers.list().length >= MAX_ANSWERS) throw new RuleError('{0} réponses maximum : supprimez-en une d’abord.', MAX_ANSWERS);
        const answer: Answer = { ...input, id: randomUUID() };
        answers.insert(answer);
        return answer;
      });
    },
    update(id: string, input: AnswerInput): Answer {
      const answer: Answer = { ...input, id };
      if (!answers.update(answer)) throw new NotFoundError('Réponse introuvable');
      return answer;
    },
    remove(id: string): void {
      if (!answers.delete(id)) throw new NotFoundError('Réponse introuvable');
    },
  };
}

export type DebriefsService = ReturnType<typeof createDebriefsService>;
export type ContactsService = ReturnType<typeof createContactsService>;
export type AnswersService = ReturnType<typeof createAnswersService>;
