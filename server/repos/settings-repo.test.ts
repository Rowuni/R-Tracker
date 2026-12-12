import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../shared/schema';
import { openDatabase } from '../db';
import { createSettingsRepo } from './settings-repo';

describe('réglages', () => {
  it('une valeur invalide ne remet que ce réglage à sa valeur par défaut', () => {
    const db = openDatabase(':memory:');
    const repo = createSettingsRepo(db);
    repo.set({ weeklyGoal: 12, language: 'en' });
    db.prepare('UPDATE settings SET value = ? WHERE key = ?').run('9999', 'weeklyGoal');
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('followUpDays', '{corrompu');
    expect(repo.get()).toEqual({ ...DEFAULT_SETTINGS, language: 'en' });
  });

  it('ignore les réglages locaux, qui ne font pas partie des réglages exportés', () => {
    const repo = createSettingsRepo(openDatabase(':memory:'));
    repo.setLocal('autoBackup', { enabled: true });
    expect(repo.get()).toEqual(DEFAULT_SETTINGS);
  });
});
