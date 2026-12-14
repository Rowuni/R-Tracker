import { spawn } from 'node:child_process';
import { windowsProgram } from './windows';

function launch(command: string, args: string[], fallback: string): void {
  try {
    const child = spawn(command, args, { stdio: 'ignore', detached: true, windowsHide: true });
    child.on('error', () => console.info(fallback));
    child.unref();
  } catch {
    console.info(fallback);
  }
}

export function openBrowser(url: string, platform: NodeJS.Platform = process.platform): void {
  const [command, args] =
    platform === 'win32' ? [windowsProgram('System32\\cmd.exe'), ['/c', 'start', '""', url]]
    : platform === 'darwin' ? ['open', [url]]
    : ['xdg-open', [url]];
  launch(command, args, `  Ouvrez ${url} dans votre navigateur.`);
}

export function openFolder(path: string, platform: NodeJS.Platform = process.platform): void {
  const command = platform === 'win32' ? windowsProgram('explorer.exe') : platform === 'darwin' ? 'open' : 'xdg-open';
  launch(command, [path], `  Dossier : ${path}`);
}
