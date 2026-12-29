import { BOULEVARD, type Layout, type Plan, type Point } from './layout';
import type { Foot } from './plan';

/** Longueur d'une étape : on n'en trace jamais plus d'un coup. */
export const LEG = 90;
/** Écart entre deux points d'un trajet : assez fin pour épouser les virages. */
const PACE = 4;

const gap = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.z - a.z);

/** Point de la chaussée le plus proche. */
export const footOf = (plan: Plan, p: Point): Foot => plan.nearest(p, Infinity)!;

/** Suit une rue d'un point à l'autre, dans un sens ou dans l'autre, virages compris ; sans le point de départ. */
function along(plan: Plan, street: number, from: number, to: number): Point[] {
  const steps = Math.max(1, Math.ceil(Math.abs(to - from) / PACE));
  return Array.from({ length: steps }, (_, i) => {
    const { x, z } = plan.streets[street].at(from + ((to - from) * (i + 1)) / steps);
    return { x, z };
  });
}

/** Trajet le plus court par les rues d'un quartier. */
function through(plan: Plan, from: Foot, to: Foot): Point[] {
  const { streets, nodes } = plan;
  const start: Point = { x: from.x, z: from.z };
  if (from.street === to.street) return [start, ...along(plan, from.street, from.at, to.at)];
  /** Carrefours que l'on atteint directement depuis ce point, et à quelle distance. */
  const doors = ({ street, at }: Foot): [number, number][] => [[streets[street].ends[0], at], [streets[street].ends[1], streets[street].length - at]];
  const cost = new Map<number, number>();
  const before = new Map<number, { node: number; street: number }>();
  const open = new Set<number>();
  const reach = (node: number, total: number, by: { node: number; street: number }) => {
    if (total >= (cost.get(node) ?? Infinity)) return;
    cost.set(node, total);
    before.set(node, by);
    open.add(node);
  };
  for (const [node, length] of doors(from)) reach(node, length, { node: -1, street: from.street });
  const ends = new Map(doors(to));
  let last = -1;
  let shortest = Infinity;
  while (open.size > 0) {
    let node = -1;
    let least = Infinity;
    for (const candidate of open) {
      const total = cost.get(candidate)! + gap(nodes[candidate], to);
      if (total >= least) continue;
      node = candidate;
      least = total;
    }
    if (least >= shortest) break;
    open.delete(node);
    const here = cost.get(node)!;
    const left = ends.get(node);
    if (left !== undefined && here + left < shortest) {
      shortest = here + left;
      last = node;
    }
    for (const id of nodes[node].streets) reach(streets[id].ends[streets[id].ends[0] === node ? 1 : 0], here + streets[id].length, { node, street: id });
  }
  if (last === -1) return [start, { x: to.x, z: to.z }];
  const legs: { node: number; street: number }[] = [];
  for (let node = last; node !== -1; node = before.get(node)!.node) legs.unshift({ node, street: before.get(node)!.street });
  const path: Point[] = [start];
  legs.forEach(({ node, street }, i) => {
    const { ends: [head], length } = streets[street];
    // On arrive toujours à un bout de la rue ; le premier trajet part de l'endroit où l'on est.
    const goal = i === 0 ? (doors(from)[0][0] === node && cost.get(node) === from.at ? 0 : length) : head === node ? 0 : length;
    path.push(...along(plan, street, i === 0 ? from.at : length - goal, goal));
  });
  const { ends: [head], length } = streets[to.street];
  path.push(...along(plan, to.street, head === last ? 0 : length, to.at));
  return path;
}

/** Rues à suivre d'un point à l'autre, pont compris : une ligne au milieu de la chaussée. */
export function wayThrough(layout: Layout, from: Point, to: Point): Point[] {
  const { near, far, town } = layout;
  /** Entre les deux villes, il n'y a que la route du pont. */
  const side = (p: Point): Plan | null => {
    if (p.x < far.gate.x) return far;
    return p.x < town.west || (p.x < near.gate.x && Math.abs(p.z - BOULEVARD) < 12) ? null : near;
  };
  const [here, there] = [side(from), side(to)];
  if (here && here === there) return through(here, footOf(here, from), footOf(here, to));
  const start = here ? through(here, footOf(here, from), footOf(here, here.gate)) : [{ x: from.x, z: BOULEVARD }];
  const end = there ? through(there, footOf(there, there.gate), footOf(there, to)) : [{ x: to.x, z: BOULEVARD }];
  return [...start, ...end];
}

/** Longueur d'un trajet, en mètres. */
export const lengthOf = (path: readonly Point[]): number => path.slice(1).reduce((sum, p, i) => sum + gap(p, path[i]), 0);

/** Les premiers mètres d'un trajet. */
export function cut(path: readonly Point[], length: number): Point[] {
  const kept = [path[0]];
  let left = length;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const step = gap(a, b);
    if (step >= left) {
      const t = step === 0 ? 0 : left / step;
      return [...kept, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }];
    }
    kept.push(b);
    left -= step;
  }
  return kept;
}
