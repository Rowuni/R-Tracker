import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { escapeMarkup as xml } from './notify';
import { windowsProgram } from './windows';

/** Argument du lancement à l'ouverture de session : pas de navigateur ni de fenêtre. */
export const BACKGROUND_FLAG = '--background';

const WINDOWS_RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const ENTRY_NAME = 'R-Tracker';
const MAC_LABEL = 'io.github.r-tracker';

export interface AutostartEnv {
  platform: NodeJS.Platform;
  execPath: string;
  home: string;
  env: NodeJS.ProcessEnv;
  /** Commande synchrone (reg.exe sous Windows) : code de sortie et sortie standard. */
  run: (command: string, args: string[]) => { status: number | null; stdout: string };
}

const DEFAULT_ENV: AutostartEnv = {
  platform: process.platform,
  execPath: process.execPath,
  home: homedir(),
  env: process.env,
  run: (command, args) => {
    const result = spawnSync(windowsProgram(`System32\\${command}.exe`), args, { encoding: 'utf8', windowsHide: true });
    return { status: result.status, stdout: result.stdout ?? '' };
  },
};

function macLaunchAgent(execPath: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${MAC_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(execPath)}</string>
    <string>${BACKGROUND_FLAG}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
`;
}

function linuxDesktopEntry(execPath: string): string {
  const quoted = `"${execPath.replace(/(["`$\\])/g, '\\$1')}"`;
  return `[Desktop Entry]
Type=Application
Name=R-Tracker
Comment=Rappels de candidatures
Exec=${quoted} ${BACKGROUND_FLAG}
Terminal=false
X-GNOME-Autostart-enabled=true
`;
}

/**
 * Lancement à l'ouverture de session, pour recevoir les notifications sans y penser : clé Run de Windows,
 * agent de lancement macOS, entrée autostart freedesktop. Réservé à l'exécutable, dont le chemin est stable.
 */
export function createAutostart(available: boolean, over: Partial<AutostartEnv> = {}) {
  const { platform, execPath, home, env, run } = { ...DEFAULT_ENV, ...over };
  const windowsCommand = `"${execPath}" ${BACKGROUND_FLAG}`;
  const file =
    platform === 'darwin' ? join(home, 'Library', 'LaunchAgents', `${MAC_LABEL}.plist`)
    : platform === 'linux' ? join(env.XDG_CONFIG_HOME ?? join(home, '.config'), 'autostart', 'r-tracker.desktop')
    : null;
  const content = platform === 'darwin' ? macLaunchAgent(execPath) : linuxDesktopEntry(execPath);
  const supported = available && (platform === 'win32' || file !== null);

  /**
   * Entrée du registre (Windows), lue une seule fois : reg.exe bloque le serveur le temps de répondre. Une entrée
   * retirée à la main pendant que l'application tourne n'est vue qu'au prochain démarrage.
   */
  let registry: { status: number | null; stdout: string } | null = null;
  const readRegistry = () => (registry ??= run('reg', ['query', WINDOWS_RUN_KEY, '/v', ENTRY_NAME]));

  function enabled(): boolean {
    if (!supported) return false;
    if (platform === 'win32') return readRegistry().status === 0;
    return existsSync(file!);
  }

  function set(on: boolean): void {
    if (!supported) return;
    if (platform === 'win32') {
      const args = on
        ? ['add', WINDOWS_RUN_KEY, '/v', ENTRY_NAME, '/t', 'REG_SZ', '/d', windowsCommand, '/f']
        : ['delete', WINDOWS_RUN_KEY, '/v', ENTRY_NAME, '/f'];
      const { status } = run('reg', args);
      registry = status === 0 ? { status: on ? 0 : 1, stdout: on ? windowsCommand : '' } : null;
      if (status !== 0 && on) throw new Error('reg add a échoué');
      return;
    }
    if (on) {
      mkdirSync(dirname(file!), { recursive: true });
      writeFileSync(file!, content);
    } else {
      rmSync(file!, { force: true });
    }
  }

  return {
    available: supported,
    enabled,
    set,
    /** L'exécutable a pu être déplacé : l'entrée pointe toujours vers le programme lancé. */
    refresh(): void {
      if (!enabled()) return;
      const current = platform === 'win32' ? readRegistry().stdout : readFileSync(file!, 'utf8');
      if (platform === 'win32' ? !current.includes(windowsCommand) : current !== content) set(true);
    },
  };
}

export type Autostart = ReturnType<typeof createAutostart>;
