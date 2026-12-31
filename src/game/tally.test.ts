import { describe, expect, it } from 'vitest';
import { Counter, sumTally } from './tally';

describe('compteurs du jeu', () => {
  it('ajoute ce qui vient de se passer, sans garder ce qui n’existe plus', () => {
    const total = sumTally({ walked: 120, jumps: 2 }, { walked: 30.5, naps: 1 });
    expect(total).toMatchObject({ walked: 150.5, jumps: 2, naps: 1, driven: 0 });
    expect(sumTally({ inconnu: 4 } as never)).not.toHaveProperty('inconnu');
  });

  it('rend le compte une seule fois', () => {
    const counter = new Counter();
    counter.add('jumps');
    counter.add('jumps');
    counter.add('swum', 3.5);
    expect(counter.take()).toMatchObject({ jumps: 2, swum: 3.5 });
    expect(counter.take()).toMatchObject({ jumps: 0, swum: 0 });
  });
});
