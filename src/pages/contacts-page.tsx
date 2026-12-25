import { Check, Download, Mail, Phone, Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { dueContacts } from '@shared/contacts';
import { todayISO } from '@shared/dates';
import type { Contact } from '@shared/schema';
import { matchesSearch, normalizeText } from '@shared/text';
import { ContactDialog } from '@/components/contacts/contact-form';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { EmptyState, PageHeader, PageLoader } from '@/components/ui/misc';
import { useCaughtUp } from '@/hooks/use-caught-up';
import { cn } from '@/lib/cn';
import { formatRelative, pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useApplications, useContacts, useImportContacts } from '@/lib/queries';

const NEW = 'new';
const NO_CONTACTS: readonly Contact[] = [];

function ContactRow({ contact, due, onOpen }: { contact: Contact; due: boolean; onOpen: () => void }) {
  const caughtUp = useCaughtUp();
  const when = contact.nextContactAt
    ? t('Nouvelles à prendre {0}', formatRelative(contact.nextContactAt))
    : contact.lastContactAt && t('Dernier échange {0}', formatRelative(contact.lastContactAt));
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm font-medium text-fg">{contact.name}</span>
        <span className="block truncate text-xs text-muted">{[contact.role, contact.company].filter(Boolean).join(' · ') || t('Entreprise non précisée')}</span>
        <span className="mt-0.5 block text-xs text-muted">
          {when && <span className={cn(due && 'font-medium text-amber-700 dark:text-amber-300')}>{when}</span>}
          {when && contact.applicationIds.length > 0 && ' · '}
          {contact.applicationIds.length > 0 && pluralize(contact.applicationIds.length, 'candidature liée', 'candidatures liées')}
        </span>
      </button>
      {due && <Button size="sm" onClick={() => caughtUp(contact)} title={t('Noter un échange aujourd’hui')}><Check /> {t('Fait')}</Button>}
      {contact.phone && <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} className={buttonClasses('ghost', 'icon-sm', 'hidden sm:inline-flex')} title={contact.phone} aria-label={t('Appeler {0}', contact.name)}><Phone /></a>}
      {contact.email && <a href={`mailto:${contact.email}`} className={buttonClasses('ghost', 'icon-sm')} title={contact.email} aria-label={t('Écrire à {0}', contact.name)}><Mail /></a>}
    </li>
  );
}

export function ContactsPage() {
  const { data: contacts = NO_CONTACTS, isLoading } = useContacts();
  const { data: apps = [] } = useApplications();
  const importContacts = useImportContacts();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');

  const selected = params.get('contact');
  const open = (id: string | null) => setParams((p) => {
    const next = new URLSearchParams(p);
    if (id === null) next.delete('contact');
    else next.set('contact', id);
    return next;
  });
  const shown = selected === NEW ? null : contacts.find((c) => c.id === selected);

  const due = dueContacts(contacts, todayISO());
  const matching = [...due, ...contacts.filter((c) => !due.includes(c))]
    .filter((c) => matchesSearch([c.name, c.role, c.company, c.email, c.notes], query));
  const known = new Set(contacts.map((c) => `${normalizeText(c.name)}|${normalizeText(c.company)}`));
  const importable = new Set(apps.filter((a) => a.contactName).map((a) => `${normalizeText(a.contactName)}|${normalizeText(a.company)}`).filter((key) => !known.has(key))).size;

  if (isLoading) return <PageLoader />;

  const onImport = () => importContacts.mutate(undefined, { onSuccess: ({ created }) => toast.success(pluralize(created, 'contact ajouté', 'contacts ajoutés')) });
  const importButton = importable > 0 && (
    <Button onClick={onImport} disabled={importContacts.isPending}><Download /> {t('Reprendre ceux de mes candidatures ({0})', importable)}</Button>
  );
  const newButton = <Button variant="primary" onClick={() => open(NEW)}><Plus /> {t('Nouveau contact')}</Button>;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8">
      <PageHeader title={t('Contacts')} actions={contacts.length > 0 && <>{importButton}{newButton}</>} />
      {contacts.length === 0 ? (
        <EmptyState
          icon={<Users />} title={t('Aucun contact pour l’instant')}
          description={t('Recruteurs, anciens collègues, rencontres de salon : R-Tracker vous rappelle qui vous connaissez dans chaque entreprise.')}
          action={<>{newButton}{importButton}</>}
        />
      ) : (
        <>
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Nom, entreprise, fonction…')} aria-label={t('Chercher un contact')} className="mb-4" />
          <Card>
            {matching.length === 0
              ? <p className="px-5 py-8 text-center text-sm text-muted">{t('Aucun résultat')}</p>
              : <ul className="divide-y divide-line">{matching.map((c) => <ContactRow key={c.id} contact={c} due={due.includes(c)} onOpen={() => open(c.id)} />)}</ul>}
          </Card>
        </>
      )}
      <ContactDialog contact={shown} onClose={() => open(null)} />
    </div>
  );
}
