import { FAR_LOTS, QUARTERS, grown, type Size } from './layout';
import type { Point } from './measures';
import type { Plan, Street } from './plan';

export interface Resident {
  key: string;
  /** Plus rien en cours : sa place est sur l'île d'en face. */
  far: boolean;
  /** Lieu de l'entreprise : une rue par lieu. */
  place: string;
  /** Ville de ce lieu : ses rues restent voisines. */
  city: string;
}

/** Qui habite où, et la taille de ville qu'il faut. */
export interface City {
  /** Terrain de chaque entreprise. */
  lots: Readonly<Record<string, number>>;
  size: Size;
}

/** Entreprises qu'une rue accueille en moyenne, et rues que l'on trouve dans un pâté de maisons. */
const [PER_STREET, PER_BLOCK] = [4, 6];
/** Ce que coûte, en mètres, une maison vide de plus : une petite équipe préfère une petite rue. */
const EMPTY = 7;
/** Prolonger une rue au-delà d'un carrefour vaut mieux que d'en choisir une à côté. */
const NEXT_DOOR = 45;

/** Un côté du pont pendant que l'on distribue les adresses. */
class Registry {
  private readonly plan: Plan;
  private readonly heart: Point;
  /** Lieu de chaque rue habitée. */
  private readonly owners = new Map<number, string>();
  /** Rues d'un lieu qui ont encore de la place, puis la dernière ouverte. */
  private readonly open = new Map<string, Street[]>();
  private readonly last = new Map<string, Street>();
  private readonly cities = new Map<string, Point>();
  private readonly free: Set<Street>;
  readonly taken = new Set<number>();

  constructor(plan: Plan, heart: Point) {
    this.plan = plan;
    this.heart = heart;
    this.free = new Set(plan.streets.filter((street) => street.lots.length > 0));
  }

  /**
   * Garde leur adresse à ceux qui en ont une. Une rue porte le nom du lieu de la plupart de ses habitants ;
   * les autres, dont la ville a changé, devront en trouver une nouvelle.
   */
  settle(residents: readonly (readonly [Resident, number])[], streetOf: ReadonlyMap<number, number>): Map<string, number> {
    const streets = new Map<number, Map<string, (readonly [Resident, number])[]>>();
    for (const entry of residents) {
      const id = streetOf.get(entry[1]);
      if (id === undefined) continue;
      const places = streets.get(id) ?? new Map<string, (readonly [Resident, number])[]>();
      streets.set(id, places.set(entry[0].place, [...(places.get(entry[0].place) ?? []), entry]));
    }
    const kept = new Map<string, number>();
    const crowds = [...streets].map(([id, places]) => ({ id, crowd: [...places.values()].reduce((most, group) => (group.length > most.length ? group : most)) }));
    // Les rues les plus peuplées d'abord : c'est autour d'elles que ce lieu s'agrandira.
    for (const { id, crowd } of crowds.sort((a, b) => b.crowd.length - a.crowd.length || a.id - b.id)) {
      const [{ place, city }] = crowd[0];
      this.claim(this.plan.streets[id], place, city);
      for (const [{ key }, lot] of crowd) {
        if (this.taken.has(lot)) continue;
        this.taken.add(lot);
        kept.set(key, lot);
      }
    }
    return kept;
  }

  /** Terrain libre dans les rues de ce lieu. */
  private vacancy(place: string): number | undefined {
    const open = this.open.get(place);
    while (open && open.length > 0) {
      const lot = open[0].lots.find((index) => !this.taken.has(index));
      if (lot !== undefined) return lot;
      open.shift();
    }
    return undefined;
  }

  private claim(street: Street, place: string, city: string): void {
    if (this.owners.has(street.id)) return;
    this.owners.set(street.id, place);
    this.free.delete(street);
    const open = this.open.get(place);
    if (open) open.push(street);
    else this.open.set(place, [street]);
    this.last.set(place, street);
    if (!this.cities.has(city)) this.cities.set(city, street.middle);
  }

  /** Une adresse, ou null s'il n'y a plus de rue libre ; `more` : autres entreprises du même lieu encore à loger. */
  give({ place, city }: Resident, more: number): number | null {
    const lot = this.vacancy(place);
    if (lot !== undefined) {
      this.taken.add(lot);
      return lot;
    }
    const street = this.choose(place, city, more + 1);
    if (!street) return null;
    this.claim(street, place, city);
    return this.give({ place, city, key: '', far: false }, more);
  }

  /** Rue libre la plus proche des siens, sinon de sa ville, sinon du centre, et à sa taille. */
  private choose(place: string, city: string, people: number): Street | null {
    const last = this.last.get(place);
    const { x, z } = last?.middle ?? this.cities.get(city) ?? this.heart;
    let best: Street | null = null;
    let least = Infinity;
    for (const street of this.free) {
      const { middle, lots, ends } = street;
      const beside = last !== undefined && last.ends.some((node) => ends.includes(node));
      const cost = Math.hypot(middle.x - x, middle.z - z) + Math.max(0, lots.length - people) * EMPTY - (beside ? NEXT_DOOR : 0);
      if (cost >= least) continue;
      best = street;
      least = cost;
    }
    return best;
  }
}

/** Distribue les adresses d'un côté du pont dans une ville de `count` pâtés de maisons ; null si elle est trop petite. */
function house(side: 0 | 1, count: number, residents: readonly Resident[], saved: Readonly<Record<string, number>>): Record<string, number> | null {
  const plan = QUARTERS[side].plan(count);
  const registry = new Registry(plan, { x: 0, z: side === 0 ? 0 : plan.gate.z });
  const streetOf = new Map(plan.lots.map(({ index, street }) => [index, street]));
  const lots: Record<string, number> = {};
  const kept = registry.settle(residents.flatMap((resident): [Resident, number][] => (isOn(side, saved, resident.key) ? [[resident, saved[resident.key]]] : [])), streetOf);
  const newcomers = new Map<string, Resident[]>();
  const crowds = new Map<string, number>();
  for (const resident of residents) {
    const lot = kept.get(resident.key);
    if (lot !== undefined) {
      lots[resident.key] = lot;
      continue;
    }
    const group = newcomers.get(resident.place);
    if (group) group.push(resident);
    else newcomers.set(resident.place, [resident]);
    crowds.set(resident.city, (crowds.get(resident.city) ?? 0) + 1);
  }
  // Les villes les plus représentées s'installent au plus près du centre.
  const groups = [...newcomers.values()].sort((a, b) => crowds.get(b[0].city)! - crowds.get(a[0].city)! || b.length - a.length);
  for (const group of groups) {
    for (const [i, resident] of group.entries()) {
      const lot = registry.give(resident, group.length - 1 - i);
      if (lot === null) return null;
      lots[resident.key] = lot;
    }
  }
  return lots;
}

const isOn = (side: 0 | 1, saved: Readonly<Record<string, number>>, key: string): boolean => Object.hasOwn(saved, key) && saved[key] >= FAR_LOTS === (side === 1);

/**
 * Une rue par lieu, et les rues d'une même ville côte à côte. Une entreprise garde son terrain tant qu'elle
 * reste sur la même île et dans la même rue. La ville ne rétrécit pas : aucun carrefour ne disparaît.
 */
export function settleCity(residents: readonly Resident[], saved: Partial<City> = {}): City {
  const lots: Record<string, number> = {};
  const size = ([0, 1] as const).map((side) => {
    const here = residents.filter((resident) => resident.far === (side === 1));
    const old = saved.lots ?? {};
    let farthest = 0;
    const waiting = new Map<string, number>();
    for (const { key, place } of here) {
      if (isOn(side, old, key)) farthest = Math.max(farthest, QUARTERS[side].tileOf(old[key]) + 1);
      else waiting.set(place, (waiting.get(place) ?? 0) + 1);
    }
    const streets = [...waiting.values()].reduce((sum, people) => sum + Math.ceil(people / PER_STREET), 0);
    // Première estimation, un peu courte : on agrandit ensuite tant que quelqu'un reste dehors.
    let count = grown(side, Math.max(farthest, saved.size?.[side] ?? 0, Math.floor((streets / PER_BLOCK) * 0.8)));
    for (;;) {
      const housed = house(side, count, here, old);
      if (housed) {
        Object.assign(lots, housed);
        return count;
      }
      count = grown(side, count + 1);
    }
  });
  return { lots, size: size as unknown as Size };
}
