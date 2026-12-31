import type { Point } from '../../core/nav';

interface Circle extends Point {
  r: number;
}

/** Côté d'une case, en mètres. */
const CELL = 16;
/** Rayon du plus grand cercle, marge comprise. */
const REACH = 9;

/** Cercles déjà occupés, rangés par cases : rien d'autre n'y pousse. */
export class Taken {
  private readonly cells = new Map<number, Circle[]>();

  private *near(x: number, z: number, reach: number): Generator<Circle[]> {
    for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++) {
      for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j++) {
        const key = (i + 32_768) * 65_536 + j + 32_768;
        let list = this.cells.get(key);
        if (!list) {
          list = [];
          this.cells.set(key, list);
        }
        yield list;
      }
    }
  }

  add(x: number, z: number, r: number): void {
    for (const list of this.near(x, z, 0)) list.push({ x, z, r });
  }

  hits(x: number, z: number, margin: number): boolean {
    for (const list of this.near(x, z, REACH)) if (list.some((t) => Math.hypot(x - t.x, z - t.z) < t.r + margin)) return true;
    return false;
  }
}
