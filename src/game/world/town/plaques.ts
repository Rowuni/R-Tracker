import { Group, Vector3 } from 'three';
import { t } from '@/lib/i18n';
import type { Box } from '../../core/colliders';
import { ball, cyl } from '../../core/model';
import type { Point } from '../../core/nav';
import { LAB_LOTS } from '../lab';
import { ESPLANADE, FAR_LOTS, KERB, ROAD, within, type Lot, type Plan, type Street } from '../layout';
import { PROP } from '../recipes';
import { nameplate, type Nameplate } from '../signs';
import { SIDEWALK, STREET, crosswalks } from '../surfaces';
import type { Site } from './site';
import { Taken } from './taken';

/** Distance où la plaque d'une rue apparaît, puis où on l'oublie. */
const [PLAQUE, PLAQUE_GONE] = [80, 125];
/** Autour d'une plaque de rue, rien ne la cache : ni lampadaire, ni arbre. */
const [CLEAR, PLAQUES_APART] = [5, 14];
/** En deçà, deux rues de même nom se contentent d'une plaque. */
const SAME_NAME = 60;
/** Lettres d'une plaque de rue : assez fines pour un nom de ville entier. */
const PLAQUE_LETTERS = [0.0625, 0.05, 0.04];

interface Plaque {
  text: string;
  group: Group;
  at: Point;
  box: Box;
  plates: Nameplate[];
}

/** Les noms des rues, et les plaques qui les annoncent. */
export class Plaques {
  private readonly site: Site;
  private readonly streets = new Map<Street, string>();
  /** Où se plante la plaque de chaque rue : choisi une fois pour toutes, avant les arbres et les lampadaires. */
  private readonly plates = new Map<Street, Point & { yaw: number }>();
  private readonly plaques = new Map<Street, Plaque>();
  private plaquesAt = -Infinity;

  constructor(site: Site) {
    this.site = site;
  }

  /** Nom de la rue où l'on est ; null hors des rues, ou dans une rue où personne n'habite encore. */
  streetAt(x: number, z: number): string | null {
    const plan = this.site.planAt(x);
    const foot = plan.nearest({ x, z }, KERB + 5);
    return foot ? this.streets.get(plan.streets[foot.street]) ?? null : null;
  }

  get named(): { name: string; street: Street }[] {
    return [...this.streets].map(([street, name]) => ({ name, street }));
  }

  /** Réserve l'endroit de chaque plaque, et rend ce qui l'entoure : rien ne s'y plante. */
  reserve(doors: readonly Point[]): Taken {
    const [clear, apart] = [new Taken(), new Taken()];
    for (const plan of this.site.plans) {
      for (const street of plan.streets) {
        const place = street.lots.length > 0 ? this.placeOf(plan, street, doors, apart) : null;
        if (!place) continue;
        this.plates.set(street, place);
        clear.add(place.x, place.z, CLEAR);
        apart.add(place.x, place.z, PLAQUES_APART);
      }
    }
    return clear;
  }

  /** À l'entrée de la rue, seule, dégagée, et jamais devant une porte. */
  private placeOf(plan: Plan, street: Street, doors: readonly Point[], apart: Taken): (Point & { yaw: number }) | null {
    const { surfaces } = this.site;
    const crossings = street.avenue ? crosswalks(plan, street) : [];
    for (const from of [8.5, 10, 12, 14, 17, 20, 24]) {
      for (const at of [from, street.length - from]) {
        if (at <= 8 || at >= street.length - 8 || crossings.some((c) => Math.abs(c - at) < 3)) continue;
        for (const side of [-1, 1] as const) {
          const p = street.beside(at, side * (ROAD / 2 + 0.75));
          if (this.site.doorsOf(street, side).some((door) => Math.abs(door - at) < 3.4) || apart.hits(p.x, p.z, 0) || doors.some((door) => Math.hypot(door.x - p.x, door.z - p.z) < 6)) continue;
          if (surfaces.at(p.x, p.z) !== SIDEWALK || surfaces.at(p.x, p.z, 0.5) === STREET || within(ESPLANADE, p.x, p.z, 1)) continue;
          const { ux, uz } = street.at(at);
          return { ...p, yaw: Math.atan2(ux, uz) };
        }
      }
    }
    return null;
  }

  /** Place de toutes les plaques de rue, pour vérifier qu'elles se voient. */
  get posts(): readonly Point[] {
    return [...this.plates.values()];
  }

  /** Pose les plaques des rues proches, et oublie celles qui sont loin : une à la fois. */
  update(time: number, player: Point): void {
    if (time - this.plaquesAt < 0.12) return;
    this.plaquesAt = time;
    for (const [street, { at: p }] of this.plaques) if (Math.hypot(p.x - player.x, p.z - player.z) > PLAQUE_GONE) this.unpost(street);
    let nearest = PLAQUE;
    let wanted: Street | null = null;
    for (const [street, text] of this.streets) {
      const p = this.plates.get(street);
      if (!p || this.plaques.has(street)) continue;
      const away = Math.hypot(p.x - player.x, p.z - player.z);
      // Une rue qui continue de l'autre côté du carrefour n'a pas besoin de redire son nom.
      if (away >= nearest || [...this.plaques.values()].some((other) => other.text === text && Math.hypot(other.at.x - p.x, other.at.z - p.z) < SAME_NAME)) continue;
      nearest = away;
      wanted = street;
    }
    if (wanted) this.plant(wanted);
  }

  /** À l'entrée de la rue, sur le trottoir : une plaque bleue que l'on lit dans les deux sens. */
  private plant(street: Street): void {
    const text = this.streets.get(street)!;
    const p = this.plates.get(street)!;
    const y = this.site.ground(p.x, p.z);
    const group = new Group();
    group.add(this.site.kit.object([cyl(0, 0, 0, 0.14, 3.25, 0.14, 0x37414f), ball(0, 3.2, 0, 0.26, 0.26, 0.26, 0xf2c14e)], PROP, 'plaque-post'));
    const plates = [0, Math.PI].map((turn) => {
      const plate = nameplate(this.site.kit, text.length > 16 ? text.replace(/-/g, '- ') : text, 3.9, 0x2f7ff0, PLAQUE_LETTERS);
      plate.object.position.set(0, 2.15, 0).applyAxisAngle(new Vector3(0, 1, 0), turn);
      plate.object.translateZ(turn === 0 ? 0.09 : -0.09);
      plate.object.rotation.y = turn;
      group.add(plate.object);
      return plate;
    });
    group.position.set(p.x, y, p.z);
    // De profil dans la rue : on la lit en avançant.
    group.rotation.y = p.yaw;
    this.site.root.add(group);
    this.plaques.set(street, { text, group, at: p, plates, box: this.site.colliders.add(p.x, p.z, 0.3, 0.3, y + 3) });
  }

  private unpost(street: Street): void {
    const plaque = this.plaques.get(street);
    if (!plaque) return;
    this.site.root.remove(plaque.group);
    this.site.colliders.remove(plaque.box);
    plaque.plates.forEach((plate) => plate.dispose());
    this.plaques.delete(street);
  }

  /** Une rue porte le lieu de ses entreprises : `tenants` : leur terrain, et ce lieu. */
  rename(tenants: Iterable<readonly [lot: Lot, place: string]>): void {
    const { layout } = this.site;
    this.streets.clear();
    for (const [lot, place] of tenants) if (lot.index < LAB_LOTS) this.streets.set((lot.index >= FAR_LOTS ? layout.far : layout.near).streets[lot.street], t('Rue {0}', place));
    for (const [street, plaque] of this.plaques) if (this.streets.get(street) !== plaque.text) this.unpost(street);
    this.plaquesAt = -Infinity;
  }

  dispose(): void {
    [...this.plaques.keys()].forEach((street) => this.unpost(street));
  }
}
