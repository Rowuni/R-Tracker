import { describe, expect, it } from 'vitest';
import { BACKGROUND_FLAG } from './autostart';
import { relaunchCommand } from './relaunch';

describe('relance après une mise à jour', () => {
  const env = { SystemRoot: 'C:\\Windows', PORT: '18742' };

  it('rouvre une fenêtre sous Windows, chemin avec espaces compris, sans nouvel onglet', () => {
    const { command, args, options } = relaunchCommand('C:\\Users\\Jean Dupont\\Téléchargements\\r-tracker.exe', false, 'win32', env);
    expect(command).toBe('C:\\Windows\\System32\\cmd.exe');
    expect(args).toEqual(['/d', '/s', '/c', '"start "R-Tracker" "C:\\Users\\Jean Dupont\\Téléchargements\\r-tracker.exe" --no-open"']);
    expect(options).toMatchObject({ detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true });
  });

  it('reste sans fenêtre si elle avait été lancée à l’ouverture de session', () => {
    const { command, args, options } = relaunchCommand('C:\\Apps\\r-tracker.exe', true, 'win32', env);
    expect(command).toBe('C:\\Apps\\r-tracker.exe');
    expect(args).toEqual([BACKGROUND_FLAG]);
    expect(options.env).toEqual({ ...env, STAGE_DETACHED: '1' });
  });

  it('relance directement l’exécutable sous macOS et Linux', () => {
    expect(relaunchCommand('/opt/r-tracker', false, 'linux', env)).toMatchObject({ command: '/opt/r-tracker', args: ['--no-open'], options: { detached: true } });
    expect(relaunchCommand('/opt/r-tracker', true, 'darwin', env).args).toEqual([BACKGROUND_FLAG]);
  });
});
