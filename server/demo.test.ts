import { describe, expect, it } from 'vitest';
import { cautionSignals } from '../shared/caution';
import { usualDelay } from '../shared/silence';
import { isProfileReady } from '../shared/profile';
import { backupSchema } from '../shared/schema';
import { DEFAULT_COLUMNS, createPipeline } from '../shared/pipeline';
import { computeReminders } from '../shared/rules';
import { openDatabase } from './db';
import { demoBackup } from './demo';
import { createServices } from './services';

const NOW = new Date(2026, 4, 13, 10, 0);

describe('données de démonstration', () => {
  const backup = demoBackup(NOW);

  it('forment une sauvegarde valide et restaurable', () => {
    expect(() => backupSchema.parse(backup)).not.toThrow();
    const services = createServices({ db: openDatabase(':memory:'), now: () => NOW });
    expect(services.backup.restore(backup).applications).toBe(backup.applications.length);
  });

  it('montrent chaque écran rempli : offres à trier, colonne ajoutée, rappels, profil', () => {
    const pipeline = createPipeline(backup.columns ?? []);
    expect(backup.applications.filter((a) => a.status === pipeline.inbox.id).length).toBeGreaterThan(2);
    expect(pipeline.columns.length).toBeGreaterThan(DEFAULT_COLUMNS.length);
    expect(computeReminders(backup.applications, '2026-05-13', 10, backup.events, pipeline).length).toBeGreaterThan(0);
    expect(backup.profile && isProfileReady(backup.profile)).toBe(true);
    expect(usualDelay(backup.applications, backup.events, pipeline)).not.toBeNull();
    const cautious = backup.applications.filter((a) => cautionSignals(a, backup.applications, backup.events, '2026-05-13', pipeline).length > 0);
    expect(cautious.map((a) => a.company)).toEqual(['Fluvio Transport']);
  });

  it('existent en anglais, avec les mêmes candidatures', () => {
    const english = demoBackup(NOW, 'en');
    expect(() => backupSchema.parse(english)).not.toThrow();
    expect(english.applications.map((a) => a.company)).toEqual(backup.applications.map((a) => a.company));
    expect(english.columns?.map((c) => c.label)).toContain('To sort');
    expect(english.columns?.map((c) => c.label)).toContain('Case study');
    expect(english.settings?.language).toBe('en');
    const texts = english.applications.flatMap((a) => [a.position, a.notes, a.source, a.nextAction, ...a.tags]).join(' ');
    expect(texts).not.toMatch(/Stage |télétravail|Réseau|Recherche IA|Rendre/);
    const notebook = JSON.stringify([english.debriefs, english.contacts, english.answers]);
    expect(notebook).not.toMatch(/Pourquoi|Équipe|Rencontrée|recrutement|Disponib|€\/mois/);
    expect(english.events.map((e) => e.title)).toContain('Technical interview');
    expect(english.events.some((e) => e.title.startsWith('Status: '))).toBe(true);
  });

  it('ne pointent vers aucun vrai site', () => {
    const hosts = backup.applications.filter((a) => a.url).map((a) => new URL(a.url).hostname);
    expect(hosts.every((h) => h.endsWith('.example'))).toBe(true);
  });
});
