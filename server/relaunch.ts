import { spawn, type SpawnOptions } from 'node:child_process';
import { BACKGROUND_FLAG } from './autostart';
import { windowsProgram } from './windows';

export interface Relaunch {
  command: string;
  args: string[];
  options: SpawnOptions;
}

/**
 * Commande qui relance l'exécutable après une mise à jour, une fois l'ancienne instance arrêtée. L'onglet ouvert
 * se recharge de lui-même : pas de nouvel onglet. Sous Windows, l'application lancée d'un double-clic retrouve
 * sa fenêtre : « start » lui ouvre une nouvelle console, où elle écrit comme au premier lancement.
 */
export function relaunchCommand(
  execPath: string,
  background: boolean,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): Relaunch {
  const quiet: SpawnOptions = { detached: true, stdio: 'ignore', windowsHide: true };
  if (background) {
    // STAGE_DETACHED : sans quoi l'exécutable se relancerait encore une fois pour cacher sa fenêtre (voir index.ts).
    return { command: execPath, args: [BACKGROUND_FLAG], options: { ...quiet, env: { ...env, STAGE_DETACHED: '1' } } };
  }
  if (platform === 'win32') {
    // /s : cmd retire les guillemets extérieurs et garde le reste tel quel, chemin avec espaces compris.
    // Un titre de fenêtre est obligatoire : avec « start "" », Node s'arrête au démarrage (titre de console vide).
    return {
      command: windowsProgram('System32\\cmd.exe', env),
      args: ['/d', '/s', '/c', `"start "R-Tracker" "${execPath}" --no-open"`],
      options: { ...quiet, windowsVerbatimArguments: true },
    };
  }
  return { command: execPath, args: ['--no-open'], options: quiet };
}

export function relaunch(execPath: string, background: boolean): void {
  const { command, args, options } = relaunchCommand(execPath, background);
  try {
    spawn(command, args, options).unref();
  } catch {
    console.error(`  Relancez R-Tracker : ${execPath}`);
  }
}
