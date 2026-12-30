import { BOULEVARD, RING, ROAD, doorstep, type Layout, type Point } from './layout';

/** Les arrêts, dans l'ordre du menu. */
export const STOP_IDS = ['hall', 'center', 'home', 'beach', 'pier', 'port', 'far'] as const;
export type StopId = (typeof STOP_IDS)[number];

export interface BusStop extends Point {
  id: StopId;
  /** Direction vers laquelle l'abri est ouvert : la rue. */
  yaw: number;
  /** De l'abri au milieu de la file où passe le bus. */
  lane: number;
}

/** Milieu de la file de droite, depuis l'axe de la rue. */
const FILE = ROAD / 4;

/** Un arrêt du côté droit de chaque rue. Celui de l'île d'en face attend au bout du pont. */
export function stopsOf({ far }: Pick<Layout, 'far'>): BusStop[] {
  const south = (id: StopId, x: number): BusStop => ({ id, x, z: 67.3, yaw: Math.PI, lane: 67.3 - BOULEVARD - FILE });
  return [
    { id: 'hall', x: 12.5, z: -29.2, yaw: 0, lane: 29.2 - RING - FILE },
    { id: 'center', x: 28.9, z: 12.6, yaw: -Math.PI / 2, lane: 28.9 - RING - FILE },
    { id: 'home', x: -40.6, z: 18.3, yaw: 0, lane: RING - FILE - 18.3 },
    south('beach', -62), south('pier', -13), south('port', 47), south('far', far.gate.x - 12),
  ];
}

/** Sens de la marche du bus : l'abri est toujours à sa droite. */
export const headingAt = ({ yaw }: Pick<BusStop, 'yaw'>): number => Math.atan2(-Math.cos(yaw), Math.sin(yaw));
/** Où l'on attend, devant l'abri. */
export const waitingAt = (stop: BusStop): Point => doorstep(stop.x, stop.z, stop.yaw, 1.35);
/** Point de la file, à cette distance de l'arrêt dans le sens de la marche. */
export function laneAt(stop: BusStop, along: number): Point {
  const [p, heading] = [doorstep(stop.x, stop.z, stop.yaw, stop.lane), headingAt(stop)];
  return { x: p.x + Math.sin(heading) * along, z: p.z + Math.cos(heading) * along };
}
/** Marche du bus, à l'avant, du côté du trottoir. */
export const DOOR_AHEAD = 2.75;
export function doorAt(stop: BusStop): Point {
  const p = laneAt(stop, DOOR_AHEAD);
  return doorstep(p.x, p.z, stop.yaw, -1.1);
}

/** Durées en secondes : le bus arrive, attend, repart. */
export interface Timing {
  come: number;
  wait: number;
  go: number;
}
export const LEAVING: Timing = { come: 1.5, wait: 1, go: 1.5 };
export const ARRIVING: Timing = { come: 1.4, wait: 1, go: 2 };
/** Mètres parcourus à l'écran avant et après l'arrêt. */
const RUN = 30;

/** Place du bus le long de la rue, en mètres depuis l'arrêt : il freine en arrivant, accélère en repartant. */
export function busAlong(time: number, { come, wait, go }: Timing): number {
  if (time < come) return -RUN * (1 - time / come) ** 2;
  const left = time - come - wait;
  return left <= 0 ? 0 : RUN * Math.min(1, left / go) ** 2;
}
