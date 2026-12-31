import { ball, box, cone, cyl, mix, pair, place, prism, type Prim } from '../core/model';
import type { Paint } from './brand-props';
import { LIGHTS, allSides, awning, door, facade, lobby, planter, windowAt } from './building-parts';
import { DARK, STEEL, WHITE, bands, base, roof, shopfront, storeys, type Draft, type Look } from './industry-parts';

/** Une allure de siège, et la place de l'objet qui le couronne. */
type Shell = Omit<Draft, 'accent'> & { seat: readonly [x: number, y: number, z: number] };
type Form = (look: Look, paint: Paint) => Shell;

const GLASS = { glow: 'window' } as const;
/** Pancarte à gauche, sur l'avant du toit, pour ne pas cacher l'objet. */
const boardOn = (y: number): readonly [number, number, number] => [-3.25, y, 3];

export const FORMS = {
  glass({ extra, rand }, { wall, accent, second }) {
    const [w, d, front] = [10.5, 9, 4.5];
    const levels = 2 + extra;
    const top = levels * 3 + 0.75;
    return {
      width: w, depth: d, walls: top, height: top + 0.75, sign: { y: 3.35, width: 7 }, board: boardOn(top + 0.75), seat: [1.25, top + 0.5, -1],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, wall), ...bands(w, d, storeys(levels - 1, 4.75), accent, rand, 0x9fd8ee), ...allSides(w, d, [0.75], { frame: accent }, rand), ...shopfront(w, front, accent), ...roof(w, d, top, accent),
        ...lobby(front, accent), ...planter(-w / 2 + 1, front + 0.6, second), ...planter(w / 2 - 1, front + 0.6, second),
      ],
    };
  },
  tower({ extra }, { wall, accent, second }) {
    const [w, d, front] = [11, 9, 4.5];
    const floors = 5 + extra;
    const top = 5 + floors * 2.5;
    return {
      width: w, depth: d, walls: 5, height: top + 0.5, sign: { y: 3.4, width: 8 }, board: [-3.5, 5.25, 3.25], seat: [0, top + 0.5, -1],
      model: [
        ...base(w, d), box(0, 0, 0, w, 5, d, wall), box(0, 4.75, 0, w + 0.5, 0.5, d + 0.5, accent), ...pair(...windowAt(w / 2 - 2, 0.75, front, { frame: accent, light: LIGHTS[0], width: 2.25, height: 2 })), ...allSides(w, d, [1], { frame: accent, height: 2 }, () => 0.3),
        box(0, 5, -1, 8, top - 5, 6, wall),
        ...Array.from({ length: floors }, (_, i): Prim[] => [box(0, 5.5 + i * 2.5, -1, 8.25, 1.75, 5, i % 3 === 1 ? 0xffe0a3 : 0x8fc9e4, GLASS), box(0, 5.5 + i * 2.5, -1, 7, 1.75, 6.25, i % 3 === 1 ? 0xffe0a3 : 0x8fc9e4, GLASS), ...[-1.75, 0, 1.75].flatMap((x) => [1, -1].map((s) => box(x, 5.5 + i * 2.5, -1 + s * 3, 0.25, 1.75, 0.5, wall)))]).flat(),
        ...pair(box(3.75, 5, 1.875, 0.5, top - 5, 0.5, second)), box(0, top, -1, 8.5, 0.5, 6.5, accent), ...lobby(front, accent),
      ],
    };
  },
  twin({ extra }, { wall, accent, second }) {
    const [w, d, front] = [11, 9, 4.5];
    const floors = 4 + extra;
    const top = 4.75 + floors * 2.5;
    return {
      width: w, depth: d, walls: 4.75, height: top + 1, sign: { y: 3.3, width: 8 }, board: [0, 5, 3.25], seat: [0, top + 1, -1.25],
      model: [
        ...base(w, d), box(0, 0, 0, w, 4.75, d, wall), box(0, 4.5, 0, w + 0.5, 0.5, d + 0.5, accent), ...allSides(w, d, [1], { frame: accent, height: 2 }, () => 0.6), ...shopfront(w, front, accent),
        ...pair(box(3.25, 4.75, -1.25, 3.5, top - 4.75, 5.5, wall), ...Array.from({ length: floors }, (_, i): Prim[] => [box(3.25, 5.25 + i * 2.5, -1.25, 3.75, 1.75, 4.5, 0x8fc9e4, GLASS), box(3.25, 5.25 + i * 2.5, -1.25, 2.5, 1.75, 5.75, i % 2 ? 0x8fc9e4 : 0xffe0a3, GLASS)]).flat()),
        box(0, top - 3, -1.25, 3.25, 1.75, 2.5, second), box(0, top - 2.75, -1.25, 3.25, 1, 2.75, 0xffe0a3, GLASS), box(0, top, -1.25, 10.25, 1, 5.75, accent), ...lobby(front, accent),
      ],
    };
  },
  store({ extra, rand }, { wall, accent, second }) {
    const [w, d, front] = [10.5, 8.5, 4.25];
    const levels = 2 + extra;
    const top = levels * 3 + 0.75;
    return {
      width: w, depth: d, walls: top, height: top + 0.75, sign: { y: 4, width: 7.5, out: 0.1 }, board: boardOn(top + 0.75), seat: [1.25, top + 0.5, -0.5],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, wall), ...allSides(w, d, [1], { frame: accent }, rand), ...[0, 1, 2].flatMap((i) => place(facade(i ? d : w, i ? w / 2 : d / 2, storeys(levels - 1, 4), { frame: accent }, rand), 0, 0, 0, i === 0 ? Math.PI : i === 1 ? Math.PI / 2 : -Math.PI / 2)), ...(levels > 2 ? facade(w, front, storeys(levels - 2, 7), { frame: accent }, rand) : []),
        ...shopfront(w, front, accent, 2.25), ...pair(box(w / 2 - 2, 0.75, front + 0.25, 1, 1.25, 0.25, second)), ...awning(w - 0.5, 3.4, front, accent), ...roof(w, d, top, accent), ...door(front, accent),
      ],
    };
  },
  box({ extra, rand }, { wall, accent, second }) {
    const [w, d, front] = [11.5, 9, 4.5];
    const top = 6 + extra;
    return {
      width: w, depth: d, walls: top, height: top + 0.75, sign: { y: 4.1, width: 8.5, out: 0.1 }, board: [-3.75, top + 0.75, 3], seat: [1.25, top + 0.5, -1],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, wall), box(0, 0, 0, w + 0.25, 0.75, d + 0.25, second), box(0, top - 0.5, 0, w + 0.25, 0.5, d + 0.25, accent), ...place(facade(d, w / 2, [1.5], { frame: accent }, rand), 0, 0, 0, Math.PI / 2), ...place(facade(d, w / 2, [1.5], { frame: accent }, rand), 0, 0, 0, -Math.PI / 2), ...place(facade(w, d / 2, [1.5], { frame: accent }, rand), 0, 0, 0, Math.PI),
        ...pair(...windowAt(3.75, 0.75, front, { frame: accent, light: LIGHTS[0], width: 2.75, height: 2.25 })), ...roof(w, d, top, accent), ...lobby(front, accent),
        // Bornes et chariots devant l'entrée
        ...pair(cyl(2.5, 0, front + 1, 0.5, 0.75, 0.5, second)),
      ],
    };
  },
  stone({ extra, rand }, { wall, accent, second }) {
    const [w, d, front] = [10, 8.5, 4.25];
    const levels = 3 + Math.min(1, extra);
    const top = levels * 3 + 0.25;
    const slate = mix(second, 0x4a5a72, 0.55);
    return {
      width: w, depth: d, walls: top, height: top + 2.5, sign: { y: 2.9, width: 7 }, board: boardOn(top + 2.5), seat: [1, top + 2.5, -0.5],
      model: [
        ...base(w, d, 0xcfc6b4), box(0, 0, 0, w, top, d, wall), ...allSides(w, d, storeys(levels), { frame: WHITE, height: 1.75 }, rand), ...shopfront(w, front, accent, 1.75),
        ...storeys(levels - 1, 3.75).map((y) => box(0, y - 0.25, 0, w + 0.75, 0.25, d + 0.75, mix(wall, WHITE, 0.5))), ...storeys(levels - 2, 6.5).map((y) => box(0, y + 0.25, front + 0.375, w, 0.5, 0.25, DARK)),
        box(0, top, 0, w + 0.5, 0.25, d + 0.5, WHITE), box(0, top + 0.25, 0, w, 1.5, d, slate), box(0, top + 1.75, 0, w - 1, 0.75, d - 1, slate), ...[-3, 0, 3].flatMap((x) => [box(x, top + 0.25, front, 1.5, 1.25, 0.75, WHITE), box(x, top + 0.5, front + 0.25, 0.75, 0.75, 0.5, LIGHTS[0], GLASS)]),
        ...door(front, accent), ...planter(w / 2 - 1, front + 0.6, second), ...planter(-w / 2 + 1, front + 0.6, second),
      ],
    };
  },
  hangar({ extra, rand }, { wall, accent, second }) {
    const [w, d, front] = [11.5, 9, 4.5];
    const top = 4.75 + extra;
    return {
      width: w, depth: d, walls: top, height: top + 2, sign: { y: 3.25, width: 7.5 }, board: [-3.75, top + 1.75, 3], seat: [0.75, top + 2, -1],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, wall), ...[[12, 0.5], [11, 0.5], [9, 0.5], [6.5, 0.5]].map(([width, h], i) => box(0, top + i * 0.5, 0, width, h, d + 0.25, i % 2 ? mix(accent, WHITE, 0.2) : accent)),
        ...place(facade(d, w / 2, [1], { frame: accent }, rand), 0, 0, 0, Math.PI / 2), ...place(facade(d, w / 2, [1], { frame: accent }, rand), 0, 0, 0, -Math.PI / 2), ...place(facade(w, d / 2, [1], { frame: accent }, rand), 0, 0, 0, Math.PI),
        ...pair(box(4, 0, front, 2.75, 2.75, 0.5, second), ...[0.75, 1.5, 2.25].map((y) => box(4, y, front + 0.125, 2.75, 0.25, 0.5, mix(second, DARK, 0.2)))), ...door(front, accent),
      ],
    };
  },
  works({ extra, rand }, { wall, accent, second }) {
    const [w, d, front] = [11, 9, 4.5];
    const top = 5 + extra;
    return {
      width: w, depth: d, walls: top, height: top + 2.25, sign: { y: 3.1, width: 7 }, board: [-3.5, top + 2.25, 2.75], chimney: [-4.25, top + 6, -3], seat: [1.25, top + 2.25, 1],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, wall), box(0, top - 0.25, 0, w + 0.5, 0.5, d + 0.5, accent), ...allSides(w, d, [1.25], { frame: WHITE, height: 1.75 }, rand), ...pair(...windowAt(w / 2 - 2, 1, front, { frame: WHITE, light: LIGHTS[1], width: 2 })),
        ...[-1, 0, 1].flatMap((i) => [box(i * 3.6 - 1, top + 0.25, 0, 1.25, 1.75, d - 0.5, 0x9fdcf0, GLASS), box(i * 3.6, top + 0.25, 0, 2.25, 1.25, d, second), box(i * 3.6 + 1, top + 0.25, 0, 1.5, 0.75, d, second)]), box(1.25, top + 1.75, 1, 5.5, 0.5, 2, accent),
        ...[[-4.25, 5.75], [-2.5, 4.5]].flatMap(([x, h]) => [cyl(x, top, -3, 1.25, h, 1.25, wall), cyl(x, top + h - 1, -3, 1.4, 0.5, 1.4, accent)]), ...door(front, accent),
      ],
    };
  },
  cubes({ rand }, { wall, accent, second }) {
    const [w, d, front] = [10, 8.5, 4.25];
    const boxes = [[0, 0, w, d, wall], [-0.75, -0.25, 8.5, 7, accent], [0.75, -0.5, 7, 6, second]] as const;
    return {
      width: w, depth: d, walls: 3.25, height: 10, sign: { y: 3.45, width: 7, out: 0.1 }, board: [-3.5, 6.75, 2], seat: [0.75, 9.75, -0.5],
      model: [
        ...base(w, d), ...boxes.flatMap(([x, z, cw, cd, color], i): Prim[] => [box(x, i * 3.25, z, cw, 3.25, cd, color), ...place(i === 0 ? allSides(cw, cd, [0.75], { frame: accent }, rand) : allSides(cw, cd, [1], { frame: WHITE }, rand, false), x, i * 3.25, z), box(x, i * 3.25 + 3, z, cw + 0.25, 0.25, cd + 0.25, WHITE)]),
        ...shopfront(w, front, accent, 1.75), ...lobby(front, accent),
      ],
    };
  },
  loft({ extra, rand }, { wall, accent, second }) {
    const [w, d, front] = [10.5, 9, 4.5];
    const levels = 2 + extra;
    const top = levels * 3.5 + 0.25;
    return {
      width: w, depth: d, walls: top, height: top + 0.75, sign: { y: 3.25, width: 7 }, board: boardOn(top + 0.75), seat: [1.25, top + 0.75, -0.75],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, wall), ...allSides(w, d, storeys(levels).map((y, i) => y + i * 0.5), { frame: DARK, width: 1.75, height: 2 }, rand), ...pair(...windowAt(w / 2 - 2, 0.75, front, { frame: DARK, light: LIGHTS[0], width: 2, height: 2 })),
        ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(sx * (w / 2 - 0.25), 0.25, sz * (d / 2 - 0.25), 0.75, top, 0.75, mix(wall, DARK, 0.25)))), box(0, top, 0, w + 0.5, 0.5, d + 0.5, accent), box(0, top + 0.5, 0, w - 0.5, 0.25, d - 0.5, 0x9a958c), box(0, 0.25, 0, w + 0.25, 0.5, d + 0.25, second), ...door(front, accent),
      ],
    };
  },
  columns({ extra, rand }, { wall, accent, second }) {
    const [w, d, front] = [11, 8.5, 4.25];
    const top = 6 + extra;
    return {
      width: w, depth: d, walls: top, height: top + 2, sign: { y: top - 1.25, width: 8, out: 1.4 }, board: [-3.75, top + 0.75, 2.5], seat: [0, top + 0.5, -1.5],
      model: [
        ...base(w, d, 0xcfc6b4), box(0, 0, 0, w, top, d - 0.5, wall), ...allSides(w, d - 0.5, [1.25], { frame: WHITE, height: 2 }, rand), ...pair(cyl(1.75, 0, front + 0.75, 0.875, top - 1.5, 0.875, WHITE), cyl(3.25, 0, front + 0.75, 0.875, top - 1.5, 0.875, WHITE), cyl(4.75, 0, front + 0.75, 0.875, top - 1.5, 0.875, WHITE)),
        box(0, top - 1.5, 0.25, w + 0.25, 1.75, d + 0.75, mix(wall, WHITE, 0.4)), box(0, top + 0.25, 0, w + 0.75, 0.25, d + 1, accent), prism(0, top + 0.5, front + 0.25, 1.5, 1.5, w, second, { turn: [0, Math.PI / 2, 0] }), ...door(front - 0.25, accent),
      ],
    };
  },
  wings({ extra, rand }, { wall, accent, second }) {
    const [w, d, front] = [11.5, 9, 4.5];
    const levels = 2 + extra;
    const top = levels * 3 + 0.5;
    return {
      width: w, depth: d, walls: top, height: top + 1, sign: { y: 3.5, width: 5, out: 0.25 }, board: [-4, top + 0.75, 2.75], seat: [0, top + 1.25, -1.5],
      model: [
        ...base(w, d), box(0, 0, -1.5, 5, top + 0.75, 6, 0xbfe6f2, GLASS), ...[-2.25, 0, 2.25].map((x) => box(x, 0, 1.5, 0.25, top + 0.75, 0.25, WHITE)), box(0, top + 0.75, -1.5, 5.25, 0.5, 6.25, accent), box(0, 0, 3, 5, 3.25, 3, wall), box(0, 3.25, 3, 5.25, 0.25, 3.25, accent),
        ...pair(box(4, 0, 0, 3.5, top, d, wall), box(4, top, 0, 3.75, 0.5, d + 0.25, second)), ...pair(...storeys(levels).flatMap((y) => windowAt(4, y, front, { frame: accent, light: LIGHTS[1], width: 1.75 }))),
        ...place(facade(d, w / 2, storeys(levels), { frame: accent }, rand), 0, 0, 0, Math.PI / 2), ...place(facade(d, w / 2, storeys(levels), { frame: accent }, rand), 0, 0, 0, -Math.PI / 2), ...place(pair(...storeys(levels).flatMap((y) => windowAt(4, y, front, { frame: accent, light: LIGHTS[2], width: 1.75 }))), 0, 0, 0, Math.PI), ...lobby(front, accent),
      ],
    };
  },
  data({ extra }, { wall, accent, second }) {
    const [w, d, front] = [11, 9, 4.5];
    const top = 5.75 + extra;
    return {
      width: w, depth: d, walls: top, height: top + 0.75, sign: { y: 3.6, width: 7, out: 0.4 }, board: [-3.5, top + 0.75, 3], seat: [1.25, top + 0.5, 0],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, mix(wall, DARK, 0.7)), box(0, top - 0.25, 0, w + 0.25, 0.5, d + 0.25, accent, { glow: 'light' }), box(0, top + 0.25, 0, w - 0.5, 0.25, d - 0.5, 0x59626f),
        ...[0, 1, 2, 3].flatMap((turn) => {
          const [long, deep] = turn % 2 ? [d, w / 2] : [w, front];
          return place([-1.5, -0.5, 0.5, 1.5].map((k) => k * (long / 4.4)).filter((x) => turn > 0 || Math.abs(x) > 2).flatMap((x) => [box(x, 0.5, deep, 1.5, 2.5, 0.5, 0x1b2130), ...[0.75, 1.25, 1.75, 2.25].map((y, i) => box(x, y, deep + 0.25, 1, 0.25, 0.25, i % 2 ? second : accent, { glow: 'light' }))]), 0, 0, 0, (turn * Math.PI) / 2);
        }),
        ...[-3.5, 3.75].map((x) => cyl(x, top + 0.5, -2.75, 2, 1, 2, 0xc9ced4)), ...lobby(front, accent),
      ],
    };
  },
  round({ extra }, { wall, accent, second }) {
    const [w, d, front] = [10, 9, 4.5];
    const floors = 3 + extra;
    const top = 4.5 + floors * 2;
    return {
      width: w, depth: d, walls: 4.5, height: top + 0.5, sign: { y: 3.15, width: 7 }, board: [-3.25, 4.75, 3.25], seat: [0.25, top + 0.5, -0.5],
      model: [
        ...base(w, d), box(0, 0, 0, w, 4.5, d, wall), box(0, 4.25, 0, w + 0.5, 0.5, d + 0.5, accent), ...allSides(w, d, [1], { frame: accent, height: 1.75 }, () => 0.4), ...shopfront(w, front, accent),
        cyl(0, 4.75, -0.5, 7.5, top - 4.75, 7.5, 0x8fc9e4, GLASS), ...Array.from({ length: floors + 1 }, (_, i) => cyl(0, 4.75 + i * 2 - (i === floors ? 0.25 : 0), -0.5, 8, 0.5, 8, i % 2 ? second : accent)), ...door(front, accent),
      ],
    };
  },
} satisfies Record<string, Form>;
export type FormId = keyof typeof FORMS;

/** `paint` : d'autres couleurs, quand le même monument sert à deux adresses. */
type Landmark = (look: Look, paint?: Paint) => Draft;
const [GOLD, STONE, SLATE, BLUE, RED] = [0xf2c14e, 0xf3e8cf, 0x55697a, 0x1f3fa0, 0xe1252f];
const LIT = { glow: 'light' } as const;
const flag = (x: number, y: number, z: number, colors: readonly number[] = [BLUE, WHITE, RED]): Prim[] => [cyl(x, y, z, 0.25, 3.5, 0.25, 0xe9ecef), ...colors.map((color, i) => box(x + 0.5 + i * 0.75, y + 2, z, 0.75, 1.5, 0.25, color))];
const portico = (count: number, gap: number, front: number, high: number, color = WHITE): Prim[] => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * gap).filter((x) => Math.abs(x) > 1).map((x) => cyl(x, 0, front, 0.75, high, 0.75, color));

/** Quelques adresses que tout le monde reconnaît, en miniature. */
export const LANDMARKS = {
  elysee({ rand }) {
    const front = 4.5;
    return {
      width: 11.5, depth: 9, walls: 6.5, height: 9, accent: 0x1f3f7a, sign: { y: 5, width: 5, out: -1.5 }, board: [-4.25, 6.25, 2.5],
      model: [
        ...base(11.5, 9, 0xdccfb2), box(0, 0, -1.25, 11.5, 6.25, 6.5, STONE), ...allSides(11.5, 6.5, [1, 4], { frame: WHITE, height: 1.75 }, rand).map((p) => ({ ...p, at: [p.at[0], p.at[1], p.at[2] - 1.25] as const })),
        // Avant-corps : colonnes, fronton et horloge
        box(0, 0, 1.75, 5.5, 6.75, 2, STONE), ...pair(cyl(1.5, 0, 3, 0.625, 4.75, 0.625, WHITE), cyl(2.5, 0, 3, 0.625, 4.75, 0.625, WHITE)), box(0, 4.5, 2.25, 6, 0.5, 2, WHITE), prism(0, 6.75, 1.75, 2.25, 1.25, 6, WHITE, { turn: [0, Math.PI / 2, 0] }), cyl(0, 7, 3, 0.75, 0.25, 0.75, GOLD, { turn: [Math.PI / 2, 0, 0] }),
        // Ailes basses qui ferment la cour, et leurs réverbères
        ...pair(box(4.75, 0, 3.25, 2, 3.25, 2.5, STONE), box(4.75, 3.25, 3.25, 2.25, 0.25, 2.75, WHITE), box(4.75, 3.5, 3.25, 1.75, 0.75, 2.25, SLATE), ...windowAt(4.75, 1, front, { frame: WHITE, light: LIGHTS[0], width: 1 }), box(3.25, 0, front + 0.5, 0.25, 1.75, 0.25, DARK), ball(3.25, 1.75, front + 0.5, 0.5, 0.5, 0.5, 0xffe3a0, LIT)),
        box(0, 6.25, -1.25, 12, 0.5, 7, WHITE), box(0, 6.75, -1.25, 11, 1.25, 6, SLATE), box(0, 8, -1.25, 9.5, 0.5, 4.5, SLATE), ...pair(box(4.25, 6.75, 1.5, 1, 1.25, 0.75, WHITE), box(4.25, 7, 1.75, 0.5, 0.75, 0.5, LIGHTS[0], GLASS)),
        ...flag(0, 8.5, -1.25), ...door(2.75, 0x1f3f7a), box(0, 0, 3.75, 4, 0.25, 1.5, 0xe2dac9),
      ],
    };
  },
  assembly({ rand }) {
    const [w, d, front] = [11.5, 8.5, 4.25];
    return {
      width: w, depth: d, walls: 7, height: 9.25, accent: BLUE, sign: { y: 5.5, width: 8, out: 1.25 }, board: [-4.25, 7.25, -1],
      model: [
        ...base(w, d, 0xcfc6b4), box(0, 0, -0.5, w, 6.5, d - 1, STONE), ...allSides(w, d - 1, [1.25, 4], { frame: WHITE }, rand).filter((p) => p.at[2] < 3), box(0, 0, front + 0.75, w, 0.25, 1.5, 0xe2dac9),
        ...portico(10, 1.15, front + 0.5, 5.25), box(0, 5.25, 0.75, w + 0.25, 1.75, d, WHITE), prism(0, 7, 0.75, d, 2, w, STONE, { turn: [0, Math.PI / 2, 0] }), box(0, 7.25, front + 0.75, 3, 0.75, 0.25, GOLD), ...flag(0, 8.75, -1), ...door(3, 0x2f4a7a),
      ],
    };
  },
  /** Le Sénat et les grandes coupoles : un dôme d'ardoise au milieu. */
  dome({ rand }, { wall, accent, second } = { wall: STONE, accent: 0x7a2e3a, second: SLATE }) {
    const [w, d, front] = [11, 8.5, 4.25];
    return {
      width: w, depth: d, walls: 6.25, height: 6.75, accent, sign: { y: 3, width: 7 }, board: [-4, 6.75, 2.5],
      model: [
        ...base(w, d, 0xcfc6b4), box(0, 0, 0, w, 6.25, d, wall), ...allSides(w, d, [1, 4], { frame: WHITE, height: 1.75 }, rand), ...pair(...windowAt(3.75, 1, front, { frame: WHITE, light: LIGHTS[1] })), box(0, 6.25, 0, w + 0.5, 0.5, d + 0.5, WHITE),
        ...pair(box(4.25, 6.75, 0, 2.25, 2, d - 0.5, second)), box(0, 6.75, 0, 5.5, 2, 5.5, wall), ...Array.from({ length: 8 }, (_, i) => cyl(Math.sin((i * Math.PI) / 4) * 2.5, 8.75, Math.cos((i * Math.PI) / 4) * 2.5, 0.5, 2, 0.5, WHITE)), cyl(0, 8.75, 0, 4, 2, 4, 0xe6d8bb), cyl(0, 10.75, 0, 5.75, 0.5, 5.75, WHITE), ball(0, 8.75, 0, 5.25, 5.25, 5.25, second), cyl(0, 13.75, 0, 1, 1.25, 1, WHITE), cone(0, 15, 0, 1.25, 1.25, 1.25, GOLD),
        ...door(front, accent),
      ],
    };
  },
  bercy({ rand }) {
    const [w, d, front] = [11.5, 9, 4.5];
    return {
      width: w, depth: d, walls: 9, height: 9.5, accent: 0x2b4a6b, sign: { y: 5.25, width: 8 }, board: [0, 9.75, 2],
      model: [
        ...base(w, d), ...pair(box(4.25, 0, 0, 3, 5, d, 0xe4e0d6), ...storeys(2, 0.75).flatMap((y) => windowAt(4.25, Math.min(y, 3), front, { frame: 0x9fb0bd, light: LIGHTS[1], height: 1.25 }))), box(0, 5, 0, w, 4, d, 0xe4e0d6), ...[5.5, 7.25].flatMap((y) => [box(0, y, 0, w + 0.25, 1, d - 1, 0x8fc9e4, GLASS), box(0, y, 0, w - 1, 1, d + 0.25, 0x8fc9e4, GLASS)]),
        ...Array.from({ length: 5 }, (_, i) => box((i - 2) * 2.25, 5, 0, 0.5, 4, d + 0.5, 0xd2ccbe)), box(0, 9, 0, w + 0.5, 0.5, d + 0.5, 0x2b4a6b), box(0, 0, -0.75, 5.5, 4.75, 5.5, 0x9fdcf0, GLASS), box(0, 0, 2, 5.5, 3.5, 0.5, 0xe4e0d6), ...(rand() < 2 ? lobby(2.25, 0x2b4a6b) : []), ...flag(3, 9.5, -2),
      ],
    };
  },
  cityhall({ rand }) {
    const [w, d, front] = [11.5, 8.5, 4.25];
    return {
      width: w, depth: d, walls: 6.25, height: 9, accent: 0x274b8f, sign: { y: 3, width: 7 }, board: [-4.25, 10, 2],
      model: [
        ...base(w, d, 0xcfc6b4), box(0, 0, 0, w, 6.25, d, 0xeadfc4), ...allSides(w, d, [1, 4], { frame: WHITE, height: 1.75 }, rand), ...pair(...windowAt(3.75, 1, front, { frame: WHITE, light: LIGHTS[1] })), box(0, 3, 0, w + 0.25, 0.25, d + 0.25, WHITE), box(0, 6.25, 0, w + 0.5, 0.5, d + 0.5, WHITE),
        ...pair(box(4.25, 6.75, 0, 2.75, 1, d - 0.5, 0xeadfc4), box(4.25, 7.75, 0, 2.5, 2, d - 1, SLATE), box(4.25, 9.75, 0, 1.5, 0.5, d - 2.5, SLATE)), box(0, 6.75, 0, 5.5, 1.75, d - 1, SLATE), ...[-3, -1, 1, 3].map((x) => box(x, 6.75, front, 0.25, 0.75, 0.25, GOLD)),
        box(0, 6.75, 0.5, 2.75, 5, 2.75, 0xeadfc4), cyl(0, 9.75, 1.9, 1.75, 0.25, 1.75, 0xfffdf5, { turn: [Math.PI / 2, 0, 0] }), box(0, 9.75, 2, 0.25, 0.75, 0.25, DARK), box(0.25, 9.625, 2, 0.5, 0.25, 0.25, DARK), box(0, 11.75, 0.5, 3.25, 0.5, 3.25, WHITE), cone(0, 12.25, 0.5, 3, 3, 3, SLATE), ball(0, 15, 0.5, 0.5, 0.5, 0.5, GOLD, LIT), ...door(front, 0x274b8f),
      ],
    };
  },
  pyramid({ rand }) {
    const [w, d] = [11.5, 9.25];
    return {
      width: w, depth: d, walls: 4.25, height: 5, accent: 0x8a6a2f, sign: { y: 3.1, width: 5, out: -0.5 }, board: [-4.25, 5.5, -2.5],
      model: [
        ...base(w, d, 0xdccfb2), box(0, 0, -3.5, w, 4.25, 2.25, STONE), ...pair(box(4.75, 0, 0, 2, 4.25, 7, STONE), box(4.75, 4.25, 0, 2.25, 0.75, 7.25, SLATE)), box(0, 4.25, -3.5, w + 0.25, 1, 2.5, SLATE), ...pair(...place([-2, 0, 2].flatMap((x) => windowAt(x, 1, 5.75, { frame: WHITE, light: LIGHTS[0], width: 1 })), 0, 0, 0, Math.PI / 2)), ...place([-4, -1.5, 1.5, 4].flatMap((x) => windowAt(x, 1, 4.625, { frame: WHITE, light: LIGHTS[0] })), 0, 0, 0, Math.PI),
        ...Array.from({ length: 11 }, (_, i) => box(0, 0.25 + i * 0.5, 0, 6.75 - i * 0.6, 0.5, 6 - i * 0.53, i % 2 ? 0xbfe9f5 : 0x9fdcf0, GLASS)), box(0, 5.5, 0, 0.5, 0.25, 0.5, WHITE, LIT),
        box(0, 0, 3.25, 4.5, 3, 1.25, 0xe6eef0), box(0, 3, 3.25, 5, 1.5, 1.5, 0x8a6a2f), ...(rand() < 2 ? door(3.75, 0x8a6a2f) : []),
      ],
    };
  },
  eiffel() {
    const [w, d, front] = [10.5, 9, 4.5];
    const iron = 0x8a5f3c;
    const leg = (y: number, h: number, from: number, to: number, size: number): Prim[] => Array.from({ length: Math.round(h / 0.5) }, (_, i) => { const r = from + ((to - from) * i) / Math.round(h / 0.5); return [-1, 1].flatMap((x) => [-1, 1].map((z) => box(x * r, y + i * 0.5, -0.75 + z * r, size, 0.5, size, i % 2 ? iron : 0x9c6d47))); }).flat();
    return {
      width: w, depth: d, walls: 3.5, height: 4, accent: iron, sign: { y: 2.75, width: 7 }, board: [-3.75, 3.75, 3.25],
      model: [
        ...base(w, d), box(0, 0, 0, w, 3.5, d, 0xe9dcc3), ...allSides(w, d, [0.75], { frame: iron }, () => 0.3), ...shopfront(w, front, iron, 1.5), box(0, 3.25, 0, w + 0.5, 0.5, d + 0.5, iron), ...door(front, iron),
        ...leg(3.75, 3.5, 3, 1.875, 1), box(0, 7.25, -0.75, 5.25, 0.5, 5.25, iron), box(0, 7.75, -0.75, 5, 0.25, 5, GOLD, LIT), ...leg(8, 3, 1.5, 0.875, 0.75), box(0, 11, -0.75, 3, 0.5, 3, iron), ...leg(11.5, 4, 0.5, 0.25, 0.5), box(0, 13, -0.75, 0.75, 5, 0.75, iron), box(0, 18, -0.75, 1.25, 0.5, 1.25, iron), cyl(0, 18.5, -0.75, 0.25, 2, 0.25, iron), ball(0, 20.25, -0.75, 0.5, 0.5, 0.5, 0xffe3a0, LIT),
      ],
    };
  },
  station({ rand }) {
    const [w, d, front] = [11.5, 9, 4.5];
    return {
      width: w, depth: d, walls: 5, height: 8, accent: 0x8a2846, sign: { y: 3.35, width: 6 }, board: [1.5, 8, 2],
      model: [
        ...base(w, d, 0xcfc6b4), box(0, 0, 0, w, 5, d, 0xeee2c8), ...allSides(w, d, [1], { frame: WHITE, height: 2 }, rand), box(0, 4.75, 0, w + 0.5, 0.5, d + 0.5, WHITE),
        // Verrière en demi-lune
        ...Array.from({ length: 6 }, (_, i) => { const width = 7.5 * Math.sqrt(1 - (i / 6.3) ** 2); return [box(1.5, 5.25 + i * 0.5, 0, width, 0.5, d - 0.5, 0x7f8792), box(1.5, 5.25 + i * 0.5, 0, Math.max(1, width - 1), 0.5, d, i % 3 === 2 ? WHITE : 0xffe0a3, i % 3 === 2 ? {} : GLASS)]; }).flat(),
        // Tour de l'horloge
        box(-4.25, 0, 2.75, 2.75, 11, 2.75, 0xe6d6b5), box(-4.25, 11, 2.75, 3.25, 0.5, 3.25, WHITE), cone(-4.25, 11.5, 2.75, 3, 2.5, 3, SLATE), cyl(-4.25, 9.625, 4.1, 2, 0.25, 2, 0xfffdf5, { turn: [Math.PI / 2, 0, 0] }), box(-4.25, 9.5, 4.25, 0.25, 0.75, 0.25, DARK), box(-4, 9.5, 4.25, 0.5, 0.25, 0.25, DARK), ...[0, 1].map((i) => box(-4.25, 2.5 + i * 2.75, 4.125, 0.75, 1.5, 0.25, LIGHTS[i], GLASS)),
        // Un train attend sous la verrière
        box(3, 0, front, 2.75, 3, 0.5, 0x7f8792), box(3, 0, front + 0.125, 2.25, 2.75, 0.5, 0x23262f), box(3, 0.25, front + 0.5, 1.75, 2, 0.5, 0x8a2846), box(3, 1.25, front + 0.625, 1.25, 0.625, 0.5, 0xbfe9f5, GLASS), ...[-0.5, 0.5].map((x) => box(3 + x, 0.5, front + 0.625, 0.375, 0.25, 0.5, 0xfff6d8, LIT)), ...door(front, 0x8a2846),
      ],
    };
  },
  subway({ rand }) {
    const [w, d, front] = [11, 9, 4.5];
    const top = 5.5;
    const green = 0x3f7f5f;
    return {
      width: w, depth: d, walls: top, height: top + 0.75, accent: 0x1f5fb0, sign: { y: 3.6, width: 6.5 }, board: [-3.75, 9.5, 0],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, 0xf4f6f4), ...[0.75, 1.75, 2.75, 3.75, 4.75].map((y) => box(0, y, 0, w + 0.125, 0.125, d + 0.125, 0xdfe5e4)), ...allSides(w, d, [1], { frame: 0x1f5fb0 }, rand), ...roof(w, d, top, 0x1f5fb0),
        // La rame, sur le toit
        box(0, top + 1, -1.25, 9.5, 2.75, 2.75, 0x3fb0a0), box(0, top + 1.25, -1.25, 9.625, 0.5, 2.875, WHITE), ...[-3.75, -1.25, 1.25, 3.75].map((x) => box(x, top + 2.25, -1.25, 1.5, 1, 3, 0xbfe9f5, GLASS)), ...[-3.5, 3.5].flatMap((x) => [-1, 1].map((s) => cyl(x, top + 0.5, -1.25 + s, 0.875, 0.375, 0.875, DARK, { turn: [Math.PI / 2, 0, 0] }))),
        // Candélabres de l'entrée
        ...pair(cyl(2.75, 0, front + 1, 0.375, 3.25, 0.375, green), ball(2.75, 3, front + 1.125, 0.75, 0.875, 0.75, 0xffa34d, LIT), box(3.75, 0, front + 0.75, 1.75, 1, 0.25, green), ball(4.25, 0.75, front + 0.75, 0.5, 0.5, 0.25, green)), ...door(front, 0x1f5fb0),
      ],
    };
  },
  airliner({ rand }) {
    const [w, d, front] = [11.5, 9, 4.5];
    const top = 5.5;
    return {
      width: w, depth: d, walls: top, height: top + 0.75, accent: 0x00205b, sign: { y: 3.35, width: 7 }, board: [-4, top + 0.75, 3.25],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, 0xe6ebf0), ...allSides(w, d, [1], { frame: 0x00205b }, rand), ...pair(box(4, 0, front, 2.75, 3, 0.5, 0xc3ccd4)), ...roof(w, d, top, 0x00205b),
        // Le nez à gauche, sous la pancarte ; la dérive et les ailes en flèche restent bien visibles.
        box(0, top + 1.25, -0.5, 10, 2, 2, WHITE), box(0, top + 1.5, -0.5, 10, 1.5, 2.25, WHITE), box(-5.25, top + 1.5, -0.5, 0.75, 1.25, 1.5, WHITE), box(-4.5, top + 2.5, -0.5, 1, 0.5, 2.375, 0x26304a), box(0, top + 2.25, -0.5, 7.5, 0.375, 2.375, 0x9fdcf0, GLASS),
        ...[-1, 1].flatMap((s) => [box(0, top + 1.25, -0.5 + s * 1.5, 3, 0.5, 1.25, 0xd5dde6), box(0.75, top + 1.375, -0.5 + s * 2.625, 2.25, 0.375, 1.25, 0xd5dde6), box(1.5, top + 1.5, -0.5 + s * 3.75, 1.5, 0.375, 1.25, 0xd5dde6), box(1.75, top + 1.5, -0.5 + s * 4.25, 1.25, 1, 0.25, 0x00205b), box(-0.75, top + 0.5, -0.5 + s * 2.5, 1.75, 0.875, 0.875, 0x00205b)]),
        box(4.5, top + 3.25, -0.5, 1.5, 1, 0.5, 0x00205b), box(4.75, top + 4.25, -0.5, 1.25, 1.5, 0.5, 0x00205b), box(4.75, top + 2.75, -0.5, 1, 0.375, 4.5, 0xd5dde6), ...[-3.5, 1.5].map((x) => box(x, top + 0.5, -0.5, 0.375, 0.75, 0.375, STEEL)),
        ...door(front, 0x00205b),
      ],
    };
  },
  launcher({ rand }) {
    const [w, d, front] = [11, 9, 4.5];
    return {
      width: w, depth: d, walls: 4.25, height: 5, accent: 0x1b2f63, sign: { y: 3, width: 6 }, board: [-3.75, 4.75, 3],
      model: [
        ...base(w, d), box(0, 0, 0.75, w, 4.25, 7.5, 0xe9ecef), ...allSides(w, 7.5, [1], { frame: 0x1b2f63 }, rand).map((p) => ({ ...p, at: [p.at[0], p.at[1], p.at[2] + 0.75] as const })), box(0, 4, 0.75, w + 0.25, 0.5, 7.75, 0x1b2f63),
        cyl(1, 4.5, 0, 3.5, 0.5, 3.5, 0x59626f), cyl(1, 5, 0, 1, 0.75, 1, 0xffa94d, LIT), cyl(1, 5.75, 0, 2.25, 9, 2.25, WHITE), cyl(1, 8.25, 0, 2.375, 0.5, 2.375, 0x1b2f63), cyl(1, 12.5, 0, 2.375, 0.75, 2.375, 0x1b2f63), cone(1, 14.75, 0, 2.25, 3, 2.25, WHITE),
        ...[-1, 1].flatMap((s) => [cyl(1 + s * 1.75, 5.25, 0, 1.25, 5, 1.25, 0xe9ecef), cone(1 + s * 1.75, 10.25, 0, 1.25, 1.5, 1.25, 0x1b2f63)]), box(-2.25, 4.5, -1.25, 1, 11.5, 1, RED), ...[7, 10, 13].map((y) => box(-1, y, -1, 2, 0.375, 0.5, RED)), box(1, 11, 1.125, 0.75, 1, 0.25, BLUE), ...door(front, 0x1b2f63),
      ],
    };
  },
  reactor({ rand }) {
    const [w, d, front] = [11.5, 9, 4.5];
    const tower = (x: number, h: number): Prim[] => [cyl(x, 0, -2, 4.75, h * 0.6, 4.75, 0xe6e3da, { taper: 0.68 }), cyl(x, h * 0.6, -2, 3.25, h * 0.4, 3.25, 0xf0ede6, { taper: 1.22 }), cyl(x, h - 0.5, -2, 4, 0.5, 4, 0xff6a13)];
    return {
      width: w, depth: d, walls: 4, height: 4.75, accent: 0x10367a, sign: { y: 2.9, width: 7 }, board: [-3.75, 4.5, 3], chimney: [3.25, 10.25, -2],
      model: [
        ...base(w, d), ...tower(3.25, 10), ...tower(-3.25, 8.5), box(0, 0, 2.5, w, 4, 4, 0xf4f6f8), ...pair(...windowAt(3.75, 1, front, { frame: 0x10367a, light: LIGHTS[1], width: 1.75 })), ...[1, -1].flatMap((s) => place(windowAt(-s * 2.5, 1, w / 2, { frame: 0x10367a, light: LIGHTS[rand() < 0.5 ? 0 : 2] }), 0, 0, 0, (s * Math.PI) / 2)), box(0, 3.75, 2.5, w + 0.5, 0.5, 4.5, 0x10367a), box(0, 3.75, front + 0.25, w + 0.5, 0.5, 0.25, 0xff6a13),
        cyl(1.25, 4.25, 2.25, 3.25, 1.5, 3.25, 0xdfe5ea), ball(1.25, 4.25, 2.25, 3.25, 3, 3.25, 0xdfe5ea), ...door(front, 0x10367a),
      ],
    };
  },
  bevel() {
    const [w, d, front] = [11, 9, 4.5];
    const slab = (s: number, h: number): Prim[] => [
      box(s * 3, 4.5, -1, 4, h, 5.5, 0x3b404b), ...Array.from({ length: Math.floor(h / 2) }, (_, i) => box(s * 3, 5 + i * 2, -1, 4.25, 1.25, 5.75, i % 3 === 1 ? 0xffe0a3 : 0x8fb0c9, GLASS)), ...[0, 1, 2, 3].map((i) => box(s * (3 + i * 0.5), 4.5 + h + i * 0.5, -1, 4 - i, 0.5, 5.5, 0x3b404b)), box(s * 1.125, 4.5, 1.875, 0.25, h, 0.25, RED, LIT),
    ];
    return {
      width: w, depth: d, walls: 4.5, height: 18, accent: RED, sign: { y: 3.15, width: 8 }, board: [0, 5, 3],
      model: [...base(w, d), box(0, 0, 0, w, 4.5, d, 0xe9ecef), box(0, 4.25, 0, w + 0.5, 0.25, d + 0.5, DARK), ...allSides(w, d, [1], { frame: DARK, height: 1.75 }, () => 0.4), ...shopfront(w, front, DARK, 1.75), ...slab(-1, 12), ...slab(1, 10), ...lobby(front, RED)],
    };
  },
  flatpack({ rand }) {
    const [w, d, front] = [11.5, 9.25, 4.625];
    const top = 6.5;
    const [blue, yellow] = [0x0b57a8, 0xffd400];
    return {
      width: w, depth: d, walls: top, height: top + 0.5, accent: yellow, sign: { y: 4, width: 8.5 }, board: [-4, top + 0.75, 3],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, blue), box(0, top, 0, w + 0.25, 0.25, d + 0.25, blue), ...place(facade(d, w / 2, [1.25], { frame: yellow }, rand), 0, 0, 0, Math.PI / 2), ...place(facade(d, w / 2, [1.25], { frame: yellow }, rand), 0, 0, 0, -Math.PI / 2), ...pair(box(3.75, 0.5, front, 2.5, 2.5, 0.25, yellow), box(3.75, 0.75, front + 0.125, 2, 2, 0.25, 0xffe9b8, GLASS)),
        // Une chaise géante, et le carton qui la contenait
        ...pair(box(1.75, top + 0.25, 0.5, 0.375, 2.5, 0.375, 0xe0b97a), box(1.75, top + 0.25, -2, 0.375, 5.75, 0.375, 0xe0b97a)), box(0, top + 2.5, -0.75, 4, 0.375, 3, yellow), ...[4, 5.25].map((y) => box(0, top + y, -2, 3.5, 0.625, 0.375, 0xe0b97a)), box(-4, top + 0.25, -1.75, 2.25, 3, 0.75, 0xc79a63), box(-4, top + 1.25, -1.25, 1.25, 1, 0.25, blue), ...lobby(front, yellow),
      ],
    };
  },
  fries({ rand }) {
    const [w, d, front] = [10.5, 8.5, 4.25];
    const [red, yellow] = [0xc8202f, 0xffc72c];
    return {
      width: w, depth: d, walls: 4, height: 6.25, accent: 0x264d36, sign: { y: 3.1, width: 7, out: 0.35 }, board: [-3.5, 6.25, 2.5],
      model: [
        ...base(w, d), box(0, 0, 0, w, 4, d, 0xf2e6d0), box(0, 0, 0, w + 0.25, 0.75, d + 0.25, 0x8a5a38), ...allSides(w, d, [1], { frame: 0x264d36 }, rand), ...shopfront(w, front, 0x264d36, 1.5), box(0, 4, 0, w + 1, 1, d + 0.75, red), box(0, 5, 0, w - 0.25, 1, d - 0.75, red), box(0, 6, 0, w - 2, 0.25, d - 2.5, 0x8a1520), ...pair(box(3.5, 4, front + 0.375, 0.5, 1, 0.25, yellow, LIT)),
        ...[-1.5, -1, -0.5, 0, 0.5, 1, 1.5].flatMap((x, i) => [box(1 + x, 8, -0.75 + ((i * 3) % 4) * 0.375, 0.5, 2.25 + ((i * 5) % 4) * 0.5, 0.5, yellow), box(1 + x * 0.8, 8, 0.75 - ((i * 2) % 3) * 0.5, 0.5, 1.75 + ((i * 7) % 4) * 0.5, 0.5, 0xf2b632)]),
        box(1, 6.25, 0, 3, 0.75, 2, red), box(1, 7, 0, 3.5, 1, 2.25, red), box(1, 8, 0, 4, 1, 2.5, red), box(1, 8, 0, 3.5, 1, 2, 0, { cut: true }), box(1, 7.25, 1.25, 1.25, 1, 0.25, yellow), ...door(front, 0x264d36),
      ],
    };
  },
  sails({ rand }) {
    const [w, d, front] = [11, 9, 4.5];
    const leather = 0x6b4426;
    const sail = (x: number, z: number, h: number, wide: number, lean: number): Prim[] => Array.from({ length: Math.round(h / 0.5) }, (_, i) => { const t = i / Math.round(h / 0.5); return box(x + lean * t * t * 3, 4.75 + i * 0.5, z, wide * (1 - t * t * 0.85), 0.5, 1, i % 4 === 3 ? WHITE : 0xcfeaf4, i % 4 === 3 ? {} : GLASS); });
    return {
      width: w, depth: d, walls: 4.5, height: 5, accent: leather, sign: { y: 3.1, width: 7.5 }, board: [-3.75, 5, 3.25],
      model: [...base(w, d), box(0, 0, 0, w, 4.5, d, 0xf4ecdc), box(0, 4.25, 0, w + 0.5, 0.5, d + 0.5, leather), ...allSides(w, d, [1], { frame: GOLD, height: 1.75 }, rand), ...shopfront(w, front, GOLD), ...sail(-2.25, -2, 7, 5, -0.5), ...sail(1.75, -1, 9, 5.5, 0.5), ...sail(0, 0.75, 5, 5, 0.3), ...door(front, leather)],
    };
  },
  ring({ rand }) {
    const [w, d, front] = [11.5, 9, 4.5];
    return {
      width: w, depth: d, walls: 4, height: 4.75, accent: 0x6d7280, sign: { y: 3, width: 6.5 }, board: [-3.75, 4.5, 3.25],
      model: [
        ...base(w, d, 0xdfe3e6), box(0, 0, 0, w, 3.75, d, 0xf6f7f8), ...allSides(w, d, [0.75], { frame: 0xb9c0c8, height: 2 }, rand), ...shopfront(w, front, 0xb9c0c8), box(0, 3.75, 0, w + 0.25, 0.25, d + 0.25, 0xb9c0c8), box(0, 4, 0, w - 0.5, 0.25, d - 0.5, 0x7ab552),
        cyl(0, 4.25, -0.25, 8.5, 2.25, 8.25, 0xbfe6f2, GLASS), cyl(0, 6.5, -0.25, 9, 0.5, 8.75, WHITE), cyl(0, 4.25, -0.25, 5, 3, 5, 0, { cut: true }), cyl(0, 4, -0.25, 5, 0.375, 5, 0x7ab552), cyl(0, 4.25, -0.25, 0.5, 1.25, 0.5, 0x7a5236), ball(0, 5, -0.25, 2.75, 2.5, 2.75, 0x5f9d43), ...[[-0.75, 6], [0.75, 6.5], [0.25, 5.75]].map(([x, y]) => ball(x, y, 1, 0.5, 0.5, 0.5, RED)), ...lobby(front, 0x6d7280),
      ],
    };
  },
  spheres({ rand }) {
    const [w, d, front] = [11.5, 9, 4.5];
    const top = 4.25;
    return {
      width: w, depth: d, walls: top, height: top + 0.75, accent: 0xff9900, sign: { y: 3, width: 7 }, board: [-4, 9.25, 1],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, 0x232f3e), ...allSides(w, d, [1], { frame: 0xff9900 }, rand), ...shopfront(w, front, 0xff9900, 1.75), ...roof(w, d, top, 0xff9900),
        ...[[-2.75, 5], [2.25, 6]].flatMap(([x, size]) => [ball(x, top + 0.25, -1, size, size, size, 0xbfe6f2, GLASS), cyl(x, top + size / 2, -1, size + 0.25, 0.25, size + 0.25, WHITE), box(x, top + 0.25, -1, 0.25, size + 0.25, size + 0.25, WHITE)]),
        ...[[3.25, 0.5, 3], [4.5, 0.5, 2.75], [3.75, 1.5, 2.75]].flatMap(([x, y, z]) => [box(x, top + y, z, 1.25, 1, 1.25, 0xd9b26a), box(x, top + y, z, 0.25, 1.125, 1.375, 0x3f9fd8)]), ...lobby(front, 0xff9900),
      ],
    };
  },
  playground({ rand }) {
    const [w, d, front] = [11, 9, 4.5];
    const [b, r, y, g] = [0x4285f4, 0xea4335, 0xfbbc05, 0x34a853];
    return {
      width: w, depth: d, walls: 3.5, height: 9.5, accent: b, sign: { y: 3.6, width: 7, out: 0.1 }, board: [-3.75, 7, 2.75],
      model: [
        ...base(w, d), box(0, 0, 0, w, 3.5, d, 0xf6f7f8), ...allSides(w, d, [0.75], { frame: b }, rand), ...shopfront(w, front, y, 1.75), box(-2.75, 3.5, -0.5, 5, 3, 7, b), box(2.75, 3.5, -1, 4.75, 3, 6, r), box(-1.5, 6.5, -1.25, 5, 3, 5, y), box(2.75, 6.5, -1.5, 3.25, 1.5, 4, g),
        ...place(facade(7, 5.25, [4], { frame: WHITE }, rand), 0, 0, 0, -Math.PI / 2), ...place(facade(6, 5.125, [4], { frame: WHITE }, rand), 0, 0, -1, Math.PI / 2), ...facade(5, 1.25, [7.25], { frame: WHITE }, rand).map((p) => ({ ...p, at: [p.at[0] - 1.5, p.at[1], p.at[2]] as const })), ...place(facade(9, 4, [4], { frame: WHITE }, rand), 0, 0, 0, Math.PI),
        // Toboggan, du toit jusqu'à la terrasse
        ...Array.from({ length: 12 }, (_, i) => box(1.5 + i * 0.3, 9 - i * 0.44, 1.25 + i * 0.12, 0.5, 0.375, 1.25, i % 2 ? g : 0x5bc47a)), ...lobby(front, b),
      ],
    };
  },
  castle({ rand }, { wall: pink, accent: blue, second } = { wall: 0xf4c4d4, accent: 0x3f6fc8, second: 0xfbe3ea }) {
    const [w, d, front] = [11, 9, 4.5];
    const turret = (x: number, z: number, h: number, size: number): Prim[] => [cyl(x, 0, z, size, h, size, second), cyl(x, h, z, size + 0.375, 0.375, size + 0.375, WHITE), cone(x, h + 0.375, z, size + 0.5, size * 1.75, size + 0.5, blue), ball(x, h + size * 1.75 + 0.125, z, 0.375, 0.375, 0.375, GOLD, LIT)];
    return {
      width: w, depth: d, walls: 5, height: 10, accent: blue, sign: { y: 3.2, width: 6 }, board: [-3.25, 6, 2.5],
      model: [
        ...base(w, d), box(0, 0, 0, w - 1.5, 5, d - 1, pink), ...allSides(w - 1.5, d - 1, [1], { frame: WHITE }, rand), ...Array.from({ length: 7 }, (_, i) => box((i - 3) * 1.375, 5, front - 0.75, 0.75, 0.625, 0.5, pink)), box(0, 5, -1, 6, 3.5, 5, second), prism(0, 8.5, -1, 6.5, 2, 5.5, blue), box(0, 0, front - 0.25, 4.5, 5.5, 0.5, second),
        ...pair(...turret(4.5, 3.25, 6.5, 1.75), ...turret(4.5, -3.25, 7.5, 1.75), ...turret(2, 1, 10, 1.25)), ...turret(0, -1.5, 13, 1.75), box(0, 6.25, 1.5, 1.25, 1.5, 0.25, 0xffe0a3, GLASS), ...door(front, 0x7a4a2c),
      ],
    };
  },
  stadium({ rand }, { wall: navy, accent: red, second } = { wall: 0x14284b, accent: 0xd8263c, second: 0x4fa35a }) {
    const [w, d, front] = [11.5, 9.25, 4.625];
    return {
      width: w, depth: d, walls: 4.25, height: 5.75, accent: red, sign: { y: 3, width: 7.5 }, board: [0, 6.25, 3.25],
      model: [
        ...base(w, d), box(0, 0, 0, w, 4.25, d, navy), ...allSides(w, d, [1], { frame: WHITE }, rand), ...shopfront(w, front, WHITE, 1.75), box(0, 4.25, 0, w, 0.5, d, red), box(0, 4.75, 0, w + 0.5, 0.5, d + 0.5, navy), box(0, 5.25, 0, w + 0.75, 0.5, d + 0.75, 0xe9ecef), box(0, 4.25, 0, 8, 2, 5.75, 0, { cut: true }), box(0, 4.75, 0, 9.5, 1.5, 7.25, 0, { cut: true }), box(0, 4, 0, 8, 0.375, 5.75, second),
        box(0, 4.25, 0, 0.25, 0.25, 5.5, WHITE), cyl(0, 4.25, 0, 2, 0.19, 2, WHITE), cyl(0, 4.25, 0, 1.5, 0.25, 1.5, second), ...[-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [box(x * 5.25, 5.5, z * 4, 0.25, 4.5, 0.25, STEEL), box(x * 5.25, 9.75, z * 4, 1.5, 0.875, 0.375, 0xfff6d8, LIT)])), ...door(front, red),
      ],
    };
  },
  opera({ rand }, { wall, accent, second } = { wall: 0xefdfb8, accent: 0x7a2436, second: 0x6fa892 }) {
    const [w, d, front] = [11.5, 8.75, 4.375];
    return {
      width: w, depth: d, walls: 6.5, height: 7, accent, sign: { y: 5, width: 7.5, out: 0.75 }, board: [-4, 7, 0],
      model: [
        ...base(w, d, 0xcfc6b4), box(0, 0, 0, w, 6.5, d, wall), ...allSides(w, d, [1.25], { frame: WHITE, height: 2 }, rand), ...pair(...windowAt(3.75, 1.25, front, { frame: GOLD, light: LIGHTS[0], height: 2 })), ...portico(8, 1.4, front + 0.75, 4.5, 0xf5ead2), box(0, 4.5, 0.5, w + 0.25, 0.5, d + 0.75, GOLD), box(0, 6.25, 0.25, w + 0.5, 0.5, d + 0.75, WHITE),
        ...pair(box(4.75, 6.75, front, 1, 0.5, 1, WHITE), box(4.75, 7.25, front, 0.375, 1.25, 0.375, GOLD, LIT), ball(4.75, 8.25, front, 0.625, 0.625, 0.625, GOLD, LIT)), cyl(0, 6.75, -0.75, 7, 1, 7, wall), ball(0, 5.75, -0.75, 6.5, 5.5, 6.5, second), cyl(0, 11, -0.75, 1.25, 0.75, 1.25, GOLD), cone(0, 11.75, -0.75, 1, 1, 1, GOLD, LIT), ...door(front, accent),
      ],
    };
  },
  tires({ rand }) {
    const [w, d, front] = [11, 9, 4.5];
    const top = 5;
    const ringOf = (y: number, size: number, h = 0.75): Prim => ({ ...cyl(1.5, top + y, -0.5, size, h, size, WHITE) });
    return {
      width: w, depth: d, walls: top, height: top + 0.75, accent: 0x1d3f94, sign: { y: 3.1, width: 7 }, board: [-3.5, top + 0.75, 3],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, 0xf4d13d), box(0, top - 0.25, 0, w + 0.25, 0.25, d + 0.25, 0x1d3f94), ...allSides(w, d, [1], { frame: 0x1d3f94 }, rand), ...pair(...windowAt(3.75, 1, front, { frame: 0x1d3f94, light: LIGHTS[1], width: 1.75 })), ...roof(w, d, top, 0x1d3f94),
        // Des pneus blancs empilés, une écharpe et un salut
        ringOf(0.5, 3.75), ringOf(1.375, 4.25), ringOf(2.25, 4.25), ringOf(3.125, 3.75), ringOf(4, 3), box(1.5, top + 3.75, -0.5, 3, 0.375, 3, 0x1d3f94), ringOf(5, 2.5), ringOf(5.75, 2.25, 0.5), ...[0, 1, 2].map((i) => cyl(3.75 + i * 0.375, top + 2.75 + i * 0.75, -0.5, 1.25, 0.625, 1.25, WHITE)), cyl(-0.75, top + 2, -0.5, 1.25, 1.75, 1.25, WHITE),
        ...[1, 2].map((x) => box(x, top + 5.25, 0.75, 0.375, 0.5, 0.25, DARK)), box(1.5, top + 4.75, 0.875, 1, 0.25, 0.25, DARK), ...[[-3.75, 0], [-3.75, 0.75], [-3.75, 1.5]].map(([x, y]) => cyl(x, top + 0.5 + y, -2.5, 2, 0.625, 2, DARK)), ...door(front, 0x1d3f94),
      ],
    };
  },
  greenbank({ extra }) {
    const [w, d, front] = [11, 9, 4.5];
    const [green, light] = [0x00915a, 0x3fc48a];
    const floors = 5 + extra;
    const top = 5 + floors * 2;
    return {
      width: w, depth: d, walls: 5, height: top + 0.5, accent: green, sign: { y: 3.4, width: 8 }, board: [-3.75, 5.25, 3.25],
      model: [
        ...base(w, d), box(0, 0, 0, w, 5, d, 0xf4f8f6), box(0, 4.75, 0, w + 0.5, 0.5, d + 0.5, green), ...allSides(w, d, [1], { frame: green, height: 2 }, () => 0.3), ...shopfront(w, front, green),
        box(0, 5, -1, 8.5, top - 5, 6, green), ...Array.from({ length: floors }, (_, i): Prim[] => [box(0, 5.25 + i * 2, -1, 8.75, 1.5, 5.5, i % 2 ? 0x9fe0c4 : 0xffe0a3, GLASS), box(0, 5.25 + i * 2, -1, 8, 1.5, 6.25, i % 2 ? 0xbfeedb : 0x9fe0c4, GLASS)]).flat(), box(0, top, -1, 9, 0.5, 6.5, 0xf4f8f6),
        ...[[-3, 0.5, 1.75], [-1.25, 1.75, 1.5], [0.75, 3, 1.25], [3, 4.25, 1]].flatMap(([x, y, s]) => [box(x, top + y + 0.25, 0.5, s, 0.5, 0.5, light, LIT), box(x, top + y - s / 2 + 0.5, 0.5, 0.5, s, 0.5, light, LIT), cyl(x, top + 0.25, 0.5, 0.25, y, 0.25, STEEL)]), ...lobby(front, green),
      ],
    };
  },
} satisfies Record<string, Landmark>;
export type LandmarkId = keyof typeof LANDMARKS;
