import { describe, expect, it } from 'vitest';
import { contactsAt, dueContacts } from './contacts';
import type { Contact } from './schema';

const contact = (id: string, fields: Partial<Contact> = {}): Contact => ({
  id, name: id, role: '', company: '', email: '', phone: '', link: '', notes: '', lastContactAt: null, nextContactAt: null, applicationIds: [], createdAt: '', ...fields,
});

describe('contacts', () => {
  it('retrouve qui l’on connaît : par lien ou par entreprise', () => {
    const people = [contact('lié', { applicationIds: ['a1'] }), contact('collègue', { company: 'ÉNERGIE Solène' }), contact('sans entreprise'), contact('ailleurs', { company: 'Autre' })];
    expect(contactsAt({ id: 'a1', company: 'Energie Solène' }, people).map((c) => c.id)).toEqual(['lié', 'collègue']);
    expect(contactsAt({ id: 'a2', company: '…' }, people)).toEqual([]);
  });

  it('liste les nouvelles à prendre jusqu’à aujourd’hui', () => {
    const people = [contact('demain', { nextContactAt: '2026-03-11' }), contact('jour', { nextContactAt: '2026-03-10' }), contact('retard', { nextContactAt: '2026-03-01' }), contact('jamais')];
    expect(dueContacts(people, '2026-03-10').map((c) => c.id)).toEqual(['retard', 'jour']);
  });
});
