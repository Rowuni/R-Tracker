import { describe, expect, it } from 'vitest';
import { waitForVersion } from './restart';

describe('attente du redémarrage après une mise à jour', () => {
  function clock() {
    let time = 0;
    return { now: () => time, sleep: async (ms: number) => void (time += ms) };
  }

  it('attend la nouvelle version, sans s’arrêter sur l’ancienne ni pendant le redémarrage', async () => {
    const answers: (string | Error)[] = ['2.1.0', new Error('injoignable'), new Error('injoignable'), '2.2.0'];
    let calls = 0;
    const read = async () => {
      const answer = answers[calls++]!;
      if (answer instanceof Error) throw answer;
      return answer;
    };
    expect(await waitForVersion('2.2.0', { read, ...clock() })).toBe(true);
    expect(calls).toBe(4);
  });

  it('abandonne si l’application ne revient pas à temps', async () => {
    let calls = 0;
    const read = async () => {
      calls++;
      throw new Error('injoignable');
    };
    expect(await waitForVersion('2.2.0', { read, interval: 1_000, timeout: 5_000, ...clock() })).toBe(false);
    expect(calls).toBe(5);
  });
});
