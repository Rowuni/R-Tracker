/** Ce que le jeu compte au fil des parties : des mètres, des fois, et des secondes. */
const TALLIES = ['walked', 'swum', 'flown', 'cycled', 'driven', 'jumps', 'bushes', 'buses', 'rockets', 'naps', 'offers', 'seconds'] as const;
export type TallyId = (typeof TALLIES)[number];
export type Tally = Readonly<Record<TallyId, number>>;

/** Somme de deux comptes ; ce qui manque vaut zéro, ce qui n'existe plus est oublié. */
export const sumTally = (a: Partial<Tally>, b: Partial<Tally> = {}): Tally =>
  Object.fromEntries(TALLIES.map((id) => [id, (a[id] ?? 0) + (b[id] ?? 0)])) as Record<TallyId, number>;

/** Compte ce qui se passe entre deux enregistrements. */
export class Counter {
  private counts = { ...sumTally({}) };

  add(id: TallyId, amount = 1): void {
    this.counts[id] += amount;
  }

  /** Rend le compte et repart de zéro. */
  take(): Tally {
    const { counts } = this;
    this.counts = { ...sumTally({}) };
    return counts;
  }
}
