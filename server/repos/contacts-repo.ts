import type { Contact } from '../../shared/schema';
import type { Db } from '../db';

interface ContactRow {
  id: string;
  name: string;
  role: string;
  company: string;
  email: string;
  phone: string;
  link: string;
  notes: string;
  last_contact_at: string | null;
  next_contact_at: string | null;
  created_at: string;
}

function toParams(contact: Contact) {
  return {
    id: contact.id,
    name: contact.name,
    role: contact.role,
    company: contact.company,
    email: contact.email,
    phone: contact.phone,
    link: contact.link,
    notes: contact.notes,
    last_contact_at: contact.lastContactAt,
    next_contact_at: contact.nextContactAt,
    created_at: contact.createdAt,
  };
}

/** Communs à toutes les recherches : une personne rencontrée reste un contact. */
export function createContactsRepo(db: Db) {
  const listStmt = db.prepare('SELECT * FROM contacts ORDER BY name COLLATE NOCASE, created_at');
  const linksStmt = db.prepare('SELECT contact_id, application_id FROM contact_applications');
  const insertStmt = db.prepare(`INSERT INTO contacts
    (id, name, role, company, email, phone, link, notes, last_contact_at, next_contact_at, created_at)
    VALUES (:id, :name, :role, :company, :email, :phone, :link, :notes, :last_contact_at, :next_contact_at, :created_at)`);
  const updateStmt = db.prepare(`UPDATE contacts SET name = :name, role = :role, company = :company, email = :email, phone = :phone,
    link = :link, notes = :notes, last_contact_at = :last_contact_at, next_contact_at = :next_contact_at, created_at = :created_at WHERE id = :id`);
  const deleteStmt = db.prepare('DELETE FROM contacts WHERE id = ?');
  const unlinkStmt = db.prepare('DELETE FROM contact_applications WHERE contact_id = ?');
  // Une candidature supprimée entre-temps est ignorée.
  const linkStmt = db.prepare(`INSERT OR IGNORE INTO contact_applications (contact_id, application_id)
    SELECT ?, id FROM applications WHERE id = ?`);

  const link = (contact: Contact) => {
    unlinkStmt.run(contact.id);
    for (const applicationId of contact.applicationIds) linkStmt.run(contact.id, applicationId);
  };

  return {
    list(): Contact[] {
      const links = new Map<string, string[]>();
      for (const { contact_id, application_id } of linksStmt.all() as unknown as { contact_id: string; application_id: string }[]) {
        links.set(contact_id, [...(links.get(contact_id) ?? []), application_id]);
      }
      return (listStmt.all() as unknown as ContactRow[]).map((row) => ({
        id: row.id,
        name: row.name,
        role: row.role,
        company: row.company,
        email: row.email,
        phone: row.phone,
        link: row.link,
        notes: row.notes,
        lastContactAt: row.last_contact_at,
        nextContactAt: row.next_contact_at,
        createdAt: row.created_at,
        applicationIds: links.get(row.id) ?? [],
      }));
    },
    insert(contact: Contact): void {
      insertStmt.run(toParams(contact));
      link(contact);
    },
    update(contact: Contact): void {
      updateStmt.run(toParams(contact));
      link(contact);
    },
    delete: (id: string): boolean => Number(deleteStmt.run(id).changes) > 0,
    deleteAll: (): void => db.exec('DELETE FROM contacts'),
  };
}

export type ContactsRepo = ReturnType<typeof createContactsRepo>;
