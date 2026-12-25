import type { Application, Contact } from './schema';
import { normalizeText } from './text';

/** Reliés à la candidature, ou connus dans la même entreprise. */
export function contactsAt(application: Pick<Application, 'id' | 'company'>, contacts: readonly Contact[]): Contact[] {
  const company = normalizeText(application.company);
  return contacts.filter((c) => c.applicationIds.includes(application.id) || (company !== '' && normalizeText(c.company) === company));
}

/** Nouvelles à prendre aujourd'hui, les plus anciennes d'abord. */
export function dueContacts(contacts: readonly Contact[], today: string): Contact[] {
  return contacts
    .filter((c) => c.nextContactAt !== null && c.nextContactAt <= today)
    .sort((a, b) => a.nextContactAt!.localeCompare(b.nextContactAt!));
}
