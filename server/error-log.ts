import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { format } from 'node:util';

/** Nom du journal, rangé à côté de la base. */
export const ERROR_LOG_NAME = 'r-tracker.log';

interface CaptureOptions {
  target?: Pick<Console, 'error' | 'warn'>;
  proc?: Pick<NodeJS.EventEmitter, 'on' | 'off'>;
  now?: () => Date;
  /** Au-delà, le journal devient `.1` (l'ancien `.1` est remplacé) : deux fichiers au plus. */
  maxBytes?: number;
}

/**
 * Recopie les erreurs, les avertissements et les plantages dans `file`. Lancée à l'ouverture de session,
 * l'application n'a pas de fenêtre : sans ce fichier, une erreur ne laisserait aucune trace.
 * Renvoie de quoi rétablir la console (tests).
 */
export function captureErrors(file: string, options: CaptureOptions = {}): () => void {
  const { target = console, proc = process, now = () => new Date(), maxBytes = 1_000_000 } = options;
  let size = 0;
  try {
    mkdirSync(dirname(file), { recursive: true });
    size = statSync(file, { throwIfNoEntry: false })?.size ?? 0;
  } catch {
    // dossier impossible à créer : les écritures échoueront sans bruit, voir write()
  }

  const write = (level: string, text: string) => {
    const line = `${now().toISOString()} ${level} ${text}\n`;
    const bytes = Buffer.byteLength(line);
    try {
      if (size + bytes > maxBytes && size > 0) {
        renameSync(file, `${file}.1`);
        size = 0;
      }
      appendFileSync(file, line);
      size += bytes;
    } catch {
      // Journal impossible à écrire (disque plein, droits) : la console reste, rien d'autre à faire.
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
  // « Monitor » : on note le plantage sans changer ce que Node en fait (message, arrêt).
  const onCrash = (crash: unknown, origin: string) => write('FATAL', `${origin} ${format(crash)}`);
  proc.on('uncaughtExceptionMonitor', onCrash);

  return () => {
    target.error = error;
    target.warn = warn;
    proc.off('uncaughtExceptionMonitor', onCrash);
  };
}
