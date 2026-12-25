import { toast } from 'sonner';
import { todayISO } from '@shared/dates';
import type { Contact } from '@shared/schema';
import { t } from '@/lib/i18n';
import { useSaveContact } from '@/lib/queries';

/** Nouvelles prises aujourd'hui : le rappel disparaît. */
export function useCaughtUp() {
  const save = useSaveContact();
  return ({ id, createdAt: _createdAt, ...contact }: Contact) =>
    save.mutate({ id, input: { ...contact, lastContactAt: todayISO(), nextContactAt: null } }, { onSuccess: () => toast.success(t('Échange noté avec {0}', contact.name)) });
}
