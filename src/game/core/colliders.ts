/** Obstacles : boîtes posées au sol, éventuellement tournées, rangées par cases pour ne tester que les proches. */

export interface Box {
  /** On y glisse. */
  ice?: true;
  x: number;
  z: number;
  /** Demi-largeurs, dans le repère de la boîte. */
  hx: number;
  hz: number;
  top: number;
  /** Ce qui dépasse d'un toit : sans effet pour qui se trouve plus bas. */
  from?: number;
  cos: number;
  sin: number;
  /** Buisson : une voiture passe dessus et le couche. Faux s'il l'était déjà. */
  crush?: () => boolean;
}

/** Emprise au sol d'un objet, dans son propre repère. */
export interface Footing {
  x: number;
  z: number;
  w: number;
  d: number;
  top: number;
  from?: number;
}

const CELL = 8;
/** Une case, en un seul nombre : lu des milliers de fois par image. */
const keyOf = (i: number, j: number): number => (i + 32_768) * 65_536 + j + 32_768;
const NONE: readonly Box[] = [];
/** Marge autour d'une boîte : aucun cercle testé n'est plus large. */
const REACH = 1;
/** Hauteur franchie en marchant, sans sauter. */
export const STEP = 0.45;
const PASSES = 4;
/** Plus long déplacement vérifié d'un coup, en mètres. */
const STRIDE = 0.5;

/** Corps allongé d'un animal à quatre pattes : la queue, le corps, puis la tête. */
type Body = readonly { ahead: number; radius: number }[];
export const BODY: Body = [{ ahead: -0.55, radius: 0.28 }, { ahead: 0, radius: 0.42 }, { ahead: 0.62, radius: 0.34 }];

export class Colliders {
  private readonly cells = new Map<number, Box[]>();
  private readonly boxes = new Set<Box>();

  get size(): number {
    return this.boxes.size;
  }

  add(x: number, z: number, width: number, depth: number, top: number, yaw = 0, from?: number): Box {
    const box: Box = { x, z, hx: width / 2, hz: depth / 2, top, from, cos: Math.cos(yaw), sin: Math.sin(yaw) };
    this.boxes.add(box);
    this.eachCell(box, (key) => {
      const list = this.cells.get(key);
      if (list) list.push(box);
      else this.cells.set(key, [box]);
    });
    return box;
  }

  /** Pose l'emprise d'un objet, tournée et agrandie comme lui. */
  addFootings(footings: readonly Footing[], x: number, z: number, yaw = 0, scale = 1, y = 0): Box[] {
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    return footings.map((f) => {
      const [lx, lz] = [f.x * scale, f.z * scale];
      return this.add(x + lx * cos + lz * sin, z - lx * sin + lz * cos, f.w * scale, f.d * scale, y + f.top * scale, yaw, f.from === undefined ? undefined : y + f.from * scale);
    });
  }

  remove(box: Box): void {
    if (!this.boxes.delete(box)) return;
    this.eachCell(box, (key) => this.cells.set(key, (this.cells.get(key) ?? []).filter((b) => b !== box)));
  }

  private eachCell({ x, z, hx, hz, cos, sin }: Box, visit: (key: number) => void): void {
    const wx = Math.abs(cos) * hx + Math.abs(sin) * hz + REACH;
    const wz = Math.abs(sin) * hx + Math.abs(cos) * hz + REACH;
    for (let i = Math.floor((x - wx) / CELL); i <= Math.floor((x + wx) / CELL); i++) {
      for (let j = Math.floor((z - wz) / CELL); j <= Math.floor((z + wz) / CELL); j++) visit(keyOf(i, j));
    }
  }

  around(x: number, z: number, reach: number): Box[] {
    return [...this.boxes].filter((box) => gap(box, x, z) < reach);
  }

  near(x: number, z: number): readonly Box[] {
    return this.cells.get(keyOf(Math.floor(x / CELL), Math.floor(z / CELL))) ?? NONE;
  }

  yielding(x: number, y: number, z: number, radius: number): Box[] {
    return this.near(x, z).filter((box) => box.crush && y <= box.top && gap(box, x, z) < radius);
  }

  /** Repousse un cercle hors des obstacles. */
  push(x: number, y: number, z: number, radius: number): { x: number; z: number; hit: boolean } {
    let hit = false;
    for (let pass = 0; pass < PASSES; pass++) {
      let moved = false;
      for (const box of this.near(x, z)) {
        if (y > box.top - STEP || (box.from !== undefined && y < box.from)) continue;
        const { cos, sin, hx, hz } = box;
        const dx = (x - box.x) * cos - (z - box.z) * sin;
        const dz = (x - box.x) * sin + (z - box.z) * cos;
        const ox = Math.max(Math.abs(dx) - hx, 0) * Math.sign(dx);
        const oz = Math.max(Math.abs(dz) - hz, 0) * Math.sign(dz);
        const distance = Math.hypot(ox, oz);
        if (distance >= radius - 1e-6) continue;
        let [mx, mz] = [0, 0];
        if (distance > 0) {
          mx = (ox / distance) * (radius - distance);
          mz = (oz / distance) * (radius - distance);
        } else if (hx - Math.abs(dx) < hz - Math.abs(dz)) mx = (Math.sign(dx) || 1) * (hx + radius) - dx;
        else mz = (Math.sign(dz) || 1) * (hz + radius) - dz;
        x += mx * cos + mz * sin;
        z += -mx * sin + mz * cos;
        hit = moved = true;
      }
      if (!moved) break;
    }
    return { x, z, hit };
  }

  /** Repousse un corps allongé : ni le museau ni la queue ne traversent un mur. */
  pushBody(x: number, y: number, z: number, heading: number, body = BODY): { x: number; z: number; hit: boolean } {
    const [ux, uz] = [Math.sin(heading), Math.cos(heading)];
    let hit = false;
    for (let pass = 0; pass < PASSES; pass++) {
      let moved = false;
      for (const { ahead, radius } of body) {
        const [px, pz] = [x + ux * ahead, z + uz * ahead];
        const pushed = this.push(px, y, pz, radius);
        if (!pushed.hit) continue;
        x += pushed.x - px;
        z += pushed.z - pz;
        hit = moved = true;
      }
      if (!moved) break;
    }
    return { x, z, hit };
  }

  /** Avance d'un pas en glissant le long des obstacles ; coincé entre deux, on reste sur place. */
  advance(from: { x: number; z: number }, y: number, to: { x: number; z: number }, heading: number, body = BODY): { x: number; z: number } {
    // À pleine vitesse, un seul grand pas passerait par-dessus un mur.
    const parts = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / STRIDE));
    const [dx, dz] = [(to.x - from.x) / parts, (to.z - from.z) / parts];
    let at = { x: from.x, z: from.z };
    for (let i = 0; i < parts; i++) {
      const pushed = this.pushBody(at.x + dx, y, at.z + dz, heading, body);
      if (!this.fits(pushed.x, y, pushed.z, heading, body) && this.fits(at.x, y, at.z, heading, body)) break;
      at = { x: pushed.x, z: pushed.z };
    }
    return at;
  }

  /** Vrai si le corps tient ici, à un frottement près. */
  private fits(x: number, y: number, z: number, heading: number, body: Body): boolean {
    return body.every(({ ahead, radius }) => this.free(x + Math.sin(heading) * ahead, y, z + Math.cos(heading) * ahead, radius * 0.8));
  }

  /** Vrai si un cercle posé ici ne touche rien. */
  free(x: number, y: number, z: number, radius: number): boolean {
    return !this.near(x, z).some((box) => y <= box.top - STEP && (box.from === undefined || y >= box.from) && gap(box, x, z) < radius);
  }

  /** Dessus de l'obstacle sous les pattes, s'il y en a un. */
  floor(x: number, y: number, z: number, radius: number): number {
    let top = -Infinity;
    for (const box of this.near(x, z)) if (y >= box.top - STEP && gap(box, x, z) < radius * 0.5) top = Math.max(top, box.top);
    return top;
  }
}

/** Distance d'un point au bord d'une boîte ; 0 dedans. */
export function gap(box: Box, x: number, z: number): number {
  const dx = (x - box.x) * box.cos - (z - box.z) * box.sin;
  const dz = (x - box.x) * box.sin + (z - box.z) * box.cos;
  return Math.hypot(Math.max(Math.abs(dx) - box.hx, 0), Math.max(Math.abs(dz) - box.hz, 0));
}
