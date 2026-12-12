import { describe, expect, it } from 'vitest';
import { makeEvent } from '../../test/fixtures';
import { buildCalendar } from './calendar';

const NOW = new Date(Date.UTC(2026, 11, 9, 10, 30));

describe('buildCalendar', () => {
  it('produit un événement d’une heure à l’heure locale indiquée', () => {
    const event = makeEvent({ id: 'e1', applicationId: 'a1', type: 'interview', title: 'Entretien technique', date: '2026-12-11T14:00' });
    const ics = buildCalendar([{ event, company: 'Ondine Eau', position: 'Stage Data', url: 'https://ondine.example/1' }], NOW);
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('UID:e1@r-tracker\r\n');
    expect(ics).toContain('DTSTAMP:20261209T103000Z\r\n');
    expect(ics).toContain('DTSTART:20261211T140000\r\nDTEND:20261211T150000\r\n');
    expect(ics).toContain('SUMMARY:Entretien technique · Ondine Eau\r\n');
    expect(ics).toContain('URL:https://ondine.example/1\r\n');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('gère la journée entière, le passage à minuit et les caractères spéciaux', () => {
    const allDay = makeEvent({ applicationId: 'a', type: 'call', title: 'Appel', date: '2026-12-31' });
    const late = makeEvent({ applicationId: 'a', type: 'interview', title: 'Visio; tard, vraiment', date: '2026-12-31T23:30', description: 'Ligne 1\nLigne 2' });
    const ics = buildCalendar([{ event: allDay, company: 'A' }, { event: late, company: 'B' }], NOW);
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101');
    expect(ics).toContain('DTSTART:20261231T233000\r\nDTEND:20270101T003000');
    expect(ics).toContain('SUMMARY:Visio\\; tard\\, vraiment · B');
    expect(ics).toContain('DESCRIPTION:Ligne 1\\nLigne 2');
  });

  it('un retour chariot isolé ou un identifiant importé n’ajoutent pas de ligne', () => {
    const event = makeEvent({ id: 'e1\r\nATTENDEE:x', applicationId: 'a', type: 'interview', title: 'A\rBEGIN:VALARM', date: '2026-12-11T09:00' });
    const ics = buildCalendar([{ event, company: 'X' }], NOW);
    expect(ics).not.toMatch(/\r\n(ATTENDEE|BEGIN:VALARM)/);
    expect(ics).toContain('SUMMARY:A\\nBEGIN:VALARM · X');
  });

  it('replie les lignes trop longues sans couper un caractère', () => {
    const event = makeEvent({ applicationId: 'a', type: 'interview', title: 'é'.repeat(80), date: '2026-12-11T09:00' });
    const lines = buildCalendar([{ event, company: 'X' }], NOW).split('\r\n');
    expect(lines.every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(lines.some((l) => l.startsWith(' é'))).toBe(true);
  });
});
