import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname } from 'node:path';
import { format } from 'node:util';
import { PRIVATE_FILE, PRIVATE_FOLDER, restrict } from './permissions';

export const ERROR_LOG_NAME = 'r-tracker.log';

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;

/** Le journal se joint à un signalement : ni adresses e-mail, ni nom d'utilisateur dans les chemins. */
export function redact(text: string, home: string = homedir()): string {
  const masked = text.replace(EMAIL, '<e-mail>');
  return home.length > 1 ? masked.replaceAll(home, '~') : masked;
}

interface CaptureOptions {
  target?: Pick<Console, 'error' | 'warn'>;
  proc?: Pick<NodeJS.EventEmitter, 'on' | 'off'>;
  now?: () => Date;
  maxBytes?: number;
}

/** Sans fenêtre (lancement à l'ouverture de session), seul ce fichier garde les erreurs. */
export function captureErrors(file: string, options: CaptureOptions = {}): () => void {
  const { target = console, proc = process, now = () => new Date(), maxBytes = 1_000_000 } = options;
  let size = 0;
  try {
    mkdirSync(dirname(file), { recursive: true, mode: PRIVATE_FOLDER });
    restrict(file);
    restrict(`${file}.1`);
    size = statSync(file, { throwIfNoEntry: false })?.size ?? 0;
  } catch {
    // les écritures échoueront sans bruit
  }

  const write = (level: string, text: string) => {
    const line = `${now().toISOString()} ${level} ${redact(text)}\n`;
    const bytes = Buffer.byteLength(line);
    try {
      if (size + bytes > maxBytes && size > 0) {
        renameSync(file, `${file}.1`);
        size = 0;
      }
      appendFileSync(file, line, { mode: PRIVATE_FILE });
      size += bytes;
    } catch {
      // la console reste
    }
  };

  const { error, warn } = target;
  target.error = (...args: unknown[]) => {
    error.apply(target, args);
    write('ERROR', format(...args));
  };
  target.warn = (...args: unknown[]) => {
    warn.apply(target, args);
    write('WARN', format(...args));
  };
  // « Monitor » : journalise sans changer le comportement de Node.
  const onCrash = (crash: unknown, origin: string) => write('FATAL', `${origin} ${format(crash)}`);
  proc.on('uncaughtExceptionMonitor', onCrash);

  return () => {
    target.error = error;
    target.warn = warn;
    proc.off('uncaughtExceptionMonitor', onCrash);
  };
}
