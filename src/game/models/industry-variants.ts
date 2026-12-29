import type { Industry } from '../industries';
import { ball, box, cone, cyl, mix, pair, place, prism, round, type Prim } from '../core/model';
import { LIGHTS, allSides, awning, door, facade, planter, windowAt } from './buildings';
import { DARK, STEEL, WHITE, bands, base, lobby, roof, shopfront, storeys, type Draft, type Look } from './industry-parts';

type Build = (look: Look) => Draft;
const GOLD = 0xf2c14e;
const GLOW = { glow: 'light' } as const;
const GLASS = { glow: 'window' } as const;

/** Lignes d'une image, un carré par lettre : `at` place le coin en bas à gauche, à `z`. */
const pixels = (rows: readonly string[], colors: Readonly<Record<string, number>>, unit: number, [x, y, z]: readonly [number, number, number], glow = false): Prim[] => rows.flatMap((row, j) => {
  const prims: Prim[] = [];
  for (let i = 0; i < row.length;) {
    let end = i + 1;
    while (end < row.length && row[end] === row[i]) end++;
    if (row[i] !== '.') prims.push(box(x + ((i + end) / 2) * unit, y + (rows.length - 1 - j) * unit, z, (end - i) * unit, unit, 0.25, colors[row[i]], glow ? GLOW : {}));
    i = end;
  }
  return prims;
});

/** Deux autres allures par secteur : à chaque fois, un volume que l'on ne confond avec aucun autre. */
export const VARIANTS: Readonly<Record<Industry, readonly [Build, Build]>> = {
  tech: [
    // Centre de données : murs aveugles, diodes et ventilateurs
    ({ extra, tint }) => {
      const [w, d, front] = [11, 9, 4.5];
      const top = 5.5 + extra * 1.5;
      const accent = [0x22c55e, 0x38bdf8, 0xa855f7][tint];
      return {
        width: w, depth: d, walls: top, height: top + 2, accent, sign: { y: 3.5, width: 6.5 },
        model: [
          ...base(w, d), box(0, 0, 0, w, top, d, 0x2a3142), box(0, top - 0.25, 0, w + 0.25, 0.5, d + 0.25, accent, GLOW),
          // Baies de serveurs, sur les quatre faces
          ...[0, 1, 2, 3].flatMap((turn) => {
            const [long, deep] = turn % 2 ? [d, w / 2] : [w, front];
            const bays = [-1.5, -0.5, 0.5, 1.5].map((k) => k * (long / 4.4)).filter((x) => turn > 0 || Math.abs(x) > 2);
            return place(bays.flatMap((x) => [box(x, 0.5, deep, 1.5, top - 1.25, 0.5, 0x1b2130), ...Array.from({ length: Math.floor((top - 1.75) / 0.5) }, (_, i) => box(x - 0.25 + (((i * 7) % 3) - 1) * 0.25, 0.75 + i * 0.5, deep + 0.25, 0.75, 0.25, 0.25, (i + Math.round(x)) % 4 === 0 ? 0xffa657 : accent, GLOW))]), 0, 0, 0, (turn * Math.PI) / 2);
          }),
          box(0, top + 0.25, 0, w - 0.5, 0.25, d - 0.5, 0x59626f), ...[-3.5, 0, 3.5].flatMap((x) => [-2.25, 2].flatMap((z) => [box(x, top + 0.5, z, 2.75, 1.25, 2.75, 0xc9ced4), cyl(x, top + 1.75, z, 2.25, 0.25, 2.25, 0x37414f), box(x, top + 1.8, z, 2, 0.25, 0.25, WHITE), box(x, top + 1.8, z, 0.25, 0.25, 2, WHITE)])),
          ...lobby(front, accent),
        ],
      };
    },
    // Cubes empilés de travers, comme un jeu de construction
    ({ extra, tint, rand }) => {
      const [w, d, front] = [10, 8.5, 4.25];
      const palette = [[0x4285f4, 0xea4335, 0xfbbc05], [0x14b8a6, 0xf97316, 0x6366f1], [0xec4899, 0x22c55e, 0x0ea5e9]][tint];
      const cubes = [[0, 0, w, d], [-0.75, 0, 9, 7.5], [1, -0.5, 7.5, 7], [-0.5, 0, 6.5, 6]].slice(0, 3 + Math.min(1, extra));
      const top = cubes.length * 3.25;
      return {
        width: w, depth: d, walls: 3.25, height: top + 0.5, accent: palette[0], sign: { y: 3.5, width: 7, out: 0.25 }, board: [0, top + 1, 0],
        model: [
          ...base(w, d),
          ...cubes.flatMap(([x, z, cw, cd], i): Prim[] => [
            box(x, i * 3.25, z, cw, 3.25, cd, i === 0 ? 0xf4f6f8 : palette[(i - 1) % 3]), ...place(i === 0 ? allSides(cw, cd, [0.75], { frame: palette[0], open: true }, rand) : [...allSides(cw, cd, [0.75], { frame: WHITE, open: true, height: 1.75 }, rand, false)], x, i * 3.25, z, 0),
            box(x, i * 3.25 + 3.1, z, cw + 0.25, 0.25, cd + 0.25, WHITE),
          ]),
          ...shopfront(w, front, palette[0], 1.75), ball(cubes.length > 3 ? 1 : 2.5, top + 0.25, 0, 1.75, 1.75, 1.75, palette[2], GLOW), ...lobby(front, palette[0]), ...planter(w / 2 - 1, front + 0.6, palette[1]),
        ],
      };
    },
  ],
  telecom: [
    // Téléport : une parabole immense tournée vers le ciel
    ({ extra, tint, rand }) => {
      const [w, d, front] = [10.5, 9, 4.5];
      const top = 3.5 + extra * 3;
      const accent = [0x2563eb, 0xf97316, 0x0f9f8f][tint];
      const tilt = { turn: [0.75, 0, 0] } as const;
      return {
        width: w, depth: d, walls: top, height: top + 8, accent, sign: { y: 2.85, width: 7 }, board: [-3.25, top + 0.75, 3],
        model: [
          ...base(w, d), box(0, 0, 0, w, top, d, 0xeef1f4), ...allSides(w, d, storeys(1 + extra), { frame: accent, open: true }, rand), ...pair(...windowAt(w / 2 - 1.75, 1, front, { frame: accent, open: true, light: LIGHTS[1] })), ...roof(w, d, top, accent),
          cyl(0.5, top + 0.5, -1, 2.75, 1.5, 2.75, 0x59626f), cyl(0.5, top + 2, -1, 1.5, 1.75, 1.5, STEEL),
          cyl(0.5, top + 3.5, -0.5, 7.5, 0.5, 7.5, 0xf4f5f6, tilt), cyl(0.5, top + 4, -0.2, 6, 0.5, 6, 0xdfe5ea, tilt), cyl(0.5, top + 4.4, 0.1, 3.5, 0.5, 3.5, 0xc3ccd4, tilt),
          cyl(0.5, top + 4.75, 1.25, 0.25, 3, 0.25, STEEL, tilt), ball(0.5, top + 6.75, 2.25, 1, 1, 1, 0xd8433f, GLOW),
          ...door(front, accent, true),
        ],
      };
    },
    // Tour de télévision : une boule au bout d'une aiguille
    ({ extra, tint, rand }) => {
      const [w, d, front] = [10, 8.5, 4.25];
      const top = 3.75;
      const accent = [0xd8433f, 0x7c3aed, 0x0284c7][tint];
      const high = 13 + extra * 2;
      return {
        width: w, depth: d, walls: top, height: top + 0.75, accent, sign: { y: 2.85, width: 7 }, board: [-3, top + 0.75, 2],
        model: [
          ...base(w, d), box(0, 0, 0, w, top, d, 0xe4e0d8), ...allSides(w, d, [1], { frame: WHITE, open: true }, rand), ...pair(...windowAt(w / 2 - 1.75, 1, front, { frame: WHITE, open: true, light: LIGHTS[1] })), ...roof(w, d, top, accent),
          cyl(1, top, -1, 3, 3, 3, 0xd3cec3, { taper: 0.6 }), cyl(1, top + 3, -1, 1.75, high - 6.5, 1.75, 0xe4e0d8, { taper: 0.75 }),
          ball(1, high - 2.5, -1, 5, 5, 5, 0xc9d3dc), cyl(1, high - 0.5, -1, 5.25, 1, 5.25, accent), cyl(1, high - 0.25, -1, 5.5, 0.5, 5.5, 0xffe0a3, GLASS),
          ...Array.from({ length: 5 }, (_, i) => cyl(1, high + 2.5 + i * 1.25, -1, 0.75 - i * 0.1, 1.25, 0.75 - i * 0.1, i % 2 ? WHITE : 0xd8433f)), ball(1, high + 8.75, -1, 0.5, 0.5, 0.5, 0xff5a4a, GLOW),
          ...door(front, accent, true),
        ],
      };
    },
  ],
  finance: [
    // Banque à colonnes, et sa pièce d'or
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11, 8.5, 4.25];
      const top = 5.75 + extra * 1.25;
      const accent = [0x1f5f4a, 0x1f3a5f, 0x6a2f3a][tint];
      const coin = { turn: [Math.PI / 2, 0, 0] } as const;
      return {
        width: w, depth: d, walls: top, height: top + 5.5, accent, sign: { y: top - 0.25, width: 8, out: 1.5 },
        model: [
          ...base(w, d, 0xcfc6b4), box(0, 0, 0, w, top, d - 0.5, 0xefe6d2), ...place(allSides(w, d - 0.5, [1.25, 4.25].slice(0, top > 6.5 ? 2 : 1), { frame: WHITE, open: true, height: 2 }, rand), 0, 0, 0),
          ...pair(cyl(1.75, 0.25, front + 0.75, 1, top - 0.5, 1, WHITE), cyl(3.25, 0.25, front + 0.75, 1, top - 0.5, 1, WHITE), cyl(4.75, 0.25, front + 0.75, 1, top - 0.5, 1, WHITE), box(4.75, 0, front + 0.75, 1.25, 0.25, 1.25, 0xdccfb2), box(3.25, 0, front + 0.75, 1.25, 0.25, 1.25, 0xdccfb2), box(1.75, 0, front + 0.75, 1.25, 0.25, 1.25, 0xdccfb2)),
          box(0, top - 0.25, 0.25, w + 0.5, 1.5, d + 1, 0xf5efe2), prism(0, top + 1.25, 0.25, d + 1, 2, w + 0.75, accent, { turn: [0, Math.PI / 2, 0] }),
          cyl(0, top + 4.25, 1, 4, 0.75, 4, GOLD, coin), cyl(0, top + 4.25, 1.2, 3.25, 0.75, 3.25, 0xffdc7a, coin),
          // Un euro sur la pièce
          box(-0.4, top + 3.5, 1.6, 0.25, 1.5, 0.25, 0xb8862a), box(0.15, top + 5, 1.6, 0.9, 0.25, 0.25, 0xb8862a), box(0.15, top + 3.25, 1.6, 0.9, 0.25, 0.25, 0xb8862a), box(-0.2, top + 4.4, 1.6, 1.1, 0.25, 0.25, 0xb8862a), box(-0.2, top + 3.9, 1.6, 1.1, 0.25, 0.25, 0xb8862a),
          ...door(front - 0.25, accent, true),
        ],
      };
    },
    // Gratte-ciel en gradins, comme à New York dans les années trente
    ({ extra, tint, rand }) => {
      const [w, d, front] = [10.5, 9, 4.5];
      const stone = [0xe3d3b5, 0xc9b7a0, 0xd9dde2][tint];
      const accent = [0x8a6a2f, 0x2b3f5c, 0x1f6f6a][tint];
      const steps = [[w, d, 7], [8.5, 7.5, 6 + extra * 3], [6.5, 6, 5], [4, 4, 3]] as const;
      const starts = steps.map((_, i) => steps.slice(0, i).reduce((sum, [, , h]) => sum + h, 0));
      const top = starts[3] + 3;
      return {
        width: w, depth: d, walls: 7, height: top + 5, accent, sign: { y: 3.75, width: 7.5 }, board: [0, 8, 3.75],
        model: [
          ...base(w, d), ...steps.flatMap(([sw, sd, h], i): Prim[] => [
            box(0, starts[i], 0, sw, h, sd, stone), box(0, starts[i] + h - 0.25, 0, sw + 0.25, 0.5, sd + 0.25, i % 2 ? accent : GOLD),
            // Fenêtres en colonnes, d'un trait
            ...[0, 1, 2, 3].flatMap((turn) => {
              const [long, deep] = turn % 2 ? [sd, sw / 2] : [sw, sd / 2];
              const count = Math.floor((long - 1) / 1.5);
              return place(Array.from({ length: count }, (_, n) => (n - (count - 1) / 2) * 1.5).filter((x) => i > 0 || turn > 0 || Math.abs(x) > 2).map((x) => box(x, starts[i] + 0.75, deep, 0.75, h - 1.75, 0.25, rand() < 0.4 ? 0xffe0a3 : 0x7fa8bd, GLASS)), 0, 0, 0, (turn * Math.PI) / 2);
            }),
          ]),
          cone(0, top, 0, 3, 3, 3, GOLD), cyl(0, top + 2, 0, 0.25, 4, 0.25, STEEL), ball(0, top + 6, 0, 0.5, 0.5, 0.5, 0xff5a4a, GLOW),
          ...lobby(front, accent),
        ],
      };
    },
  ],
  health: [
    // Laboratoire : une fiole géante qui bouillonne
    ({ extra, tint, rand }) => {
      const [w, d, front] = [10.5, 9, 4.5];
      const levels = 1 + extra;
      const top = levels * 3 + 0.75;
      const accent = [0x2f9ec4, 0x8b5cf6, 0x2fae6b][tint];
      const potion = [0x7ee787, 0xffa94d, 0xff8fab][tint];
      return {
        width: w, depth: d, walls: top, height: top + 7, accent, sign: { y: 2.9, width: 7 }, board: [-3.25, top + 0.75, 3],
        model: [
          ...base(w, d), box(0, 0, 0, w, top, d, 0xf7fbfc), ...bands(w, d, storeys(levels - 1, 4.25), WHITE, rand, 0xbfe6ee), ...allSides(w, d, [0.75], { frame: accent, open: true }, rand), ...shopfront(w, front, accent, 1.75), ...roof(w, d, top, accent, 0xb7c3c6),
          // Erlenmeyer : liquide, verre et col
          cyl(1, top + 0.5, -0.75, 5.5, 2.25, 5.5, potion, { taper: 0.72, glow: 'light' }), cyl(1, top + 2.75, -0.75, 4, 2, 4, 0xd7eef5, { taper: 0.42 }), cyl(1, top + 4.75, -0.75, 1.75, 1.5, 1.75, 0xd7eef5), cyl(1, top + 6.25, -0.75, 2.25, 0.5, 2.25, WHITE),
          ...[[0, 1.4, 1.6], [2, 2, 1.1], [-0.6, 0.9, 1.75]].map(([x, y, z]) => ball(1 + x * 0.8, top + 0.5 + y, z, 0.5, 0.5, 0.5, WHITE, GLOW)),
          // Trois tubes à essai
          box(-3.25, top + 0.5, -2, 2.5, 1.25, 1, 0xc79a63), ...[-4, -3.25, -2.5].map((x, i) => cyl(x, top + 0.75, -2, 0.5, 2 + i * 0.25, 0.5, [0xff8fab, 0x79c0ff, 0xffd166][i], GLOW)),
          ...lobby(front, accent), ...planter(w / 2 - 1, front + 0.6, accent),
        ],
      };
    },
    // Hôpital : deux ailes, un porche d'ambulances et un cœur
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11.5, 9, 4.5];
      const levels = 2 + extra;
      const top = levels * 3 + 0.5;
      const accent = [0xd8433f, 0x2f6fd8, 0xe0527a][tint];
      const options = { frame: 0xb9d6de, open: true };
      const heart = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
      return {
        width: w, depth: d, walls: top, height: top + 3, accent, sign: { y: 3.6, width: 5.5, out: 0.5 },
        model: [
          ...base(w, d), box(0, 0, -1.5, w, top, 6, 0xf4f1ea), ...pair(box(4, 0, 1.75, 3.5, top - 3, 5.5, 0xfaf8f3), box(4, top - 3, 1.75, 3.75, 0.5, 5.75, accent), ...storeys(levels - 1).flatMap((y) => windowAt(4, y, front, { ...options, light: LIGHTS[1], width: 1.75 }))),
          ...place(facade(9, w / 2, storeys(levels - 1), options, rand), 0, 0, 0, Math.PI / 2), ...place(facade(9, w / 2, storeys(levels - 1), options, rand), 0, 0, 0, -Math.PI / 2), ...place(facade(w, front, storeys(levels), options, rand), 0, 0, 0, Math.PI),
          ...place(facade(4.5, 1.5, [top - 2.5], options, rand), 0, 0, 0), box(0, top, -1.5, w + 0.5, 0.5, 6.5, accent), box(0, top + 0.3, -1.5, w - 0.5, 0.25, 5.5, 0xb7c3c6),
          box(0, 0, 2.5, 4.5, 3.25, 4, 0xe9f3f5), box(0, 3.25, 2.75, 5, 0.5, 4.5, accent), ...pixels(heart, { X: 0xff4d5e }, 0.5, [-1.75, top + 0.5, 0.25], true), box(0, top + 0.5, 0, 0.5, 0.5, 0.5, STEEL),
          ...lobby(front, accent), ...planter(4.25, front + 0.6, accent), ...planter(-4.25, front + 0.6, accent),
        ],
      };
    },
  ],
  energy: [
    // Centrale : deux tours de refroidissement
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11, 9, 4.5];
      const top = 3.75;
      const accent = [0x2f8fb0, 0xf2a03d, 0x4d9f4a][tint];
      const high = 8 + extra * 1.5;
      const tower = (x: number, z: number, h: number): Prim[] => [cyl(x, 0, z, 5, h * 0.6, 5, 0xe3e0d8, { taper: 0.68 }), cyl(x, h * 0.6, z, 3.4, h * 0.4, 3.4, 0xeeebe4, { taper: 1.22 }), cyl(x, h - 0.75, z, 4.25, 0.5, 4.25, accent), cyl(x, h, z, 3.25, 0.25, 3.25, 0x6d7280)];
      return {
        width: w, depth: d, walls: top, height: top + 0.75, accent, sign: { y: 2.85, width: 7 }, board: [0, top + 0.75, 2.75], chimney: [2.75, high + 0.25, -1.75],
        model: [
          ...base(w, d), ...tower(2.75, -1.75, high), ...tower(-2.75, -1.75, high - 1.25),
          box(0, 0, 2.5, w - 0.5, top, 4, 0xf1efe4), ...pair(...windowAt(w / 2 - 2, 1, front, { frame: accent, open: true, light: LIGHTS[1] })), ...place(facade(3.5, w / 2 - 0.25, [1], { frame: accent, open: true }, rand), 0, 0, 2.5, Math.PI / 2), ...place(facade(3.5, w / 2 - 0.25, [1], { frame: accent, open: true }, rand), 0, 0, 2.5, -Math.PI / 2),
          box(0, top, 2.5, w, 0.5, 4.5, accent), box(0, top + 0.3, 2.5, w - 1, 0.25, 3.5, 0x9a958c), ...door(front, accent, true),
        ],
      };
    },
    // Une pile géante, chargée presque à bloc
    ({ extra, tint, rand }) => {
      const [w, d, front] = [10, 8.5, 4.25];
      const top = 8.5 + extra * 1.5;
      const accent = [0x4fbf5f, 0xf2b632, 0x2fb5c9][tint];
      const bolt = ['...XX', '..XX.', '.XXXX', '...XX', '..XX.', '..X..'];
      const bars = 3 + Math.min(1, extra);
      return {
        width: w, depth: d, walls: 3.5, height: top + 1.75, accent, sign: { y: 3.25, width: 7 },
        model: [
          ...base(w, d), box(0, 0, 0, w, 3.75, d, 0x32394a), ...allSides(w, d, [1], { frame: accent, open: true }, rand), ...shopfront(w, front, accent, 1.75), box(0, 3.75, 0, w + 0.5, 0.5, d + 0.5, STEEL),
          box(0, 4.25, 0, w - 1, top - 4.25, d - 1, 0x3d465a), ...Array.from({ length: bars }, (_, i) => box(0, 4.75 + i * ((top - 5) / 5), 0, w - 0.5, (top - 5) / 5 - 0.25, d - 0.5, accent, GLOW)),
          box(0, top, 0, w, 0.5, d, STEEL), box(0, top + 0.5, 0, 4, 1.25, 3.5, 0xc9ced4), ...pixels(bolt, { X: 0xfff6d0 }, 0.5, [-1.25, 4.75, front + 0.1], true),
          ...door(front, accent, true),
        ],
      };
    },
  ],
  factory: [
    // Silos, cuves et tuyaux
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11, 9, 4.5];
      const top = 3.75;
      const accent = [0x3c78c8, 0xf2842b, 0x2f9e8f][tint];
      const high = 7.5 + extra * 1.5;
      const silo = (x: number, z: number, h: number, size: number): Prim[] => [cyl(x, 0, z, size, h, size, 0xd5dade), ...[0.3, 0.6].map((k) => cyl(x, h * k, z, size + 0.25, 0.25, size + 0.25, accent)), ball(x, h - size / 4, z, size, size / 2, size, 0xb5bfc9)];
      return {
        width: w, depth: d, walls: top, height: top + 0.75, accent, sign: { y: 2.85, width: 6.5 }, board: [-2.75, top + 0.75, 2.5], chimney: [-4.25, high + 2.5, -3],
        model: [
          ...base(w, d), box(0, 0, 1.75, w, top, 5.5, 0xc9ced4), ...pair(...windowAt(w / 2 - 1.75, 1, front, { frame: accent, open: true, light: LIGHTS[1] })), ...[1, -1].flatMap((s) => place(windowAt(0, 1, w / 2, { frame: accent, open: true, light: LIGHTS[0], width: 2 }), 0, 0, 1.75, (s * Math.PI) / 2)), box(0, top, 1.75, w + 0.5, 0.5, 6, accent), box(0, top + 0.3, 1.75, w - 0.5, 0.25, 5, 0x9a958c),
          ...silo(4, -2.5, high, 3), ...silo(1, -2.5, high - 1, 3), ...silo(-1.75, -2.75, high - 2.5, 2.5),
          // Tuyaux d'une cuve à l'autre
          box(2.5, high - 2.25, -1, 3, 0.5, 0.5, 0xf2b632), box(-0.25, high - 3.5, -1.25, 3, 0.5, 0.5, 0xd8433f), box(2.5, top + 0.5, 0, 0.5, high - top - 2.25, 0.5, 0xf2b632), box(2.5, high - 2.25, -0.5, 0.5, 0.5, 1.5, 0xf2b632),
          cyl(-4.25, 0, -3, 1.25, high + 2.25, 1.25, 0xb5bfc9, { taper: 0.75 }), ...[0.55, 0.85].map((k) => cyl(-4.25, high * k, -3, 1.25, 0.5, 1.25, 0xd8433f)), ...(rand() < 2 ? [box(1.5, top + 0.5, 2.5, 1.75, 1, 1.75, STEEL)] : []),
          ...door(front, accent, true),
        ],
      };
    },
    // Atelier moderne : un grand engrenage et un bras de robot
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11, 9, 4.5];
      const top = 4.5 + extra * 1.5;
      const accent = [0xf97316, 0xeab308, 0xd8433f][tint];
      const flat = { turn: [Math.PI / 2, 0, 0] } as const;
      const [gx, gy] = [-2, top + 3];
      return {
        width: w, depth: d, walls: top, height: top + 5.5, accent, sign: { y: 3.25, width: 7 },
        model: [
          ...base(w, d), box(0, 0, 0, w, top, d, 0x4a5568), ...[-4, -2, 0, 2, 4].flatMap((x) => [box(x, 0.5, -front, 0.5, top - 1, 0.5, 0x37414f)]), ...allSides(w, d, [1], { frame: accent, open: true, height: 1.75 }, rand), ...pair(box(3.75, 0, front, 2.75, 2.75, 0.5, 0xdfe5ea), ...[0.75, 1.5, 2.25].map((y) => box(3.75, y, front + 0.05, 2.75, 0.25, 0.5, 0xb5bfc9))), ...roof(w, d, top, accent),
          // L'engrenage
          cyl(gx, gy, -1, 4.25, 0.75, 4.25, 0xb5bfc9, flat), ...Array.from({ length: 8 }, (_, i) => box(gx + Math.sin((i * Math.PI) / 4) * 2.25, gy + Math.cos((i * Math.PI) / 4) * 2.25 - 0.4, -1, 0.9, 0.9, 0.75, 0xb5bfc9, { turn: [0, 0, -(i * Math.PI) / 4] })), cyl(gx, gy, -0.8, 1.75, 0.75, 1.75, accent, flat), box(gx, top + 0.5, -1, 1, 0.75, 1, 0x37414f),
          // Le bras
          cyl(3, top + 0.5, 0.5, 2, 0.75, 2, 0x37414f), box(3, top + 1.25, 0.5, 0.75, 2.75, 0.75, accent, { turn: [0, 0, -0.25] }), ball(3.5, top + 3.5, 0.5, 1, 1, 1, 0x37414f), box(2.5, top + 3.9, 0.5, 2.75, 0.75, 0.75, accent, { turn: [0, 0, -0.3] }), ball(1.25, top + 4, 0.5, 0.75, 0.75, 0.75, 0x37414f), ...[-0.3, 0.3].map((x) => box(1.25 + x, top + 3.1, 0.5, 0.25, 1, 0.5, STEEL)),
          ...door(front, accent, true),
        ],
      };
    },
  ],
  aerospace: [
    // Tour de contrôle, et un avion prêt à décoller du toit
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11, 9, 4.5];
      const top = 3.75;
      const accent = [0x2f6fd8, 0xf2842b, 0x0f9f8f][tint];
      const high = 8.5 + extra * 1.5;
      const y = top + 2;
      return {
        width: w, depth: d, walls: top, height: top + 0.75, accent, sign: { y: 2.85, width: 7 }, board: [4, high + 3.25, -2.25],
        model: [
          ...base(w, d), box(0, 0, 0, w, top, d, 0xeef1f4), ...allSides(w, d, [1], { frame: accent, open: true }, rand), ...pair(...windowAt(w / 2 - 1.75, 1, front, { frame: accent, open: true, light: LIGHTS[1] })), ...roof(w, d, top, accent, 0x6d7280),
          cyl(4, top, -2.25, 1.75, high - top, 1.75, 0xdfe5ea), cyl(4, high, -2.25, 2.5, 1.75, 2.5, 0x9fdcf0, { taper: 1.35, glow: 'window' }), cyl(4, high + 1.75, -2.25, 3.75, 0.5, 3.75, accent), cyl(4, high - 0.25, -2.25, 2.75, 0.25, 2.75, accent), cyl(4, high + 2.25, -2.25, 0.25, 2, 0.25, 0xd8433f),
          // L'avion, nez vers la rue
          ...pair(box(0.75, top + 0.5, 1, 0.25, 1.5, 0.25, STEEL)), round(-1.5, y, 0.25, 1.75, 1.75, 6.75, WHITE), box(-1.5, y + 0.5, 0.25, 7, 0.25, 1.75, 0xdfe5ea), box(-1.5, y + 0.5, -2.75, 3, 0.25, 1, accent), box(-1.5, y + 1.25, -2.75, 0.25, 1.75, 1.25, accent), box(-1.5, y + 1, 2.75, 1.25, 0.5, 0.5, 0x37414f), ...[-3.5, 0.5].map((x) => cyl(x, y - 0.1, 0.75, 0.75, 1.25, 0.75, accent, { turn: [Math.PI / 2, 0, 0] })), box(-1.5, y + 0.9, 0.5, 1.9, 0.25, 4, accent),
          ...door(front, accent, true),
        ],
      };
    },
    // Planétarium : un dôme étoilé, et Saturne au-dessus
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11, 9, 4.5];
      const top = 3.75;
      const accent = [0x6d5bd0, 0x2f6fd8, 0xc0567a][tint];
      const planet = [0xf2b36b, 0xe98f5a, 0xf2d06b][tint];
      const py = top + 6 + extra;
      const ring = { turn: [0.35, 0, 0.25] } as const;
      return {
        width: w, depth: d, walls: top, height: py + 3, accent, sign: { y: 2.85, width: 7 },
        model: [
          ...base(w, d), box(0, 0, 0, w, top, d, 0xe6e3f0), ...allSides(w, d, [1], { frame: accent, open: true }, rand), ...pair(...windowAt(w / 2 - 1.75, 1, front, { frame: accent, open: true, light: LIGHTS[1] })), ...roof(w, d, top, accent),
          cyl(0, top + 0.5, -0.25, 8, 0.75, 8, WHITE), ball(0, top - 2.75, -0.25, 7.75, 7.75, 7.75, 0x26305a),
          ...Array.from({ length: 16 }, (_, i) => {
            const [a, h] = [i * 2.4, 0.3 + rand() * 1.1];
            return ball(Math.sin(a) * Math.cos(h) * 3.9, top + 1 + Math.sin(h) * 3.8, -0.25 + Math.cos(a) * Math.cos(h) * 3.9, 0.3, 0.3, 0.3, 0xfff1c4, GLOW);
          }),
          cyl(0, top + 4.75, -0.25, 0.5, py - top - 4.5, 0.5, STEEL), ball(0, py, -0.25, 2.75, 2.75, 2.75, planet), cyl(0, py + 1.25, -0.25, 5, 0.25, 5, 0xe8d6a8, ring), cyl(0, py + 1.3, -0.25, 3.75, 0.3, 3.75, accent, ring), ball(0, py, -0.25, 2.75, 2.75, 2.75, planet),
          ...door(front, accent, true),
        ],
      };
    },
  ],
  retail: [
    // Supermarché : tout en longueur, un caddie plein sur le toit
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11.5, 9, 4.5];
      const top = 4.75 + extra * 1.25;
      const accent = [0xd8433f, 0x2f8f4f, 0x2f6fd8][tint];
      const y = top + 1.5;
      return {
        width: w, depth: d, walls: top, height: top + 5, accent, sign: { y: 3.5, width: 7.5 }, board: [-3.75, top + 0.75, 2],
        model: [
          ...base(w, d), box(0, 0, 0, w, top, d, 0xf3efe6), box(0, 3.25, 0, w + 0.25, 1.25, d + 0.25, accent), ...allSides(w, d, [0.75], { frame: WHITE, open: true, height: 1.75 }, rand), ...pair(...windowAt(w / 2 - 2, 0.5, front, { frame: accent, open: true, light: LIGHTS[1], width: 2.75, height: 2 })), ...roof(w, d, top, accent),
          // Le caddie
          ...[-1.25, 1.75].flatMap((x) => [-1.5, 0.25].map((z) => ball(x + 0.75, top + 0.5, z - 0.25, 0.75, 0.75, 0.75, DARK))), box(1, top + 1.25, -1, 4, 0.25, 2.5, STEEL), box(1, y, -2.25, 4.5, 2, 0.25, 0xc9ced4), box(1, y, 0.25, 4.5, 2, 0.25, 0xc9ced4), box(3.25, y, -1, 0.25, 2, 2.75, 0xc9ced4), box(-1.25, y, -1, 0.25, 2, 2.75, 0xc9ced4), ...[0.5, 1.25].flatMap((h) => [box(1, y + h, 0.3, 4.5, 0.25, 0.25, STEEL)]), box(-2, y + 2, -1, 1.25, 0.25, 0.25, STEEL), box(-2.5, y + 2, -1, 0.5, 0.5, 2.75, accent),
          box(0, y, -1, 1.25, 2.75, 1.25, 0xf2b632), box(1.5, y, -1.25, 1, 3, 1, 0x79c0ff), ball(2.4, y + 1.25, -0.5, 1.25, 1.25, 1.25, 0xd8433f), ball(0.75, y + 1.5, -0.25, 1, 1, 1, 0x78b552), cyl(2.5, y + 0.5, -1.75, 0.5, 3, 0.5, 0xe0a04f),
          ...lobby(front, accent),
        ],
      };
    },
    // Un paquet cadeau, ruban compris
    ({ extra, tint, rand }) => {
      const [w, d, front] = [10, 8.5, 4.25];
      const top = 6.5 + extra * 1.5;
      const accent = [0xe0527a, 0x7c3aed, 0x1f8f80][tint];
      const ribbon = [0xffd166, 0xff8fab, 0xfff1c4][tint];
      const loop = (s: number): Prim[] => [ball(s * 1.6, top + 1, 0, 2.75, 1.75, 1.5, ribbon, { turn: [0, 0, s * 0.35] }), ball(s * 1.7, top + 1.35, 0.35, 1.5, 0.9, 1, mix(ribbon, accent, 0.45), { turn: [0, 0, s * 0.35] }), box(s * 1.25, top + 0.5, 1.5, 0.75, 0.25, 2.5, ribbon, { turn: [0, s * 0.5, 0] })];
      return {
        width: w, depth: d, walls: top, height: top + 3, accent, sign: { y: 3.35, width: 7, out: 0.15 },
        model: [
          ...base(w, d), box(0, 0, 0, w, top, d, accent), ...allSides(w, d, storeys(top > 7 ? 2 : 1, 1), { frame: WHITE, open: true, height: 1.75 }, rand), ...shopfront(w, front, WHITE, 2),
          // Pois
          ...Array.from({ length: 10 }, (_, i) => box(-4 + (i % 5) * 2, 4.75 + Math.floor(i / 5) * 1.25, front, 0.5, 0.5, 0.25, mix(accent, WHITE, 0.55))),
          box(0, top - 0.75, 0, w + 0.75, 1.25, d + 0.75, mix(accent, WHITE, 0.18)), box(0, 4.5, 0, 1.5, top - 4.5, d + 0.5, ribbon), box(0, 0.5, 0, w + 0.5, top - 0.5, 1.5, ribbon), box(0, top + 0.4, 0, 1.5, 0.25, d + 1, ribbon), box(0, top + 0.4, 0, w + 1, 0.25, 1.5, ribbon),
          ...loop(1), ...loop(-1), ball(0, top + 0.6, 0, 1.25, 1.25, 1.25, ribbon), ...door(front, WHITE, true),
        ],
      };
    },
  ],
  food: [
    // Boulangerie dans un moulin
    ({ extra, tint, rand }) => {
      const [w, d, front] = [10, 8.5, 4.25];
      const top = 3.5;
      const accent = [0xc9743a, 0x8a5a48, 0x5f7f3f][tint];
      const high = 9 + extra;
      const [hx, hy] = [1, high + 0.75];
      return {
        width: w, depth: d, walls: top, height: high + 5.5, accent, sign: { y: 2.8, width: 6.5 }, board: [-3.25, top + 1, 1.5], chimney: [-4, top + 2.75, -2.5],
        model: [
          ...base(w, d, 0xb8a68e), box(0, 0, 0, w, top, d, 0xf7ead0), ...allSides(w, d, [1], { frame: accent, open: true }, rand), ...shopfront(w, front, accent, 1.5), ...awning(w - 0.5, 3.25, front, accent), ...roof(w, d, top, accent),
          cyl(hx, top, -0.75, 6, high - top, 6, 0xfaf3e4, { taper: 0.68 }), ...[top + 1.5, top + 3.75].map((y) => box(hx, y, 1.6 - (y - top) * 0.12, 1, 1.25, 0.75, 0xffd27a, GLASS)), cone(hx, high, -0.75, 5, 3, 5, 0x7a4b2c), cyl(hx, hy, 1.75, 0.75, 1.5, 0.75, 0x6b452d, { turn: [Math.PI / 2, 0, 0] }),
          // Les ailes
          ...[0, 1, 2, 3].flatMap((i): Prim[] => {
            const a = (i * Math.PI) / 2 + 0.4;
            const along = (reach: number, aside: number, width: number, length: number, color: number, z: number) => box(hx + Math.sin(a) * reach + Math.cos(a) * aside, hy + 0.25 + Math.cos(a) * reach - Math.sin(a) * aside - length / 2, z, width, length, 0.25, color, { turn: [0, 0, -a] });
            return [along(2.4, 0, 0.25, 4.5, 0x6b452d, 2.75), along(2.75, 0.6, 1, 3.5, 0xfff6e0, 2.65)];
          }),
          box(-4, top + 0.5, -2.5, 0.75, 2, 0.75, 0xa8604a), box(-4, top + 2.5, -2.5, 1, 0.25, 1, 0x6b3f33), ...door(front, accent, true),
        ],
      };
    },
    // Grange rouge et silo à grain
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11, 9, 4.5];
      const wall = [0xb5483a, 0x9c5a3c, 0x4f7f5a][tint];
      const top = 4 + extra * 1.25;
      const x = -1.5;
      const high = top + 4.5;
      return {
        width: w, depth: d, walls: top, height: top + 4, accent: wall, sign: { y: 3.1, width: 5.25 }, board: [-1.5, top + 4.25, 1],
        model: [
          ...base(w, d, 0xb8a68e), box(x, 0, 0, 8, top, d, wall), prism(x, top, 0, 8.75, 2, d + 0.75, 0x59626f), prism(x, top, 0, 6, 3.5, d + 0.75, 0x6d7280), prism(x, top, 0, 5.25, 3, d + 1, wall),
          ...pair(box(4, 0, 0, 0.25, top, d + 0.25, WHITE)).map((p) => ({ ...p, at: [p.at[0] + x, p.at[1], p.at[2]] as const })), box(x, top - 0.25, front, 8, 0.25, 0.25, WHITE), box(x, top + 0.5, front + 0.4, 1.5, 1.5, 0.25, WHITE), box(x, top + 0.75, front + 0.5, 1, 1, 0.25, 0xffd27a, GLASS),
          ...windowAt(-4.25, 1, front, { frame: WHITE, open: true, light: LIGHTS[1] }), ...windowAt(1.6, 1, front, { frame: WHITE, open: true, light: LIGHTS[0], width: 0.75 }), ...place(facade(d, 4, [1], { frame: WHITE, open: true }, rand), x, 0, 0, -Math.PI / 2), ...place(facade(7, front, [1], { frame: WHITE, open: true }, rand), x, 0, 0, Math.PI),
          // Le silo
          cyl(4, 0, -0.5, 3.25, high, 3.25, 0xd5dade), ...[0.25, 0.5, 0.75].map((k) => cyl(4, high * k, -0.5, 3.5, 0.25, 3.5, 0xb5bfc9)), ball(4, high - 1.5, -0.5, 3.25, 3, 3.25, 0xb5bfc9), box(4, 0.5, 1.25, 0.75, high - 1.5, 0.25, 0x7f8792),
          // Bottes de paille
          box(4.25, 0, 3.5, 1.75, 1, 1.25, 0xe8c25a), box(4, 1, 3.4, 1.25, 0.75, 1, 0xf2d06b), ...door(front, WHITE, true, 0),
        ],
      };
    },
  ],
  media: [
    // Un poste de télévision, mire à l'écran
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11, 8.5, 4.25];
      const top = 9.5 + extra;
      const accent = [0xe8622a, 0x2f9e8f, 0x7c3aed][tint];
      const bars = [0xf4f5f6, 0xf2d43d, 0x3dc9d8, 0x4fbf5f, 0xc94fc0, 0xd8433f, 0x2f5fd8];
      return {
        width: w, depth: d, walls: top, height: top + 4, accent, sign: { y: 2.9, width: 7 }, board: [3.5, top + 0.5, 1.5],
        model: [
          ...base(w, d), box(0, 0, 0, w - 1, 3.25, d - 0.5, 0x5b4632), ...pair(...windowAt(w / 2 - 2.25, 0.75, front - 0.25, { frame: accent, open: true, light: LIGHTS[1], width: 1.75 })), ...place(allSides(w - 1, d - 0.5, [0.75], { frame: accent, open: true }, rand), 0, 0, 0),
          box(0, 3.25, 0, w, top - 3.25, d, accent), box(0, 3.75, front, w - 0.75, top - 4.25, 0.5, 0x3a2f2a), box(-1, 4.25, front + 0.15, 7.5, top - 5.25, 0.5, DARK), ...bars.map((color, i) => box(-3.85 + i, 4.75, front + 0.3, 0.75, top - 6, 0.5, color, GLOW)), box(-0.85, 4.75, front + 0.35, 7, 0.75, 0.5, 0x26304a, GLOW),
          ...[7.5, 6].map((y) => cyl(4.1, y + extra * 0.5, front + 0.4, 1, 0.5, 1, 0xf2e6cf, { turn: [Math.PI / 2, 0, 0] })), ...[4.5, 5].map((y) => box(4.1, y, front + 0.3, 1.25, 0.25, 0.25, 0x9a8f80)), ...place(facade(d - 1, w / 2, [5.5], { frame: 0x3a2f2a, open: true }, rand), 0, 0, 0, Math.PI / 2), ...place(facade(d - 1, w / 2, [5.5], { frame: 0x3a2f2a, open: true }, rand), 0, 0, 0, -Math.PI / 2),
          ball(0, top - 0.5, 0, 2, 1.5, 2, DARK), ...[-1, 1].flatMap((s) => [cyl(s * 1.25, top + 0.5, 0, 0.25, 3.75, 0.25, STEEL, { turn: [0, 0, -s * 0.6] }), ball(s * 2.5, top + 3.75, 0, 0.6, 0.6, 0.6, 0xd8433f)]),
          ...door(front, accent, true),
        ],
      };
    },
    // Borne d'arcade : son écran, sa manette et ses boutons
    ({ extra, tint, rand }) => {
      const [w, d, front] = [10, 9, 4.5];
      const top = 10 + extra;
      const accent = [0x2f5fd8, 0xe0304f, 0x5b2fc0][tint];
      const invader = ['..X.....X..', '...X...X...', '..XXXXXXX..', '.XX.XXX.XX.', 'XXXXXXXXXXX', 'X.XXXXXXX.X', 'X.X.....X.X', '...XX.XX...'];
      return {
        width: w, depth: d, walls: 3.5, height: top + 2, accent, sign: { y: 2.9, width: 7 }, board: [0, top + 2.25, 0],
        model: [
          ...base(w, d), box(0, 0, 0, w, 3.75, d, 0x26304a), ...allSides(w, d, [0.75], { frame: accent, open: true }, rand), ...shopfront(w, front, accent, 1.75),
          // Pupitre
          box(0, 3.75, 0, w + 0.5, 0.75, d + 0.5, accent), cyl(-2.75, 4.5, 3.25, 0.5, 1.25, 0.5, STEEL), ball(-2.75, 5.5, 3.25, 1, 1, 1, 0xd8433f), ...[[0.5, 0xf2d43d], [1.75, 0x4fbf5f], [3, 0x3dc9d8]].map(([x, color]) => cyl(x, 4.5, 3.25, 0.9, 0.35, 0.9, color, GLOW)),
          // Meuble et écran
          box(0, 4.5, -1.25, 9, top - 4.5, 6, accent), ...pair(box(4.5, 4.5, -0.75, 0.5, top - 4, 7, 0xf4f5f6)), box(0, 5, 1.75, 8, 4, 0.5, DARK), ...pixels(invader, { X: 0x7ee787 }, 0.375, [-2.06, 5.5, 2], true), box(0, top - 1, 0.5, 9, 1.75, 4, 0xffd166, GLOW), box(0, top - 0.75, 2.4, 7.5, 1.25, 0.5, accent), ...[-2.5, -1.25, 0, 1.25, 2.5].map((x) => box(x, top - 0.4, 2.6, 0.5, 0.5, 0.25, WHITE, GLOW)),
          ...door(front, accent, true),
        ],
      };
    },
  ],
  education: [
    // École : tableau noir, clocher et crayon géant
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11, 8.5, 4.25];
      const levels = 1 + extra;
      const top = levels * 3 + 0.75;
      const accent = [0xd8574a, 0x3c78c8, 0x4d9f4a][tint];
      return {
        width: w, depth: d, walls: top, height: top + 6.5, accent, sign: { y: 2.9, width: 6.5 }, board: [-3.25, top + 2.5, 1],
        model: [
          ...base(w, d), box(0, 0, 0, w, top, d, 0xf3d9a8), box(0, 0, 0, w + 0.25, 0.75, d + 0.25, accent), ...allSides(w, d, storeys(levels), { frame: WHITE, open: true }, rand), ...pair(...windowAt(w / 2 - 1.75, 1, front, { frame: WHITE, open: true, light: LIGHTS[1] })), prism(0, top, 0, d + 0.75, 2.25, w + 0.75, accent, { turn: [0, Math.PI / 2, 0] }),
          // Le clocher et sa cloche
          box(0, top, 0, 2.5, 3.5, 2.5, 0xf3d9a8), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(x, top + 3.5, z, 0.5, 2, 0.5, WHITE))), cyl(0, top + 4, 0, 1.25, 1.25, 1.25, GOLD, { taper: 0.55 }), box(0, top + 5.5, 0, 3, 0.25, 3, WHITE), cone(0, top + 5.75, 0, 3, 1.75, 3, accent),
          // Un crayon planté devant
          ...pair(cyl(4.9, 0, front + 1, 0.75, 4, 0.75, 0xf2b632), cone(4.9, 4, front + 1, 0.75, 0.75, 0.75, 0xf3d9b4), box(4.9, 4.5, front + 1, 0.25, 0.5, 0.25, DARK), cyl(4.9, 0, front + 1, 0.8, 0.5, 0.8, 0xf28fa0)),
          ...door(front, accent, true),
        ],
      };
    },
    // Bibliothèque : une pile de livres
    ({ extra, tint, rand }) => {
      const [w, d, front] = [10.5, 8.5, 4.25];
      const covers = [[0x7a2e3a, 0x2f5fa8, 0xf2b632, 0x3f6f4a, 0x8f6fb0], [0x1f6f6a, 0xd8574a, 0xe8d3a8, 0x26304a, 0xf2842b], [0x4a3f8f, 0x4d9f4a, 0xd8433f, 0xf2c14e, 0x2f8fb0]][tint];
      const books = Array.from({ length: 3 + Math.min(2, extra) }, (_, i) => ({ y: 3.75 + i * 2, shift: [0.25, -0.5, 0.5, -0.25, 0][i], width: 10 - i * 0.75, color: covers[i + 1] ?? covers[0] }));
      const top = 3.75 + books.length * 2;
      return {
        width: w, depth: d, walls: 3.5, height: top + 1.5, accent: covers[0], sign: { y: 2.9, width: 7 },
        model: [
          ...base(w, d), box(0, 0, 0, w, 3.75, d, 0xf6efdd), box(0, 0, 0, w + 0.25, 0.75, d + 0.25, covers[0]), box(0, 3.25, 0, w + 0.5, 0.5, d + 0.5, covers[0]), ...allSides(w, d, [1], { frame: covers[0], open: true }, rand), ...shopfront(w, front, covers[0], 1.75),
          ...books.flatMap(({ y, shift, width, color }, i): Prim[] => [
            // Couverture, pages puis dos, une fois à gauche, une fois à droite
            box(shift, y, 0, width, 0.5, 7.75, color), box(shift, y + 1.5, 0, width, 0.5, 7.75, color), box(shift, y + 0.5, 0, width - 0.75, 1, 7.25, 0xfaf3e0), box(shift + (i % 2 ? 1 : -1) * (width / 2 - 0.25), y, 0, 0.5, 2, 7.75, color), ...[-2, 0.5].map((x) => box(shift + x, y + 0.75, 3.6, 1.25, 0.5, 0.25, 0xffd27a, GLASS)),
          ]),
          // Une lampe de lecture au sommet
          cyl(2, top, 0, 1.5, 0.25, 1.5, DARK), cyl(2, top, 0, 0.25, 2, 0.25, STEEL), cone(1.5, top + 1.75, 0, 2, 1.25, 2, covers[2]), ball(1.5, top + 1.5, 0, 0.75, 0.75, 0.75, 0xffe0a3, GLOW), ...door(front, covers[0], true),
        ],
      };
    },
  ],
  public: [
    // Un dôme doré entre deux ailes
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11.5, 8.5, 4.25];
      const top = 3.5 + extra * 3;
      const cap = [GOLD, 0x5f9a8a, 0x55697a][tint];
      return {
        width: w, depth: d, walls: top, height: top + 8, accent: 0x1f3fa0, sign: { y: 2.9, width: 6.5 }, board: [-4, top + 0.75, 1.5],
        model: [
          ...base(w, d, 0xcfc6b4), box(0, 0, 0, w, top, d, 0xf5ecd8), ...allSides(w, d, storeys(1 + extra), { frame: WHITE, open: true }, rand), ...pair(...windowAt(w / 2 - 1.75, 1, front, { frame: WHITE, open: true, light: LIGHTS[1] })), box(0, top, 0, w + 0.5, 0.5, d + 0.5, WHITE), box(0, top + 0.3, 0, w - 0.5, 0.25, d - 0.5, 0x9a958c),
          cyl(0, top + 0.5, -0.25, 6.5, 0.5, 6.5, WHITE), cyl(0, top + 1, -0.25, 5, 2, 5, 0xf5ecd8), ...Array.from({ length: 8 }, (_, i) => cyl(Math.sin((i * Math.PI) / 4) * 2.75, top + 1, -0.25 + Math.cos((i * Math.PI) / 4) * 2.75, 0.5, 2, 0.5, WHITE)), cyl(0, top + 3, -0.25, 6.25, 0.5, 6.25, WHITE), ball(0, top + 0.75, -0.25, 5.5, 5.5, 5.5, cap), cyl(0, top + 6, -0.25, 1.25, 1.25, 1.25, WHITE), cone(0, top + 7.25, -0.25, 1.5, 1.25, 1.5, cap),
          // Drapeaux de part et d'autre
          ...[-4.5, 4.5].flatMap((x) => [cyl(x, top + 0.5, 3, 0.25, 4, 0.25, 0xe9ecef), ...[0x1f3fa0, WHITE, 0xe1252f].map((color, i) => box(x + 0.375 + i * 0.5, top + 3, 3, 0.5, 1.25, 0.25, color))]),
          ...door(front, 0x1f3fa0, true),
        ],
      };
    },
    // Hôtel particulier : brique, pierre et deux tourelles
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11, 8.5, 4.25];
      const levels = 2 + extra;
      const top = levels * 3 + 0.25;
      const brick = [0xb5614a, 0xa8705a, 0x9a5548][tint];
      const slate = 0x46566a;
      return {
        width: w, depth: d, walls: top, height: top + 4.5, accent: 0x1f3fa0, sign: { y: 3, width: 6 }, board: [0, top + 4.5, 0],
        model: [
          ...base(w, d, 0xcfc6b4), box(0, 0, 0, w - 1, top, d, brick), ...storeys(levels, 3).map((y) => box(0, y, 0, w - 0.75, 0.25, d + 0.25, 0xf1e6cf)), ...allSides(w - 1, d, storeys(levels), { frame: 0xf1e6cf, open: true }, rand), ...pair(...windowAt(3, 1, front, { frame: 0xf1e6cf, open: true, light: LIGHTS[1], width: 1 })),
          // Tourelles aux deux angles
          ...pair(cyl(4.5, 0, 3, 2.75, top + 1.5, 2.75, 0xf1e6cf), ...storeys(levels, 1.25).map((y) => box(4.5, y, 4.2, 0.75, 1.5, 0.5, 0xffd27a, GLASS)), cone(4.5, top + 1.5, 3, 3.5, 3.5, 3.5, slate), ball(4.5, top + 4.75, 3, 0.5, 0.5, 0.5, GOLD)),
          box(0, top, 0, w - 0.5, 0.5, d + 0.5, 0xf1e6cf), prism(0, top + 0.5, -0.5, d - 0.5, 3, w - 1, slate, { turn: [0, Math.PI / 2, 0] }), box(0, top + 0.5, 3, 2.25, 2, 1.5, 0xf1e6cf), box(0, top + 0.75, 3.75, 1.25, 1.25, 0.25, 0xffd27a, GLASS), prism(0, top + 2.5, 3, 1.75, 1, 2.75, slate, { turn: [0, Math.PI / 2, 0] }),
          ...[0x1f3fa0, WHITE, 0xe1252f].map((color, i) => box(-0.5 + i * 0.5, 4.25, front + 0.5, 0.5, 1, 0.25, color)), ...door(front, 0x1f3fa0, true),
        ],
      };
    },
  ],
  construction: [
    // Un casque de chantier posé sur des briques
    ({ extra, tint, rand }) => {
      const [w, d, front] = [10.5, 9, 4.5];
      const levels = 1 + extra;
      const top = levels * 3 + 0.75;
      const accent = [0xf5c518, 0xf97316, 0xf4f5f6][tint];
      const mortar = 0xe6d8c4;
      return {
        width: w, depth: d, walls: top, height: top + 5, accent: tint === 2 ? 0x3c78c8 : accent, sign: { y: 2.9, width: 6.5 }, board: [-4, top + 0.75, 3],
        model: [
          ...base(w, d), box(0, 0, 0, w, top, d, 0xb5614a), ...storeys(levels * 2).map((_, i) => box(0, 0.75 + i * 1.5, 0, w + 0.05, 0.25, d + 0.05, mortar)), ...allSides(w, d, storeys(levels), { frame: mortar, open: true }, rand), ...pair(...windowAt(w / 2 - 1.75, 1, front, { frame: mortar, open: true, light: LIGHTS[1] })), box(0, top, 0, w + 0.5, 0.5, d + 0.5, 0x59626f),
          // Le casque : visière, coque et nervure
          cyl(0.25, top + 0.5, 0.25, 9, 0.5, 8.25, accent), ball(0.25, top - 2.5, -0.25, 7.5, 7, 7, accent), box(0.25, top + 1, -0.25, 1.25, 3.75, 6.25, mix(accent, WHITE, 0.35)), box(0.25, top + 1.25, 3, 1.5, 1.25, 0.75, 0x37414f),
          ...pair(box(4, 0, front + 0.75, 1.5, 0.75, 0.25, WHITE), box(4, 0.25, front + 0.8, 1.5, 0.25, 0.25, 0xd8433f)), ...door(front, tint === 2 ? 0x3c78c8 : accent, true),
        ],
      };
    },
    // Agence d'architectes : béton en porte-à-faux, équerre et compas
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11, 9, 4.5];
      const levels = 2 + extra;
      const top = 3.5 + (levels - 1) * 3.25;
      const accent = [0xe8622a, 0x0f9f8f, 0x2b3347][tint];
      return {
        width: w, depth: d, walls: 3.5, height: top + 4.5, accent, sign: { y: 3.5, width: 7, out: 0.4 },
        model: [
          ...base(w, d), box(0, 0, -0.5, 8.5, 3.5, 7.5, 0x8f959c), ...place(allSides(8.5, 7.5, [0.75], { frame: accent, open: true, height: 1.75 }, rand), 0, 0, -0.5), ...pair(...windowAt(2.75, 0.75, 3.25, { frame: accent, open: true, light: LIGHTS[1], width: 1.5 })), ...pair(cyl(4.75, 0, 3.75, 0.5, 3.5, 0.5, 0xd9dde2)),
          // Chaque étage dépasse d'un côté, puis de l'autre
          ...Array.from({ length: levels - 1 }, (_, i): Prim[] => {
            const [x, y] = [i % 2 ? 0.75 : -0.25, 3.5 + i * 3.25];
            return [box(x, y, 0, 10, 0.5, 9, 0xc9cdd2), box(x, y + 0.5, 0, 9.25, 2.25, 8.25, 0x9fd8ee, GLASS), ...[-3.5, -1.25, 1.25, 3.5].flatMap((k) => [1, -1].map((s) => box(x + k, y + 0.5, s * 4.1, 0.25, 2.25, 0.25, 0xf4f5f6))), box(x, y + 2.75, 0, 10, 0.5, 9, 0xb5babf)];
          }).flat(),
          // Équerre et compas
          ...Array.from({ length: 6 }, (_, i) => box(-3.75 + i * 0.25, top + i * 0.5, -1.5, 3.5 - i * 0.5, 0.5, 0.25, i > 0 && i < 3 ? mix(accent, WHITE, 0.4) : accent)), ...[-1, 1].map((s) => box(2 + s * 0.75, top, 0, 0.25, 3.75, 0.25, s > 0 ? STEEL : GOLD, { turn: [0, 0, s * 0.36] })), ball(2, top + 3.4, 0, 0.75, 0.75, 0.75, GOLD),
          box(0, 0, 3.25, 3.5, 3, 0.75, accent), ...lobby(3.75, accent), box(0, 0, front + 0.25, 2.5, 0.1, 1.5, 0x37414f),
        ],
      };
    },
  ],
  transport: [
    // Gare : une grande verrière, son horloge et un train à quai
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11.5, 9, 4.5];
      const top = 4 + extra;
      const accent = [0x2f6f5f, 0x7a2e3a, 0x2f5fa8][tint];
      const arch = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ y: top + i * 0.5, half: 4.75 * Math.sqrt(1 - (i / 7) ** 2) }));
      const face = { turn: [Math.PI / 2, 0, 0] } as const;
      return {
        width: w, depth: d, walls: top, height: top + 4.5, accent, sign: { y: 3, width: 6.5 }, board: [0, top + 4.5, -1.5],
        model: [
          ...base(w, d, 0xcfc6b4), box(0, 0, 0, w, top, d, 0xe9dcc2), ...allSides(w, d, [1], { frame: accent, open: true, height: 1.75 }, rand), ...pair(...windowAt(w / 2 - 2, 0.75, front, { frame: accent, open: true, light: LIGHTS[1], width: 1.75, height: 2 })), box(0, top - 0.25, 0, w + 0.25, 0.5, d + 0.25, accent),
          ...arch.flatMap(({ y, half }) => [box(0, y, 0, half * 2, 0.5, d - 0.5, 0xa9dcea, GLASS), ...pair(box(half, y, 0, 0.5, 0.5, d, accent))]), ...[-3, -1.5, 1.5, 3].map((x) => box(x, top, front - 0.2, 0.25, 3 * Math.sqrt(1 - (x / 5) ** 2), 0.25, accent)), box(0, top + 3.5, 0, 1.5, 0.25, d, accent),
          // L'horloge, au milieu de la verrière
          cyl(0, top + 1.6, front + 0.05, 2.5, 0.5, 2.5, accent, face), cyl(0, top + 1.6, front + 0.2, 2, 0.5, 2, WHITE, { ...face, glow: 'light' }), box(0, top + 1.6, front + 0.5, 0.25, 0.75, 0.25, DARK), box(0.25, top + 1.5, front + 0.5, 0.75, 0.25, 0.25, DARK),
          ...pair(box(5.25, 0, front, 1, top + 1.25, 1, 0xf5efe2), cone(5.25, top + 1.25, front, 1.5, 1.25, 1.5, accent)), ...door(front, accent, true),
        ],
      };
    },
    // Compagnie maritime : le bâtiment est un paquebot
    ({ extra, tint, rand }) => {
      const [w, d, front] = [11.5, 8.5, 4.25];
      const accent = [0xd8433f, 0x2f6fb0, 0x2f9e8f][tint];
      const hull = [0x26304a, 0x1f4f5f, 0x3a2f4a][tint];
      const decks = 2 + Math.min(1, extra);
      const top = 3.75 + decks * 2.5;
      return {
        width: w, depth: d, walls: 3.75, height: top + 3, accent, sign: { y: 2.9, width: 7 }, board: [-3.75, top + 0.25, 0.5], chimney: [1, top + 3.25, -0.5],
        model: [
          ...base(w, d, 0x7fb4c4), box(0, 0, 0, w - 0.5, 1, d - 1, accent), box(0, 1, 0, w - 0.25, 2.25, d - 0.5, hull), box(0, 0.25, 0, w - 1, 3, d - 0.25, hull), box(0, 3.25, 0, w, 0.5, d, WHITE),
          // Hublots
          ...[1, -1].flatMap((s) => place([-4.25, -2.75, 2.75, 4.25].flatMap((x) => [cyl(x, 1.9, front - 0.1, 1, 0.5, 1, WHITE, { turn: [Math.PI / 2, 0, 0] }), cyl(x, 1.9, front, 0.75, 0.5, 0.75, 0xffe0a3, { turn: [Math.PI / 2, 0, 0], glow: 'window' })]), 0, 0, 0, s > 0 ? 0 : Math.PI)),
          ...Array.from({ length: decks }, (_, i): Prim[] => {
            const [dw, dd, y] = [9 - i * 1.5, 6.5 - i * 0.75, 3.75 + i * 2.5];
            return [box(-0.25 + i * 0.25, y, -0.25, dw, 2.25, dd, WHITE), ...place(facade(dw, dd / 2, [y + 0.5], { frame: 0xc9dbe4, open: true, height: 1 }, rand), -0.25 + i * 0.25, 0, -0.25), ...place(facade(dw, dd / 2, [y + 0.5], { frame: 0xc9dbe4, open: true, height: 1 }, rand), -0.25 + i * 0.25, 0, -0.25, Math.PI), box(-0.25 + i * 0.25, y + 2.25, -0.25, dw + 0.75, 0.25, dd + 0.75, 0xc79a63)];
          }).flat(),
          // Cheminées, mât et bouées
          ...[1, -1.25].flatMap((x) => [cyl(x, top, -0.5, 1.5, 3, 1.5, accent), cyl(x, top + 2, -0.5, 1.6, 0.5, 1.6, WHITE), cyl(x, top + 2.75, -0.5, 1.6, 0.5, 1.6, DARK)]), cyl(3, top - 2.25, 0, 0.25, 5, 0.25, STEEL), ...pair(cyl(4.9, 4.25, front - 0.2, 1, 0.25, 1, 0xf97316, { turn: [Math.PI / 2, 0, 0] })), box(0, 0, front - 0.25, 3, 3.25, 0.5, WHITE),
          ...door(front, accent, true),
        ],
      };
    },
  ],
};
