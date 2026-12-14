export const UPDATED_KEY = 'r-tracker:updated';

export interface WaitOptions {
  read: () => Promise<string>;
  interval?: number;
  timeout?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** L'ancienne instance répond encore un instant : seule la nouvelle version compte. */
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
