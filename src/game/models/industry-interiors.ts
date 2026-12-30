import type { Company } from '../companies';
import type { Industry } from '../industries';
import { ball, box, cone, cyl, mix, pair, place, round, seedOf, type Model, type Prim } from '../core/model';

/** Ce qui change dans les bureaux d'un secteur. Meubles : dos contre le mur (z négatif), face vers +z. */
export interface Interior {
  floor: number;
  wall: number;
  accent: number;
  style: 'planks' | 'tiles';
  /** Contre le mur du fond, large de 2,2. */
  shelf: Model;
  /** Pièce maîtresse, dans un coin : 1,6 de côté au plus. */
  centrepiece: Model;
  /** Accroché aux murs de côté, large de 2,4. */
  poster: Model;
}

const WOOD = 0xb57a48;
const DARK = 0x32313f;
const STEEL = 0x8b95a1;
const WHITE = 0xffffff;

const cabinet = (color: number, inner: number): Prim[] => [box(0, 0, 0, 2.2, 2.6, 0.5, color), box(0, 0.12, 0.06, 1.96, 2.34, 0.42, inner), ...[0.85, 1.65].map((y) => box(0, y, 0.2, 2, 0.08, 0.46, color))];
/** Rangées d'objets sur les trois étagères. */
const rows = (count: number, item: (x: number, y: number, i: number) => Prim[]): Prim[] => [0.12, 0.93, 1.73].flatMap((y, row) => Array.from({ length: count }, (_, i) => item(-0.8 + (i * 1.6) / (count - 1), y, i + row * 2)).flat());
const picture = (paper: number, frame = DARK): Prim[] => [box(0, 1, 0, 2.4, 1.7, 0.1, frame), box(0, 1.08, 0.04, 2.24, 1.54, 0.1, paper)];
const pedestal = (color: number): Prim[] => [cyl(0, 0, 0, 1.4, 0.35, 1.4, color), cyl(0, 0.35, 0, 1.2, 0.08, 1.2, mix(color, WHITE, 0.5))];
/** Courbe en cubes, d'une valeur à l'autre. */
const chart = (values: readonly number[], color: number): Prim[] => values.map((v, i) => box(-0.95 + (i * 1.9) / (values.length - 1), 1.2 + v, 0.12, 0.13, 0.13, 0.06, color, { glow: 'light' }));

export const INTERIORS: Readonly<Record<Industry, Interior>> = {
  tech: {
    floor: 0xb9c0c8, wall: 0xe8ecf5, accent: 0x6366f1, style: 'tiles',
    // Baie de serveurs
    shelf: [...pair(box(0.55, 0, 0, 1, 2.5, 0.6, 0x23262f), ...Array.from({ length: 9 }, (_, i) => box(0.55, 0.2 + i * 0.25, 0.28, 0.86, 0.17, 0.08, 0x3a3f4a)), ...Array.from({ length: 9 }, (_, i) => box(0.85, 0.25 + i * 0.25, 0.32, 0.07, 0.07, 0.06, i % 3 ? 0x7ee787 : 0xffa657, { glow: 'light' })))],
    // Un robot de compagnie
    centrepiece: [...pedestal(0x6366f1), round(0, 0.5, 0, 0.75, 0.75, 0.6, 0xf4f5f6), box(0, 0.75, 0.29, 0.35, 0.25, 0.06, 0x79c0ff, { glow: 'light' }), round(0, 1.3, 0, 0.9, 0.62, 0.65, 0xf4f5f6), box(0, 1.42, 0.31, 0.7, 0.35, 0.06, 0x161b2b), ...pair(box(0.17, 1.52, 0.34, 0.13, 0.13, 0.06, 0x7ee787, { glow: 'light' }), cyl(0.5, 0.6, 0, 0.17, 0.5, 0.17, STEEL)), cyl(0, 1.9, 0, 0.07, 0.25, 0.07, STEEL), ball(0, 2.12, 0, 0.17, 0.17, 0.17, 0xffa657, { glow: 'light' })],
    poster: [...picture(0x161b2b), ...[[-0.9, 1, 0x7ee787], [-0.7, 0.8, 0x79c0ff], [-0.7, 1.3, 0xffa657], [-0.9, 0.5, 0xd2a8ff], [-0.7, 1, 0x7ee787]].map(([x, w, c], i) => box(x + w / 2, 2.3 - i * 0.25, 0.1, w, 0.1, 0.06, c, { glow: 'light' }))],
  },
  telecom: {
    floor: 0xb9c0c8, wall: 0xfdeee0, accent: 0xf97316, style: 'tiles',
    // Standard téléphonique et ses fils
    shelf: [box(0, 0, 0, 2.2, 2.4, 0.5, 0x59626f), ...Array.from({ length: 24 }, (_, i) => box(-0.8 + (i % 6) * 0.32, 0.9 + Math.floor(i / 6) * 0.35, 0.26, 0.13, 0.13, 0.06, [0xffc531, 0x7ee787, 0xd8433f, 0x79c0ff][i % 4], { glow: 'light' })), ...[-0.5, 0.1, 0.6].map((x, i) => box(x, 0.3, 0.3, 0.07, 0.75, 0.07, [0xd8433f, 0x2f6fd8, 0xffc531][i]))],
    centrepiece: [...pedestal(0xf97316), ...[0, 1, 2, 3].map((i) => box(0, 0.4 + i * 0.45, 0, 0.6 - i * 0.13, 0.45, 0.6 - i * 0.13, i % 2 ? 0xf4f5f6 : 0xd8433f)), cyl(0, 2.2, 0, 0.07, 0.4, 0.07, STEEL), ...[0.3, 0.55].flatMap((r) => pair(box(r, 2.25, 0, 0.07, r * 0.9, 0.07, 0xffc531, { glow: 'light' }))), ball(0, 2.5, 0, 0.2, 0.2, 0.2, 0xff5a4a, { glow: 'light' })],
    poster: [...picture(0x24457f), ...[[-0.7, 1.5], [0, 2], [0.6, 1.4], [0.85, 2.2], [-0.4, 2.3]].map(([x, y]) => box(x, y, 0.1, 0.13, 0.13, 0.06, 0xffc531, { glow: 'light' })), box(-0.35, 1.8, 0.1, 0.85, 0.05, 0.05, 0x9fdcf0, { turn: [0, 0, 0.62] }), box(0.3, 1.75, 0.1, 0.85, 0.05, 0.05, 0x9fdcf0, { turn: [0, 0, -0.78] }), box(0.42, 2.12, 0.1, 0.9, 0.05, 0.05, 0x9fdcf0, { turn: [0, 0, 0.2] })],
  },
  finance: {
    floor: 0x8f949c, wall: 0xf1ead8, accent: 0x1f3a5f, style: 'tiles',
    // Porte de coffre-fort
    shelf: [box(0, 0, 0, 2.2, 2.6, 0.45, 0x59626f), { ...cyl(0, 0, 0, 2, 0.3, 2, STEEL, { turn: [Math.PI / 2, 0, 0] }), at: [0, 1.3, 0.28] }, { ...cyl(0, 0, 0, 0.8, 0.2, 0.8, 0xdfe5ea, { turn: [Math.PI / 2, 0, 0] }), at: [0, 1.3, 0.48] }, ...[0, 1, 2].map((i): Prim => ({ ...box(0, 0, 0, 1.1, 0.1, 0.1, 0xf2c14e, { turn: [0, 0, (i * Math.PI) / 3] }), at: [0, 1.3, 0.6] }))],
    // Lingots
    centrepiece: [...pedestal(0x1f3a5f), ...[[-0.35, 0, -0.2], [0.35, 0, -0.2], [0, 0, 0.25], [-0.17, 1, 0], [0.25, 1, 0.05], [0.04, 2, 0]].map(([x, level, z]) => box(x, 0.45 + level * 0.25, z, 0.62, 0.23, 0.35, level % 2 ? 0xffd75e : 0xf2b632)), box(0, 0.45, 0, 0.07, 0.06, 0.07, WHITE)],
    poster: [...picture(0x14203a), ...chart([0.15, 0.3, 0.22, 0.45, 0.4, 0.62, 0.58, 0.85, 0.8, 1.1], 0x7ee787), box(0, 1.2, 0.1, 2, 0.04, 0.05, 0x59626f), box(0, 1.7, 0.1, 2, 0.04, 0.05, 0x2b3b5c)],
  },
  health: {
    floor: 0xdfe8ea, wall: 0xf2fbfa, accent: 0x2fae6b, style: 'tiles',
    shelf: [...cabinet(0xf4f5f6, 0xcfe3e3), ...rows(5, (x, y, i) => [cyl(x, y, 0.2, 0.22, 0.34, 0.22, [0xf2842b, 0x79c0ff, WHITE, 0x7ee787][i % 4]), cyl(x, y + 0.34, 0.2, 0.24, 0.1, 0.24, WHITE)])],
    // La croix lumineuse de l'entrée
    centrepiece: [...pedestal(WHITE), box(0, 0.9, 0, 0.42, 1.4, 0.35, 0x2fae6b, { glow: 'light' }), box(0, 1.4, 0, 1.3, 0.42, 0.35, 0x2fae6b, { glow: 'light' }), box(0, 0.4, 0, 0.2, 0.6, 0.2, STEEL)],
    poster: [...picture(0xf4f9f9, 0x2fae6b), ...[0, 0, 0, 0.5, -0.4, 0.75, 0, 0, 0.2, 0].map((v, i) => box(-0.95 + i * 0.21, 1.75 + v * 0.7, 0.12, 0.22, 0.08, 0.06, 0xd8433f)), box(0.7, 2.25, 0.12, 0.35, 0.12, 0.06, 0xd8433f), box(0.7, 2.14, 0.12, 0.12, 0.35, 0.06, 0xd8433f)],
  },
  energy: {
    floor: 0xc99a62, wall: 0xe9f3df, accent: 0x4d9f4a, style: 'planks',
    shelf: [box(0, 0, 0, 2.2, 1.9, 0.5, 0xdfe5ea), ...[-0.7, 0, 0.7].flatMap((x, i) => [box(x, 0.3, 0.24, 0.5, 1.3, 0.08, 0x3a4a3c), ...[0, 1, 2, 3].map((k) => box(x, 0.4 + k * 0.28, 0.28, 0.38, 0.18, 0.06, k <= i + 1 ? 0x7ee787 : 0x59626f, k <= i + 1 ? { glow: 'light' } : {}))]), ...[-0.6, 0.1, 0.7].map((x) => round(x, 1.9, 0, 0.5, 0.55, 0.45, 0x5f9d43))],
    // Éolienne de table
    centrepiece: [...pedestal(0x78b552), cyl(0, 0.4, 0, 0.17, 1.6, 0.17, 0xf4f5f6), ball(0, 1.9, 0.13, 0.22, 0.22, 0.22, 0xf2a03d), ...[0, 1, 2].map((i): Prim => { const a = (i * Math.PI * 2) / 3 + 0.4; return { ...box(0, 0, 0, 0.16, 0.75, 0.07, WHITE, { turn: [0, 0, -a] }), at: [Math.sin(a) * 0.42, 2 + Math.cos(a) * 0.42, 0.13] }; })],
    poster: [...picture(0x9fdcf0), box(0, 1.08, 0.08, 2.24, 0.5, 0.1, 0x78b552), ball(0.65, 2.05, 0.06, 0.45, 0.45, 0.14, 0xffc531, { glow: 'light' }), ...[-0.7, -0.1].flatMap((x) => [box(x, 1.5, 0.12, 0.06, 0.6, 0.06, WHITE), box(x, 2.1, 0.12, 0.5, 0.06, 0.06, WHITE, { turn: [0, 0, 0.5] }), box(x, 2.1, 0.12, 0.06, 0.4, 0.06, WHITE)])],
  },
  factory: {
    floor: 0x8f949c, wall: 0xe0d2c0, accent: 0xf2a03d, style: 'tiles',
    // Tapis roulant et ses pièces
    shelf: [box(0, 0, 0, 2.2, 0.75, 0.6, 0x59626f), box(0, 0.75, 0, 2.3, 0.12, 0.6, DARK), ...[-0.75, 0, 0.75].flatMap((x, i) => [box(x, 0.87, 0, 0.42, 0.4, 0.4, [0xd9655b, 0x4a8fbf, 0xf2b632][i])]), ...pair(box(1.05, 0, 0, 0.12, 2.2, 0.5, 0xf2a03d)), box(0, 2.1, 0, 2.2, 0.2, 0.5, 0xf2a03d), box(0.35, 1.55, 0, 0.17, 0.6, 0.17, STEEL)],
    // Bras articulé
    centrepiece: [...pedestal(0x59626f), cyl(0, 0.4, 0, 0.62, 0.3, 0.62, 0xf2a03d), box(0.05, 0.6, 0, 0.28, 0.95, 0.28, 0xf2a03d, { turn: [0, 0, 0.25] }), ball(-0.12, 1.4, 0, 0.36, 0.36, 0.36, DARK), box(0.25, 1.65, 0, 0.9, 0.22, 0.22, 0xf2a03d, { turn: [0, 0, 0.35] }), ball(0.62, 1.7, 0, 0.26, 0.26, 0.26, DARK), ...[-0.1, 0.1].map((d) => box(0.62 + d, 1.35, 0, 0.07, 0.38, 0.13, STEEL))],
    poster: [...picture(0x2f5fa8, 0x6b452d), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i): Prim => ({ ...box(0, 0, 0, 0.2, 0.2, 0.06, WHITE, { turn: [0, 0, (i * Math.PI) / 4] }), at: [Math.cos((i * Math.PI) / 4) * 0.52, 1.85 + Math.sin((i * Math.PI) / 4) * 0.52, 0.12] })), { ...cyl(0, 0, 0, 0.95, 0.06, 0.95, WHITE, { turn: [Math.PI / 2, 0, 0] }), at: [0, 1.85, 0.12] }, { ...cyl(0, 0, 0, 0.4, 0.08, 0.4, 0x2f5fa8, { turn: [Math.PI / 2, 0, 0] }), at: [0, 1.85, 0.14] }],
  },
  aerospace: {
    floor: 0xa9b1bb, wall: 0xdfe8f5, accent: 0x2f6fd8, style: 'tiles',
    shelf: [...cabinet(0x4b5f70, 0x23304a), ...rows(3, (x, y, i) => (i % 2 ? [ball(x, y + 0.08, 0.2, 0.46, 0.46, 0.42, [0xf2a03d, 0x79c0ff, 0xd9655b][i % 3]), ...(i % 3 === 0 ? [cyl(x, y + 0.26, 0.2, 0.7, 0.07, 0.42, 0xf5ead2)] : [])] : [cyl(x, y, 0.2, 0.2, 0.36, 0.2, WHITE), cone(x, y + 0.36, 0.2, 0.2, 0.22, 0.2, 0xd8433f)]))],
    // Maquette de fusée
    centrepiece: [...pedestal(0x2f6fd8), cyl(0, 0.45, 0, 0.42, 0.2, 0.42, 0xffa94d, { glow: 'light' }), cyl(0, 0.65, 0, 0.62, 1.2, 0.62, WHITE), cyl(0, 1.05, 0, 0.65, 0.17, 0.65, 0x2f6fd8), cone(0, 1.85, 0, 0.62, 0.75, 0.62, 0xd8433f), ...[0, 1, 2, 3].flatMap((i) => place([box(0, 0.5, 0.42, 0.1, 0.55, 0.35, 0xd8433f)], 0, 0, 0, (i * Math.PI) / 2)), ball(0, 1.45, 0.28, 0.24, 0.24, 0.13, 0x9fdcf0, { glow: 'light' })],
    poster: [...picture(0x14203a), ball(-0.45, 1.45, 0.02, 0.85, 0.85, 0.25, 0x4a8fbf), box(-0.5, 1.8, 0.14, 0.4, 0.2, 0.07, 0x78b552), ball(0.6, 2.05, 0.06, 0.35, 0.35, 0.16, 0xe9ecef), ...[[0.2, 1.3], [0.9, 1.5], [0.3, 2.3], [-0.9, 2.35], [0.95, 2.4]].map(([x, y]) => box(x, y, 0.1, 0.07, 0.07, 0.06, 0xfff1c4, { glow: 'light' }))],
  },
  retail: {
    floor: 0xe3cdb4, wall: 0xfdf1ea, accent: 0xe0527a, style: 'planks',
    // Portant de vêtements
    shelf: [...pair(box(1.05, 0, 0, 0.1, 1.9, 0.1, STEEL), box(1.05, 0, 0, 0.1, 0.08, 0.6, STEEL)), box(0, 1.85, 0, 2.2, 0.08, 0.08, STEEL), ...[0xe0527a, 0x8b5cf6, 0x1f8f80, 0xf2b632, 0x3c78c8, 0xf5ead2, 0xd8433f].flatMap((c, i) => [box(-0.84 + i * 0.28, 0.85, 0, 0.2, 0.9, 0.5, c), box(-0.84 + i * 0.28, 1.3, 0, 0.21, 0.35, 0.62, c)])],
    // Mannequin
    centrepiece: [...pedestal(0xe0527a), cyl(0, 0.4, 0, 0.1, 0.4, 0.1, STEEL), cyl(0, 0.75, 0, 0.85, 0.55, 0.6, 0x8b5cf6, { taper: 0.55 }), round(0, 1.2, 0, 0.56, 0.6, 0.4, 0xf5ead2), box(0, 1.55, 0.17, 0.44, 0.13, 0.13, 0xe0527a), ball(0, 1.85, 0, 0.36, 0.42, 0.36, 0xf6d9c4), cyl(0, 2.14, 0, 0.72, 0.07, 0.72, 0xf2b632), cyl(0, 2.18, 0, 0.4, 0.2, 0.4, 0xf2b632)],
    poster: [...picture(0xffd3df, 0xe0527a), box(0, 1.25, 0.1, 0.9, 0.9, 0.08, 0xe0527a), ...[-0.2, 0.2].map((x) => box(x, 2.12, 0.1, 0.07, 0.3, 0.06, WHITE)), box(0, 2.4, 0.1, 0.45, 0.07, 0.06, WHITE), box(0, 1.6, 0.15, 0.45, 0.25, 0.06, WHITE)],
  },
  food: {
    floor: 0xa8604a, wall: 0xfbe9c8, accent: 0xd8433f, style: 'tiles',
    // Four à pain
    shelf: [box(0, 0, 0, 2.2, 1.9, 0.6, 0xb8674e), box(0, 0.75, 0.28, 1.2, 0.7, 0.1, DARK), box(0, 0.8, 0.31, 1, 0.3, 0.1, 0xffa94d, { glow: 'light' }), box(0, 1.85, 0, 2.35, 0.15, 0.7, 0xf6e6d0), ...[-0.7, 0, 0.7].map((x) => round(x, 2, 0, 0.6, 0.3, 0.3, 0xe0a04f)), box(0, 2.3, -0.1, 0.7, 0.6, 0.4, 0x8a4a38)],
    centrepiece: [...pedestal(WOOD), ...[[1.15, 0.5, 0xfff3e2], [0.85, 0.42, 0xffb7cf], [0.55, 0.36, 0xfff3e2]].reduce<{ y: number; prims: Prim[] }>(({ y, prims }, [size, h, color]) => ({ y: y + h, prims: [...prims, cyl(0, y, 0, size, h, size, color), cyl(0, y + h - 0.1, 0, size + 0.07, 0.1, size + 0.07, 0x6b3f2c)] }), { y: 0.43, prims: [] }).prims, ball(0, 1.72, 0, 0.26, 0.26, 0.26, 0xd8433f)],
    poster: [...picture(0x35504a, WOOD), ...[0.7, 1.1, 0.9, 0.6].map((w, i) => box(-0.35, 2.3 - i * 0.27, 0.1, w, 0.08, 0.05, 0xe9f2ec)), ...[0, 1, 2, 3].map((i) => box(0.75, 2.3 - i * 0.27, 0.1, 0.25, 0.08, 0.05, 0xffc531)), box(0, 1.2, 0.1, 0.8, 0.1, 0.05, 0xf2b8a0)],
  },
  media: {
    floor: 0x59506b, wall: 0xe5d9f0, accent: 0xc0265a, style: 'planks',
    // Bornes d'arcade
    shelf: [...pair(box(0.58, 0, 0, 0.95, 2.1, 0.55, 0x7c3aed), box(0.58, 1.15, 0.26, 0.75, 0.6, 0.08, 0x79c0ff, { glow: 'light' }), box(0.58, 0.95, 0.36, 0.85, 0.12, 0.3, DARK), ball(0.4, 1.05, 0.4, 0.13, 0.16, 0.13, 0xd8433f), box(0.72, 1.06, 0.4, 0.1, 0.05, 0.1, 0xffc531), box(0.58, 1.85, 0.27, 0.8, 0.2, 0.08, 0xffc531, { glow: 'light' }))],
    // Caméra sur trépied
    centrepiece: [...[0, 1, 2].map((i): Prim => { const a = (i * Math.PI * 2) / 3; return box(Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35, 0.08, 1.25, 0.08, DARK, { turn: [-Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35] }); }), box(0, 1.2, 0, 0.45, 0.45, 0.8, 0x3a3f4a), { ...cyl(0, 0, 0, 0.36, 0.3, 0.36, DARK, { turn: [Math.PI / 2, 0, 0] }), at: [0, 1.43, 0.52] }, ...[-0.2, 0.28].map((z): Prim => ({ ...cyl(0, 0, 0, 0.5, 0.17, 0.5, DARK, { turn: [0, 0, Math.PI / 2] }), at: [0, 1.88, z] })), box(0.2, 1.55, 0.35, 0.08, 0.08, 0.08, 0xff2a2a, { glow: 'light' })],
    poster: [...picture(0xffc531, DARK), ball(0, 1.4, 0.06, 0.9, 0.9, 0.14, 0xc0265a), box(0, 1.25, 0.12, 1.6, 0.14, 0.06, DARK), box(0, 2.35, 0.12, 1.2, 0.16, 0.06, DARK), cone(0.05, 1.65, 0.13, 0.4, 0.4, 0.07, WHITE, { turn: [0, 0, -Math.PI / 2] })],
  },
  education: {
    floor: 0xa8785a, wall: 0xf3e6cd, accent: 0x7a2e3a, style: 'planks',
    shelf: [...cabinet(0x7a4b2c, 0x6b452d), ...rows(9, (x, y, i) => [box(x, y, 0.22, 0.16, 0.44 + ((i * 5) % 3) * 0.08, 0.34, [0x7a2e3a, 0x2f5fa8, 0x3f6f4a, 0xf2b632, 0x8f6fb0][i % 5])])],
    // Globe
    centrepiece: [cyl(0, 0, 0, 1, 0.12, 1, 0x7a4b2c), cyl(0, 0.12, 0, 0.17, 0.75, 0.17, 0x7a4b2c), ball(0, 0.85, 0, 1.15, 1.15, 1.15, 0x4a8fbf), ball(0.12, 1, 0.16, 0.9, 0.62, 0.9, 0x78b552), ball(-0.08, 0.95, -0.08, 1.12, 0.95, 1.12, 0x4a8fbf), ...[0.2, -0.25].map((x, i) => box(x, 1.3 + i * 0.1, 0.5, 0.3, 0.3, 0.13, 0x78b552)), cyl(0, 1.98, 0, 0.1, 0.17, 0.1, 0xf2c14e)],
    poster: [...picture(0x35504a, WOOD), box(-0.6, 2, 0.1, 0.5, 0.08, 0.05, WHITE), box(-0.6, 1.8, 0.1, 0.08, 0.45, 0.05, WHITE), box(0, 1.9, 0.1, 0.3, 0.07, 0.05, WHITE), box(0, 1.75, 0.1, 0.3, 0.07, 0.05, WHITE), ball(0.6, 1.65, 0.08, 0.5, 0.5, 0.1, WHITE), ball(0.6, 1.73, 0.1, 0.34, 0.34, 0.1, 0x35504a), box(0, 1.3, 0.1, 1.6, 0.05, 0.05, 0xf2b8a0)],
  },
  public: {
    floor: 0xb9a58a, wall: 0xeef0f5, accent: 0x1f3fa0, style: 'tiles',
    shelf: [box(0, 0, 0, 2.2, 2.4, 0.5, 0x8b95a1), ...Array.from({ length: 12 }, (_, i) => { const [x, y] = [-0.72 + (i % 3) * 0.72, 0.12 + Math.floor(i / 3) * 0.57]; return [box(x, y, 0.22, 0.66, 0.5, 0.1, 0xb5bfc9), box(x, y + 0.3, 0.28, 0.25, 0.1, 0.06, WHITE), box(x, y + 0.12, 0.28, 0.2, 0.06, 0.07, DARK)]; }).flat()],
    // Buste et drapeau
    centrepiece: [box(0, 0, 0, 0.8, 1.1, 0.8, 0xe9e2d2), box(0, 1.1, 0, 0.95, 0.1, 0.95, 0xd8cdb8), round(0, 1.2, 0, 0.62, 0.42, 0.4, 0xf5f2ea), round(0, 1.55, 0.02, 0.4, 0.5, 0.42, 0xf5f2ea), round(0, 1.85, -0.03, 0.46, 0.32, 0.46, 0xd8433f), cyl(0.62, 0, -0.35, 0.07, 2.4, 0.07, 0xf2c14e), ...[0x1f3fa0, WHITE, 0xe1252f].map((c, i) => box(0.62 - i * 0.13, 1.35 - i * 0.05, -0.32, 0.13, 0.95, 0.1, c))],
    poster: [...[0x1f3fa0, WHITE, 0xe1252f].map((c, i) => box(-0.76 + i * 0.76, 1.08, 0.05, 0.76, 1.54, 0.1, c)), box(0, 1.6, 0.1, 1.4, 0.35, 0.06, 0xf6eeda), box(0, 1.74, 0.13, 1.1, 0.07, 0.05, 0x1f3fa0)],
  },
  construction: {
    floor: 0x9aa3ad, wall: 0xf3e4c9, accent: 0xf2a03d, style: 'tiles',
    shelf: [box(0, 0.8, 0, 2.2, 0.12, 0.6, WOOD), ...pair(box(0.95, 0, 0, 0.12, 0.8, 0.5, WOOD)), ...[-0.65, 0, 0.65].flatMap((x, i) => [ball(x, 0.92, 0, 0.5, 0.42, 0.5, [0xffc531, WHITE, 0xf2842b][i]), cyl(x, 1.05, 0.05, 0.6, 0.06, 0.62, [0xf2a900, 0xdfe5ea, 0xd96f1e][i])]), box(0, 1.6, -0.2, 2, 0.8, 0.08, 0x2f5fa8), ...[1.8, 2.1].map((y) => box(0, y, -0.15, 1.6, 0.05, 0.05, WHITE)), ...[-0.5, 0.3].map((x) => box(x, 1.75, -0.15, 0.05, 0.5, 0.05, WHITE))],
    // Maquette d'immeuble sous sa grue
    centrepiece: [box(0, 0, 0, 1.5, 0.7, 1.5, WOOD), box(0, 0.7, 0, 1.55, 0.06, 1.55, 0x78b552), box(-0.3, 0.76, -0.2, 0.6, 1.1, 0.6, 0xf1ead8), ...[0, 1, 2].map((i) => box(-0.3, 0.9 + i * 0.33, -0.2, 0.62, 0.17, 0.62, 0x9fdcf0, { glow: 'light' })), box(0.45, 0.76, 0.35, 0.1, 1.5, 0.1, 0xf2a03d), box(0.05, 2.2, 0.35, 1.2, 0.08, 0.08, 0xf2a03d), box(-0.4, 1.95, 0.35, 0.04, 0.25, 0.04, DARK), box(0.2, 0.76, 0.5, 0.3, 0.2, 0.25, 0xa8604a)],
    poster: [...picture(0x2f5fa8, WOOD), box(-0.2, 1.3, 0.1, 1.1, 0.05, 0.05, WHITE), box(-0.75, 1.3, 0.1, 0.05, 0.75, 0.05, WHITE), box(0.35, 1.3, 0.1, 0.05, 0.75, 0.05, WHITE), box(-0.48, 2.17, 0.1, 0.7, 0.05, 0.05, WHITE, { turn: [0, 0, 0.5] }), box(0.08, 2.17, 0.1, 0.7, 0.05, 0.05, WHITE, { turn: [0, 0, -0.5] }), box(-0.2, 1.3, 0.1, 0.25, 0.4, 0.05, WHITE), box(0.8, 1.4, 0.1, 0.3, 0.05, 0.05, 0xffc531)],
  },
  transport: {
    floor: 0xa9a49a, wall: 0xe3ecf3, accent: 0x2f6fb0, style: 'tiles',
    shelf: [...cabinet(0xf2a03d, 0x59626f), ...rows(3, (x, y, i) => [box(x, y, 0.2, 0.52, 0.38 + (i % 2) * 0.16, 0.4, [0xc99a62, 0xb98850, 0xd9b48a][i % 3]), box(x, y, 0.2, 0.1, 0.4 + (i % 2) * 0.16, 0.42, 0xe9d3ad)])],
    // Petit train sur son rail
    centrepiece: [box(0, 0, 0, 1.5, 0.75, 0.9, 0x4b5f70), box(0, 0.75, 0, 1.55, 0.06, 0.95, 0x78b552), ...[-0.2, 0.2].map((z) => box(0, 0.81, z, 1.5, 0.06, 0.06, STEEL)), box(-0.35, 0.95, 0, 0.62, 0.42, 0.42, 0xf4f5f6), box(-0.35, 1.13, 0, 0.64, 0.13, 0.44, 0x2f6fb0), box(0.35, 0.95, 0, 0.6, 0.42, 0.42, 0x2f6fb0), box(0.6, 1.05, 0, 0.17, 0.3, 0.38, 0x9fdcf0, { glow: 'light' }), ...[-0.55, -0.15, 0.2, 0.5].flatMap((x) => [-1, 1].map((s): Prim => ({ ...cyl(0, 0, 0, 0.17, 0.07, 0.17, DARK, { turn: [Math.PI / 2, 0, 0] }), at: [x, 0.95, s * 0.21] })))],
    poster: [...picture(0xf4f5f6, 0x2f6fb0), ...[[0xd8433f, 2.2], [0x2f9e8f, 1.85], [0xf2b632, 1.5]].flatMap(([c, y]) => [box(0, y, 0.1, 1.9, 0.08, 0.05, c), ...[-0.8, -0.2, 0.35, 0.8].map((x) => box(x, y - 0.03, 0.12, 0.14, 0.14, 0.06, WHITE)), ...[-0.8, -0.2, 0.35, 0.8].map((x) => box(x, y, 0.14, 0.07, 0.07, 0.06, c))])],
  },
};

const ACCENTS = [0x3f8f8a, 0xc24a35, 0x3c78c8, 0x7a5bb0, 0xb8741e];

/** Couleur d'une entreprise, à l'accueil comme sur ses dossiers : la sienne si elle est connue, sinon celle de son secteur. */
export function accentOf({ key, industry, brand }: Pick<Company, 'key' | 'industry' | 'brand'>): number {
  const own = brand && ('landmark' in brand.look ? brand.look.paint?.accent : brand.look.accent);
  return own ?? (industry ? INTERIORS[industry].accent : ACCENTS[(seedOf(key) >>> 3) % ACCENTS.length]);
}
