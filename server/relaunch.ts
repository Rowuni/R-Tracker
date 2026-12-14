import { spawn, type SpawnOptions } from 'node:child_process';
import { BACKGROUND_FLAG } from './autostart';
import { windowsProgram } from './windows';

export interface Relaunch {
  command: string;
  args: string[];
  options: SpawnOptions;
}

/** Sous Windows, « start » rouvre une console. */
export function relaunchCommand(
  execPath: string,
  background: boolean,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): Relaunch {
  const quiet: SpawnOptions = { detached: true, stdio: 'ignore', windowsHide: true };
  if (background) {
    // STAGE_DETACHED évite une seconde relance sans fenêtre.
    return { command: execPath, args: [BACKGROUND_FLAG], options: { ...quiet, env: { ...env, STAGE_DETACHED: '1' } } };
  }
  if (platform === 'win32') {
    // /s : cmd garde le reste tel quel, espaces compris.
    // Titre obligatoire : avec « start "" », Node s'arrête au démarrage.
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
