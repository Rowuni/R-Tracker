import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { isValidISODate } from '@shared/dates';
import { contactInputSchema, type Contact, type ContactData } from '@shared/schema';
import { offerTitle } from '@shared/text';
import { useDiscard } from '@/hooks/use-discard';
import { t } from '@/lib/i18n';
import { useApplications, useDeleteContact, useSaveContact } from '@/lib/queries';
import { Button } from '../ui/button';
import { useConfirm } from '../ui/confirm';
import { DateInput } from '../ui/date-input';
import { Modal } from '../ui/dialog';
import { Field, Input, Select, Textarea } from '../ui/field';

const EMPTY: ContactData = {
  name: '', role: '', company: '', email: '', phone: '', link: '', notes: '', lastContactAt: null, nextContactAt: null, applicationIds: [],
};

type Errors = Partial<Record<keyof ContactData, string>>;

function validate(draft: ContactData): Errors {
  const parsed = contactInputSchema.safeParse(draft);
  if (parsed.success) return {};
  return Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]));
}

function LinkedApplications({ ids, onChange }: { ids: readonly string[]; onChange: (ids: string[]) => void }) {
  const { data: apps = [] } = useApplications();
  const linked = apps.filter((a) => ids.includes(a.id));
  return (
    <Field label={t('Candidatures liées')} htmlFor="contact-applications" className="sm:col-span-2">
      {linked.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {linked.map((a) => (
            <li key={a.id} className="inline-flex max-w-full items-center gap-1 rounded-lg bg-subtle py-1 pr-1 pl-2.5 text-sm text-fg">
              <span className="truncate">{offerTitle(a)}</span>
              <button type="button" onClick={() => onChange(ids.filter((id) => id !== a.id))} aria-label={t('Délier {0}', offerTitle(a))} className="rounded p-1 text-muted hover:text-fg">
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Select id="contact-applications" value="" onChange={(e) => onChange([...ids, e.target.value])}>
        <option value="">{t('Relier une candidature…')}</option>
        {apps.filter((a) => !ids.includes(a.id)).map((a) => <option key={a.id} value={a.id}>{offerTitle(a)}</option>)}
      </Select>
    </Field>
  );
}

function ContactForm({ contact, onChange, onClose }: { contact: Contact | null; onChange: () => void; onClose: () => void }) {
  const save = useSaveContact();
  const remove = useDeleteContact();
  const confirm = useConfirm();
  const [draft, setDraft] = useState<ContactData>(() => {
    if (!contact) return EMPTY;
    const { id: _id, createdAt: _createdAt, ...data } = contact;
    return data;
  });
  const [errors, setErrors] = useState<Errors>({});
  const set = (patch: Partial<ContactData>) => {
    setDraft((d) => ({ ...d, ...patch }));
    onChange();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validate(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    save.mutate({ id: contact?.id, input: draft }, {
      onSuccess: ({ name }) => {
        toast.success(contact ? t('Contact enregistré') : t('{0} ajouté(e)', name));
        onClose();
      },
    });
  };

  const onDelete = async () => {
    if (!contact) return;
    const ok = await confirm({ title: t('Supprimer {0} ?', contact.name), description: t('Ses candidatures liées sont conservées.'), confirmLabel: t('Supprimer'), danger: true });
    if (ok) remove.mutate(contact.id, { onSuccess: onClose });
  };

  const input = (key: 'name' | 'role' | 'company' | 'email' | 'phone' | 'link', label: string, props: { type?: string; autoFocus?: boolean; placeholder?: string } = {}) => (
    <Field label={label} htmlFor={`contact-${key}`} error={errors[key]}>
      <Input id={`contact-${key}`} value={draft[key]} invalid={errors[key] !== undefined} autoComplete="off" onChange={(e) => set({ [key]: e.target.value })} {...props} />
    </Field>
  );
  const date = (key: 'lastContactAt' | 'nextContactAt', label: string) => (
    <Field label={label} htmlFor={`contact-${key}`} error={errors[key]}>
      <DateInput id={`contact-${key}`} value={draft[key] ?? ''} invalid={draft[key] !== null && !isValidISODate(draft[key])} onChange={(v) => set({ [key]: v === '' ? null : v })} />
    </Field>
  );

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      {input('name', t('Nom'), { autoFocus: contact === null })}
      {input('role', t('Fonction'))}
      {input('company', t('Entreprise'))}
      {input('email', t('E-mail'), { type: 'email' })}
      {input('phone', t('Téléphone'), { type: 'tel' })}
      {input('link', t('Lien (LinkedIn, site…)'), { type: 'url', placeholder: 'https://' })}
      {date('lastContactAt', t('Dernier échange'))}
      {date('nextContactAt', t('Prendre des nouvelles le'))}
      <LinkedApplications ids={draft.applicationIds} onChange={(applicationIds) => set({ applicationIds })} />
      <Field label={t('Notes')} htmlFor="contact-notes" className="sm:col-span-2" error={errors.notes}>
        <Textarea id="contact-notes" value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
      <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
        {contact && <Button variant="ghost" className="mr-auto hover:text-rose-600" onClick={() => void onDelete()}>{t('Supprimer')}</Button>}
        <Button onClick={onClose}>{t('Annuler')}</Button>
        <Button type="submit" variant="primary" disabled={save.isPending}>{t('Enregistrer')}</Button>
      </div>
    </form>
  );
}

/** `undefined` : fermée ; `null` : nouveau contact. */
export function ContactDialog({ contact, onClose }: { contact: Contact | null | undefined; onClose: () => void }) {
  const { markDirty, requestClose, forceClose } = useDiscard(onClose);
  return (
    <Modal open={contact !== undefined} onOpenChange={(open) => { if (!open) void requestClose(); }} title={contact ? contact.name : t('Nouveau contact')} className="max-w-xl">
      {contact !== undefined && <ContactForm key={contact?.id ?? 'new'} contact={contact} onChange={markDirty} onClose={forceClose} />}
    </Modal>
  );
}
