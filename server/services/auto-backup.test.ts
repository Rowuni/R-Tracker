import { existsSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../db';
import { createServices } from '.';
import { createAutoBackup } from './auto-backup';

let dir: string;
let now: Date;

function setup(defaultDir: string | null = dir, device = 'aaaaaa', name = 'PC-A') {
  const services = createServices({ db: openDatabase(':memory:'), now: () => now });
  services.settings.setLocal('sync', { device, base: null, seen: null });
  const auto = createAutoBackup({ backup: services.backup, settings: services.settings, defaultDir, now: () => now, deviceName: () => name });
  return { services, auto };
}

const companies = (services: ReturnType<typeof setup>['services']) => services.applications.list().map((a) => a.company).sort();

const backups = () => readdirSync(dir).filter((name) => name.startsWith('r-tracker-')).sort();

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'r-tracker-auto-'));
  now = new Date(2026, 11, 9, 10, 0);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('sauvegardes automatiques', () => {
  it('ne sauvegarde pas une application vide', () => {
    const { auto } = setup();
    expect(auto.run()).toBeNull();
    expect(backups()).toEqual([]);
  });

  it('sauvegarde aussi des contacts ou des réponses sans candidature', () => {
    const { services, auto } = setup();
    services.answers.create({ label: 'Lien', text: 'https://exemple.example' });
    expect(auto.run()?.applications).toBe(0);
    expect(auto.run()).toBeNull();
  });

  it('écrit une copie par jour, seulement quand les données changent', () => {
    const { services, auto } = setup();
    services.applications.create({ company: 'Alpha' });
    expect(auto.run()?.name).toBe('r-tracker-2026-12-09.aaaaaa.json');
    expect(auto.run()).toBeNull();

    services.applications.create({ company: 'Bêta' });
    now = new Date(2026, 11, 9, 15, 0);
    expect(auto.run()?.applications).toBe(2);
    expect(backups()).toEqual(['r-tracker-2026-12-09.aaaaaa.json']);

    now = new Date(2026, 11, 10, 9, 0);
    expect(auto.run()).toBeNull();
    services.applications.create({ company: 'Gamma' });
    auto.run();
    expect(backups()).toEqual(['r-tracker-2026-12-09.aaaaaa.json', 'r-tracker-2026-12-10.aaaaaa.json']);
  });

  it('ne garde que les plus récentes, sans toucher aux autres fichiers du dossier', () => {
    const { services, auto } = setup();
    writeFileSync(join(dir, 'mes-notes.json'), '{}');
    auto.configure({ keep: 2 });
    for (let day = 1; day <= 4; day++) {
      now = new Date(2026, 11, day, 10, 0);
      services.applications.create({ company: `Entreprise ${day}` });
      auto.run();
    }
    expect(backups()).toEqual(['r-tracker-2026-12-03.aaaaaa.json', 'r-tracker-2026-12-04.aaaaaa.json']);
    expect(existsSync(join(dir, 'mes-notes.json'))).toBe(true);
  });

  it('fait une copie de sécurité datée avant une restauration, et restaure une copie du dossier', () => {
    const { services, auto } = setup();
    services.applications.create({ company: 'Alpha' });
    auto.run();
    services.applications.create({ company: 'Bêta' });
    now = new Date(2026, 11, 9, 16, 45);

    const result = auto.restoreFile('r-tracker-2026-12-09.aaaaaa.json');
    expect(result.applications).toBe(1);
    expect(services.applications.list().map((a) => a.company)).toEqual(['Alpha']);
    expect(backups()).toContain('r-tracker-2026-12-09_16-45.aaaaaa.json');
    expect(auto.status().files.find((f) => f.name.endsWith('16-45.aaaaaa.json'))?.applications).toBe(2);
  });

  it('refuse un nom de fichier hors du dossier', () => {
    const { auto } = setup();
    expect(() => auto.restoreFile('../r-tracker-2026-12-09.json')).toThrow('Sauvegarde introuvable');
    expect(() => auto.restoreFile('autre.json')).toThrow('Sauvegarde introuvable');
  });

  it('respecte la désactivation, mais garde le bouton « Sauvegarder maintenant »', () => {
    const { services, auto } = setup();
    services.applications.create({ company: 'Alpha' });
    auto.configure({ enabled: false });
    expect(auto.run()).toBeNull();
    expect(auto.snapshot()).toBeNull();
    expect(auto.saveNow().unchanged).toBe(false);
    expect(auto.saveNow().unchanged).toBe(true);
    expect(backups()).toHaveLength(1);
  });

  it('accepte un dossier choisi, à condition d’un chemin complet', () => {
    const { services, auto } = setup(null);
    expect(auto.status().folder).toBeNull();
    expect(() => auto.saveNow()).toThrow('Choisissez d’abord un dossier de sauvegarde.');
    expect(() => auto.configure({ dir: 'relatif/dossier' })).toThrow('Indiquez le chemin complet du dossier.');

    services.applications.create({ company: 'Alpha' });
    const chosen = join(dir, 'OneDrive', 'R-Tracker');
    const status = auto.configure({ dir: chosen });
    expect(status.folder).toBe(chosen);
    expect(status.files).toHaveLength(1);
  });

  it('ne sauvegarde pas les données d’exemple', () => {
    const { services, auto } = setup();
    services.applications.create({ company: 'Alpha' });
    services.settings.setSampleData(true);
    expect(auto.run()).toBeNull();
    expect(() => auto.saveNow()).toThrow('Les données d’exemple ne sont pas sauvegardées.');
  });

  it('signale un dossier devenu inaccessible sans interrompre l’application', () => {
    const blocker = join(dir, 'fichier');
    writeFileSync(blocker, '');
    const { services, auto } = setup(join(blocker, 'sous-dossier'));
    services.applications.create({ company: 'Alpha' });
    expect(auto.run()).toBeNull();
    expect(auto.status().lastError).not.toBeNull();
  });
});

describe('copies de cet ordinateur', () => {
  it('ne liste que ses propres copies : celles de l’autre ordinateur et les fichiers étrangers restent', () => {
    const a = setup();
    const b = setup(dir, 'bbbbbb', 'PC-B');
    b.services.applications.create({ company: 'Bêta' });
    b.auto.run();
    a.services.applications.create({ company: 'Alpha' });
    a.auto.run();
    writeFileSync(join(dir, 'mes-notes.json'), '{}');
    writeFileSync(join(dir, 'r-tracker-2026-12-01_10-00.json'), '{}');

    expect(a.auto.ownFiles().sort()).toEqual([join(dir, 'r-tracker-2026-12-01_10-00.json'), join(dir, 'r-tracker-2026-12-09.aaaaaa.json')]);
  });

  it('ne liste rien quand le dossier est introuvable ou absent', () => {
    expect(setup(null).auto.ownFiles()).toEqual([]);
    expect(setup(join(dir, 'absent')).auto.ownFiles()).toEqual([]);
  });
});

describe('synchronisation entre deux ordinateurs', () => {
  it('chaque ordinateur élague ses propres copies sans toucher à celles de l’autre', () => {
    const a = setup();
    const b = setup(dir, 'bbbbbb', 'PC-B');
    b.services.applications.create({ company: 'Bêta' });
    b.auto.run();
    a.auto.configure({ keep: 1 });
    for (let day = 10; day <= 12; day++) {
      now = new Date(2026, 11, day, 10, 0);
      a.services.applications.create({ company: `Entreprise ${day}` });
      a.auto.run();
    }
    expect(backups()).toEqual(['r-tracker-2026-12-09.bbbbbb.json', 'r-tracker-2026-12-12.aaaaaa.json']);
    expect(a.auto.status().files.map((f) => f.device)).toEqual([null, 'PC-B']);
  });

  it('un ordinateur resté inchangé ne recopie pas ses anciennes données après celles de l’autre', () => {
    const a = setup();
    const b = setup(dir, 'bbbbbb', 'PC-B');
    a.services.applications.create({ company: 'Alpha' });
    a.auto.run();
    now = new Date(2026, 11, 9, 11, 0);
    b.auto.restoreFile('r-tracker-2026-12-09.aaaaaa.json');
    b.services.applications.create({ company: 'Bêta' });
    b.auto.run();
    expect(a.auto.run()).toBeNull();
    expect(b.auto.offer()).toBeNull();
    expect(a.auto.offer()?.device).toBe('PC-B');
  });

  it('propose les données plus récentes de l’autre ordinateur, dans les deux sens, sans les reproposer', () => {
    const a = setup();
    const b = setup(dir, 'bbbbbb', 'PC-B');
    a.services.applications.create({ company: 'Alpha' });
    a.auto.run();

    now = new Date(2026, 11, 9, 18, 0);
    const offer = b.auto.offer();
    expect(offer).toMatchObject({ name: 'r-tracker-2026-12-09.aaaaaa.json', device: 'PC-A', applications: 1, conflict: false });
    b.auto.restoreFile(offer?.name ?? '');
    expect(companies(b.services)).toEqual(['Alpha']);
    expect(b.auto.offer()).toBeNull();

    b.services.applications.create({ company: 'Bêta' });
    b.auto.run();
    expect(a.auto.offer()).toMatchObject({ device: 'PC-B', applications: 2, conflict: false });
    a.auto.restoreFile(a.auto.offer()?.name ?? '');
    expect(companies(a.services)).toEqual(['Alpha', 'Bêta']);

    now = new Date(2026, 11, 9, 19, 0);
    a.auto.run();
    b.auto.run();
    expect(a.auto.offer()).toBeNull();
    expect(b.auto.offer()).toBeNull();
  });

  it('signale un conflit quand les données ont aussi changé ici', () => {
    const a = setup();
    const b = setup(dir, 'bbbbbb', 'PC-B');
    b.services.applications.create({ company: 'Bêta' });
    a.services.applications.create({ company: 'Alpha' });
    a.auto.run();
    expect(b.auto.offer()?.conflict).toBe(true);

    b.auto.restoreFile('r-tracker-2026-12-09.aaaaaa.json');
    now = new Date(2026, 11, 9, 11, 0);
    a.services.applications.create({ company: 'Gamma' });
    a.auto.run();
    expect(b.auto.offer()?.conflict).toBe(false);
    b.services.applications.create({ company: 'Delta' });
    expect(b.auto.offer()?.conflict).toBe(true);
  });

  it('une copie écartée n’est plus proposée, une plus récente l’est', () => {
    const a = setup();
    const b = setup(dir, 'bbbbbb', 'PC-B');
    a.services.applications.create({ company: 'Alpha' });
    a.auto.run();
    b.auto.dismiss(b.auto.offer()?.name ?? '');
    expect(b.auto.offer()).toBeNull();

    now = new Date(2026, 11, 9, 12, 0);
    a.services.applications.create({ company: 'Gamma' });
    a.auto.run();
    expect(b.auto.offer()?.applications).toBe(2);
    expect(() => b.auto.dismiss('r-tracker-2026-01-01.aaaaaa.json')).toThrow('Sauvegarde introuvable');
  });

  it('ne propose ni ses propres copies, ni les copies de sécurité, ni rien quand la sauvegarde est coupée', () => {
    const a = setup();
    const b = setup(dir, 'bbbbbb', 'PC-B');
    a.services.applications.create({ company: 'Alpha' });
    a.auto.run();
    expect(a.auto.offer()).toBeNull();

    now = new Date(2026, 11, 9, 15, 30);
    a.services.applications.create({ company: 'Gamma' });
    a.auto.snapshot();
    expect(b.auto.offer()?.applications).toBe(1);
    b.auto.configure({ enabled: false });
    expect(b.auto.offer()).toBeNull();
  });

  it('ne propose pas, comme un conflit, la copie d’un ordinateur qui a seulement repris les données d’ici', () => {
    const a = setup();
    const b = setup(dir, 'bbbbbb', 'PC-B');
    a.services.applications.create({ company: 'Alpha' });
    a.auto.run();
    now = new Date(2026, 11, 9, 10, 30);
    b.auto.restoreFile('r-tracker-2026-12-09.aaaaaa.json');
    b.auto.run();
    expect(backups()).toContain('r-tracker-2026-12-09.bbbbbb.json');

    now = new Date(2026, 11, 9, 11, 0);
    a.services.applications.create({ company: 'Gamma' });
    expect(a.auto.offer()).toBeNull();
  });

  it('retient séparément les copies écartées de chaque ordinateur : une horloge en avance ne cache pas les autres', () => {
    const a = setup();
    const b = setup(dir, 'bbbbbb', 'PC-B');
    const c = setup(dir, 'cccccc', 'PC-C');
    now = new Date(2026, 11, 9, 20, 0);
    b.services.applications.create({ company: 'Bêta' });
    b.auto.run();
    now = new Date(2026, 11, 9, 10, 15);
    a.auto.dismiss(a.auto.offer()?.name ?? '');
    expect(a.auto.offer()).toBeNull();

    now = new Date(2026, 11, 9, 10, 30);
    c.services.applications.create({ company: 'Gamma' });
    c.auto.run();
    expect(a.auto.offer()?.device).toBe('PC-C');
  });

  it('écarte la version vue, pas celle réécrite entre-temps par l’autre ordinateur', () => {
    const a = setup();
    const b = setup(dir, 'bbbbbb', 'PC-B');
    a.services.applications.create({ company: 'Alpha' });
    a.auto.run();
    const seen = b.auto.offer();

    now = new Date(2026, 11, 9, 10, 30);
    a.services.applications.create({ company: 'Gamma' });
    a.auto.run();
    b.auto.dismiss(seen?.name ?? '', seen?.savedAt);
    expect(b.auto.offer()?.applications).toBe(2);
  });

  it('ignore une copie à la date invalide ou dans le futur, et nettoie le nom de l’ordinateur', () => {
    const a = setup();
    a.services.applications.create({ company: 'Alpha' });
    const forge = (exportedAt: string, name = 'PC-X') =>
      writeFileSync(join(dir, 'r-tracker-2026-12-09.cccccc.json'), JSON.stringify({
        ...a.services.backup.export(), exportedAt, device: { id: 'cccccc', name, basedOn: null },
      }));
    const b = setup(dir, 'bbbbbb', 'PC-B');

    forge('zzzz');
    expect(b.auto.offer()).toBeNull();
    forge('2099-01-01T00:00:00.000Z');
    expect(b.auto.offer()).toBeNull();

    forge(new Date(2026, 11, 9, 9, 0).toISOString(), `‮PC\u0000-X${'x'.repeat(200)}`);
    const device = b.auto.offer()?.device ?? '';
    expect(device.startsWith('PC-X')).toBe(true);
    expect(device.length).toBeLessThanOrEqual(64);
  });

  it('garde toujours la dernière copie du jour, même avec une seule copie conservée', () => {
    const { services, auto } = setup();
    auto.configure({ keep: 1 });
    services.applications.create({ company: 'Alpha' });
    auto.run();
    // Classement par date de fichier, insensible à un léger recul de l'horloge.
    const morning = new Date(Date.now() - 60_000);
    utimesSync(join(dir, 'r-tracker-2026-12-09.aaaaaa.json'), morning, morning);
    now = new Date(2026, 11, 9, 15, 30);
    services.applications.create({ company: 'Bêta' });
    auto.snapshot();
    expect(backups()).toEqual(['r-tracker-2026-12-09.aaaaaa.json', 'r-tracker-2026-12-09_15-30.aaaaaa.json']);
  });

  it('ne compte pas la recherche ouverte comme un changement des données', () => {
    const { services, auto } = setup();
    services.applications.create({ company: 'Alpha' });
    const first = services.searches.state().active;
    const { active: second } = services.searches.create({ name: 'Alternance', copyProfile: false });
    auto.run();
    services.searches.activate(first);
    expect(auto.run()).toBeNull();
    services.searches.activate(second);
    expect(auto.run()).toBeNull();
  });

  it('ne lit pas une copie trop volumineuse', () => {
    const services = createServices({ db: openDatabase(':memory:'), now: () => now });
    services.settings.setLocal('sync', { device: 'bbbbbb', base: null, seen: null });
    const auto = createAutoBackup({ backup: services.backup, settings: services.settings, defaultDir: dir, now: () => now, maxFileBytes: 100 });
    writeFileSync(join(dir, 'r-tracker-2026-12-09.cccccc.json'), JSON.stringify({ applications: [], padding: 'x'.repeat(200) }));
    expect(auto.status().files[0]?.applications).toBeNull();
    expect(() => auto.restoreFile('r-tracker-2026-12-09.cccccc.json')).toThrow('Sauvegarde introuvable');
  });
});

describe('dossier sur le réseau', () => {
  const network = () => {
    const services = createServices({ db: openDatabase(':memory:'), now: () => now });
    return createAutoBackup({ backup: services.backup, settings: services.settings, defaultDir: dir, now: () => now, isNetwork: (path) => path.endsWith('nas') });
  };

  it('demande une confirmation avant d’y écrire quoi que ce soit', () => {
    const auto = network();
    const nas = join(dir, 'nas');
    expect(() => auto.configure({ dir: nas })).toThrow(expect.objectContaining({ status: 428 }));
    expect(existsSync(nas)).toBe(false);
    expect(auto.status().folder).toBe(dir);
  });

  it('l’accepte une fois confirmé, et ne redemande pas pour les autres réglages', () => {
    const auto = network();
    const nas = join(dir, 'nas');
    expect(auto.configure({ dir: nas, allowNetwork: true }).folder).toBe(nas);
    expect(auto.configure({ keep: 3 }).keep).toBe(3);
    expect(auto.configure({ dir: nas }).folder).toBe(nas);
    expect(auto.status()).not.toHaveProperty('allowNetwork');
  });
});
