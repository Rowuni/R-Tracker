import { iconCells, iconSize, measure, textModel, type IconId } from '../core/bitmap';
import { box, type Model, type Prim } from '../core/model';

/** Un succès dans la vitrine : il se colore de bas en haut à mesure qu'on s'en approche. */
export interface Trophy {
  id: string;
  /** Avancement, de 0 à 1. */
  ratio: number;
}

/** Une étagère par sujet, dans l'ordre de la liste des succès. */
const SHELVES = [
  ['sent-1', 'sent-10', 'sent-25', 'sent-50', 'sent-100'],
  ['triaged-10', 'triaged-50', 'triaged-200'],
  ['responded-1', 'interviewed-1', 'interviewed-5', 'offered-1', 'accepted-1'],
  ['followUp-1', 'rejected-1', 'declined-1'],
] as const;
export type TrophyId = (typeof SHELVES)[number][number];

export const TROPHY_ICONS: Readonly<Record<TrophyId, IconId>> = {
  'sent-1': 'ready', 'sent-10': 'ready', 'sent-25': 'ready', 'sent-50': 'ready', 'sent-100': 'ready',
  'triaged-10': 'triage', 'triaged-50': 'triage', 'triaged-200': 'triage',
  'responded-1': 'reply', 'interviewed-1': 'interview', 'interviewed-5': 'interview', 'offered-1': 'gift', 'accepted-1': 'hall',
  'followUp-1': 'bell', 'rejected-1': 'shield', 'declined-1': 'scales',
};

const VOXEL = 0.045;
export const SLOT = { voxel: VOXEL, label: 0.03, width: 0.8, height: 0.84, cabinet: { width: 4.32, height: 3.6, depth: 0.6 } } as const;
const BASE = 0.12;
const STAND = 0.24;
const [WOOD, INSIDE, EMPTY] = [0x7a4b2c, 0x4d2f1d, 0x755a48];

/** Place d'un succès, au milieu de sa case et en bas. */
export function slotOf(id: string): { x: number; y: number } | null {
  for (const [row, ids] of SHELVES.entries()) {
    const index = (ids as readonly string[]).indexOf(id);
    if (index !== -1) return { x: (index - (ids.length - 1) / 2) * SLOT.width, y: BASE + (SHELVES.length - 1 - row) * (SLOT.height + 0.02) };
  }
  return null;
}

/** Meuble, coupes et socles, puis les nombres en lettres plus fines. */
export function showcase(trophies: readonly Trophy[]): { cabinet: Model; labels: Model } {
  const { width, height, depth } = SLOT.cabinet;
  const cabinet: Prim[] = [
    box(0, 0, -depth / 2 + 0.045, width, height, 0.09, INSIDE),
    ...[0, height - BASE].map((y) => box(0, y, 0, width, BASE, depth, WOOD)),
    ...[-1, 1].map((s) => box(s * (width / 2 - 0.06), 0, 0, 0.12, height, depth, WOOD)),
    ...[1, 2, 3].map((row) => box(0, BASE + row * (SLOT.height + 0.02) - 0.05, 0, width - 0.24, 0.05, depth - 0.04, 0xb57a48)),
  ];
  const labels: Prim[] = [];
  const front = depth / 2 - 0.12;
  for (const { id, ratio } of trophies) {
    const slot = slotOf(id);
    if (!slot) continue;
    const icon = TROPHY_ICONS[id as TrophyId];
    const size = iconSize(icon);
    const done = ratio >= 1;
    cabinet.push(box(slot.x, slot.y, front, 0.64, STAND, 0.26, done ? 0xf2b632 : 0x9a7a62));
    for (const { x, y, length, color } of iconCells(icon)) {
      const lit = done || (y + 1) / size.height <= ratio + 1e-6;
      cabinet.push({
        kind: 'box', color: lit ? color : EMPTY, glow: done ? 'light' : undefined,
        at: [slot.x + (x + length / 2 - size.width / 2) * VOXEL, slot.y + STAND + (y + 0.5) * VOXEL, front], size: [length * VOXEL, VOXEL, VOXEL * 2],
      });
    }
    const goal = id.slice(id.lastIndexOf('-') + 1);
    const shift = measure(goal) % 2 === 0 ? 0 : -SLOT.label / 2;
    labels.push(...textModel([goal], SLOT.label, done ? 0x4d2f1d : 0xf5ead2).map((p): Prim => ({ ...p, at: [p.at[0] + slot.x - shift, p.at[1] + slot.y + 0.015, front + 0.15] })));
  }
  return { cabinet, labels };
}
