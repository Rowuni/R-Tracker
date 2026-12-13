/** Version installée qui vient de démarrer : annoncée une fois la page rechargée. */
export const UPDATED_KEY = 'r-tracker:updated';

export interface WaitOptions {
  /** Version que l'application en marche annonce ; rejette tant qu'elle ne répond pas. */
  read: () => Promise<string>;
  interval?: number;
  timeout?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Attend que l'application redémarrée annonce `version`. L'ancienne instance répond peut-être encore un
 * instant, puis plus rien le temps du redémarrage : seule la nouvelle version compte. Faux après `timeout`.
 */
export async function waitForVersion(version: string, { read, interval = 1_000, timeout = 120_000, sleep = pause, now = Date.now }: WaitOptions): Promise<boolean> {
  const deadline = now() + timeout;
  while (now() < deadline) {
    await sleep(interval);
    try {
      if ((await read()) === version) return true;
    } catch {
      // en plein redémarrage
    }
  }
  return false;
}
