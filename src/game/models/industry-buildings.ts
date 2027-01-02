import { ball, box, cone, cyl, mix, pair, place, prism, random, round, type Model, type Prim } from '../core/model';
import type { Industry } from '../industries';
import { DUST, cobwebs, mount } from './building-finish';
import { LIGHTS, allSides, awning, door, facade, lobby, planter, windowAt, type Building } from './building-parts';
import { DARK, STEEL, WHITE, bands, base, dish, panel, roof, shopfront, storeys, type Draft, type Look } from './industry-parts';
import { VARIANTS } from './industry-variants';

/** La première allure de chaque secteur ; les deux autres sont dans `industry-variants.ts`. */
const FIRST: Readonly<Record<Industry, (look: Look) => Draft>> = {
  // Siège vitré : un écran de code géant sur le toit
  tech({ extra, tint, rand }) {
    const [w, d, front] = [10.5, 9, 4.5];
    const levels = 2 + extra;
    const top = levels * 3 + 0.75;
    const accent = [0x6366f1, 0x14b8a6, 0xf2842b][tint];
    const code = [[-2.6, 1.5, 0x7ee787], [-0.4, 2.25, 0x79c0ff], [-1.9, 2, 0xffa657], [0.6, 1.25, 0xf4f5f6], [-2.3, 1.25, 0xd2a8ff], [-0.5, 1.75, 0x7ee787]];
    return {
      width: w, depth: d, walls: top, height: top + 5, accent, sign: { y: 3.5, width: 7 },
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, 0xf4f6f8), ...bands(w, d, storeys(levels - 1, 4.25), WHITE, rand, 0x9fd8ee), ...allSides(w, d, [0.75], { frame: accent }, rand), ...shopfront(w, front, accent), ...roof(w, d, top, accent),
        ...pair(box(2.5, top + 0.5, -1, 0.5, 1, 0.5, STEEL)), box(0, top + 1.25, -1, 7.5, 3.75, 0.5, DARK), box(0, top + 1.5, -0.8, 7, 3.25, 0.25, 0x161b2b),
        ...code.map(([x, width, color], i) => box(x + width / 2 - 0.5, top + 4 - Math.floor(i / 2) * 0.75, -0.6, width, 0.25, 0.25, color, { glow: 'light' })), box(-2.6, top + 1.75, -0.6, 0.5, 0.25, 0.25, WHITE, { glow: 'light' }),
        ...lobby(front, accent), ...planter(-w / 2 + 1, front + 0.6, accent), ...planter(w / 2 - 1, front + 0.6, accent),
      ],
    };
  },
  // Pylône rouge et blanc, paraboles et relais
  telecom({ extra, tint, rand }) {
    const [w, d, front] = [10, 9, 4.5];
    const levels = 2 + extra;
    const top = levels * 3 + 0.5;
    const accent = [0xf97316, 0xd8433f, 0x2563eb][tint];
    const mast = Array.from({ length: 6 }, (_, i): Prim[] => {
      const reach = 1.25 - i * 0.18;
      const color = i % 2 ? 0xf4f5f6 : 0xd8433f;
      return [...[-1, 1].flatMap((s) => [-1, 1].map((k) => box(-2 + s * reach, top + 0.5 + i * 1.5, -2 + k * reach, 0.25, 1.5, 0.25, color))), box(-2, top + 1.75 + i * 1.5, -2, reach * 2, 0.25, reach * 2, color)];
    }).flat();
    return {
      width: w, depth: d, walls: top, height: top + 0.75, accent, sign: { y: 2.85, width: 7 }, board: [2, top + 0.75, 2.5],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, 0xe9ecef), ...allSides(w, d, storeys(levels), { frame: accent }, rand), ...pair(...windowAt(w / 2 - 1.75, 1, front, { frame: accent, light: LIGHTS[1] })),
        ...storeys(levels).slice(1).map((y) => box(0, y - 0.75, 0, w + 0.25, 0.25, d + 0.25, accent)), ...roof(w, d, top, accent),
        ...mast, box(-2, top + 9.5, -2, 0.25, 2.25, 0.25, 0xd8433f), ball(-2, top + 11.75, -2, 0.6, 0.6, 0.6, 0xff5a4a, { glow: 'light' }),
        ...[0, 1, 2, 3].flatMap((i) => place([box(0, 0, 1.1, 0.5, 1.75, 0.25, 0xf4f5f6)], -2, top + 7, -2, (i * Math.PI) / 2)),
        ...dish(3, top + 0.4, -2.25, 2.75, 0.5), ...dish(-3.5, top + 0.4, 2.5, 1.75, -0.4),
        ...door(front, accent),
      ],
    };
  },
  // Une tour de verre, comme à la Défense
  finance({ extra, tint, rand }) {
    const [w, d, front] = [11, 9, 4.5];
    const floors = 7 + extra * 2;
    const glass = [0x6fb7d9, 0x5f9fd4, 0x7cc4c0][tint];
    const frame = [0xdfe7ee, 0x2b3f5c, 0xf1ead8][tint];
    const top = 5 + floors * 2.5;
    return {
      width: w, depth: d, walls: 5, height: top + 2.5, accent: 0x1f3a5f, sign: { y: 3.5, width: 8 }, board: [0, 5.25, 3],
      model: [
        // Socle de marbre, puis la tour en retrait
        ...base(w, d, 0xcfc8ba), box(0, 0, 0, w, 5, d, 0xe9e2d2), box(0, 4.75, 0, w + 0.5, 0.5, d + 0.5, 0x1f3a5f), ...allSides(w, d, [1], { frame: 0x1f3a5f, height: 2.25 }, rand),
        ...pair(cyl(2.5, 0, front + 0.5, 0.75, 3.25, 0.75, WHITE), cyl(4.75, 0, front + 0.5, 0.75, 3.25, 0.75, WHITE)),
        box(0, 5, -1.25, 8.5, top - 5, 6.5, frame),
        ...Array.from({ length: floors }, (_, i): Prim[] => [
          box(0, 5.5 + i * 2.5, -1.25, 8.75, 2, 5.5, glass, { glow: 'window' }), box(0, 5.5 + i * 2.5, -1.25, 7.5, 2, 6.75, rand() < 0.35 ? 0xffe0a3 : glass, { glow: 'window' }),
          ...[-2.5, 0, 2.5].flatMap((x) => [1, -1].map((s) => box(x, 5.5 + i * 2.5, -1.25 + s * 3.25, 0.25, 2, 0.5, frame))), ...[-1.25, 1.25].flatMap((z) => [1, -1].map((s) => box(s * 4.25, 5.5 + i * 2.5, -1.25 + z, 0.5, 2, 0.25, frame))),
        ]).flat(),
        // Couronne biseautée et sa flèche
        box(-1.5, top, -1.25, 5.5, 1.25, 6.5, frame), box(-2.75, top + 1.25, -1.25, 3, 1.25, 6.5, frame), box(-2.75, top + 1.5, -1.25, 3.25, 0.5, 6.75, 0xffd27a, { glow: 'light' }), cyl(-3, top + 2.5, -2, 0.25, 4, 0.25, STEEL), ball(-3, top + 6.5, -2, 0.5, 0.5, 0.5, 0xff5a4a, { glow: 'light' }),
        ...lobby(front, 0x1f3a5f),
      ],
    };
  },
  // Clinique blanche : une croix lumineuse et une hélisurface
  health({ extra, tint, rand }) {
    const [w, d, front] = [11, 9, 4.5];
    const levels = 2 + extra;
    const top = levels * 3 + 0.5;
    const accent = [0x2fae6b, 0x2f9ec4, 0x3cb8a4][tint];
    return {
      width: w, depth: d, walls: top, height: top + 0.75, accent, sign: { y: 3.5, width: 6.5, out: 1.7 }, board: [2.75, top + 0.75, 2],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, 0xfafcfc), ...allSides(w, d, storeys(levels), { frame: accent }, rand), ...shopfront(w, front, accent, 1.75), box(0, 2.9, 0, w + 0.25, 0.25, d + 0.25, accent), ...roof(w, d, top, accent, 0xb7c3c6),
        // La croix, sur la façade
        box(-3.25, top + 0.75, 3, 0.75, 1, 0.75, STEEL), box(-3.25, top + 1.75, 3, 1.25, 3.75, 0.75, accent, { glow: 'light' }), box(-3.25, top + 3, 3, 3.75, 1.25, 0.75, accent, { glow: 'light' }),
        // Le H de l'hélisurface
        cyl(2, top + 0.5, -1.5, 5, 0.25, 5, 0x59626f), cyl(2, top + 0.55, -1.5, 4.25, 0.25, 4.25, 0x6d7280), ...[-0.75, 0.75].map((x) => box(2 + x, top + 0.75, -1.5, 0.25, 0.12, 2, WHITE)), box(2, top + 0.75, -1.5, 1.5, 0.12, 0.25, WHITE),
        box(0, 3.25, front + 0.9, 4, 0.25, 1.75, accent), ...lobby(front, accent), ...planter(w / 2 - 1, front + 0.6, 0xff8fab), ...planter(-w / 2 + 1, front + 0.6, 0xff8fab),
      ],
    };
  },
  // Toit de panneaux solaires, éolienne et bornes
  energy({ extra, tint, rand }) {
    const [w, d, front] = [10.5, 9, 4.5];
    const levels = 2 + extra;
    const top = levels * 3 + 0.5;
    const accent = [0x4d9f4a, 0xf2a03d, 0x2f8fb0][tint];
    const hub = top + 9;
    return {
      width: w, depth: d, walls: top, height: top + 0.75, accent, sign: { y: 2.85, width: 7 }, board: [-2.75, top + 1.25, 3],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, 0xf1efe4), ...allSides(w, d, storeys(levels), { frame: accent }, rand), ...pair(...windowAt(w / 2 - 1.75, 1, front, { frame: accent, light: LIGHTS[1] })),
        // Façade végétale d'un côté
        ...Array.from({ length: Math.round(top * 1.2) }, (_, i) => round(w / 2 + 0.1, 0.5 + (i * (top - 1)) / (top * 1.2), -3.5 + rand() * 7, 0.6, 1.1, 1.75, i % 3 ? 0x5f9d43 : 0x78b552)),
        ...roof(w, d, top, accent), ...[-3.5, -1, 1.5].flatMap((x) => [...panel(x, top + 1.1, 0.6), ...panel(x, top + 1.1, -2.4)]),
        cyl(3.75, top + 0.5, -2.5, 0.5, 8.5, 0.5, 0xf4f5f6, { taper: 0.6 }), box(3.75, hub - 0.25, -2.25, 0.5, 0.5, 1.25, 0xf4f5f6),
        ...[0, 1, 2].map((i): Prim => {
          const a = (i * Math.PI * 2) / 3 + 0.3;
          return box(3.75 + Math.sin(a) * 2, hub + Math.cos(a) * 2 - 1.9, -1.5, 0.4, 3.8, 0.25, WHITE, { turn: [0, 0, -a] });
        }), ball(3.75, hub - 0.3, -1.5, 0.6, 0.6, 0.5, accent),
        ...door(front, accent), box(3.75, 0, front + 0.75, 0.5, 1.25, 0.5, WHITE), box(3.75, 0.75, front + 0.9, 0.25, 0.25, 0.25, 0x7ee787, { glow: 'light' }),
      ],
    };
  },
  // Usine : toits en dents de scie et cheminées de brique
  factory({ extra, tint, rand }) {
    const [w, d, front] = [11, 9, 4.5];
    const top = 5 + extra * 1.5;
    const brick = [0xa8604a, 0x8f6b5a, 0x9c5a4a][tint];
    const accent = [0xf2a03d, 0x3c78c8, 0xf5b301][tint];
    return {
      width: w, depth: d, walls: top, height: top + 2.5, accent, sign: { y: 3.1, width: 6.5 }, chimney: [-3.75, top + 6.75, -3],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, brick), box(0, top - 0.25, 0, w + 0.5, 0.5, d + 0.5, 0xe6d8c4), ...allSides(w, d, [1.25], { frame: 0xe6d8c4, height: 2 }, rand),
        ...[-1, 0, 1].flatMap((i) => [box(i * 3.6 - 1, top + 0.25, 0, 1.25, 2, d - 0.5, 0x9fdcf0, { glow: 'window' }), box(i * 3.6, top + 0.25, 0, 2.25, 1.5, d, 0x59626f), box(i * 3.6 + 1, top + 0.25, 0, 1.5, 0.75, d, 0x6b7582), box(i * 3.6 - 0.75, top + 2, 0, 1.75, 0.25, d + 0.25, 0x59626f)]),
        ...[[-3.75, 6.5], [-1.5, 5]].flatMap(([x, h]) => [cyl(x, top, -3, 1.5, h, 1.5, brick, { taper: 0.8 }), cyl(x, top + h - 0.75, -3, 1.4, 0.5, 1.4, WHITE), cyl(x, top + h - 0.1, -3, 1.4, 0.25, 1.4, 0x55413d)]),
        // Grand engrenage, et le rideau de l'atelier
        ...pair(box(3.75, 0, front, 2.75, 2.75, 0.5, 0xdfe5ea), ...[0.75, 1.5, 2.25].map((y) => box(3.75, y, front + 0.05, 2.75, 0.25, 0.5, 0xb5bfc9))),
        ...door(front, accent),
      ],
    };
  },
  // Hangar arrondi, une fusée prête sur son pas de tir
  aerospace({ extra, tint, rand }) {
    const [w, d, front] = [11, 9, 4.5];
    const accent = [0x2f6fd8, 0xd8433f, 0xf2842b][tint];
    const top = 4 + extra;
    const x = 4;
    const tall = 9 + extra * 2;
    return {
      width: w, depth: d, walls: top, height: top + 3, accent, sign: { y: 3.1, width: 4.75 }, board: [-1.5, top + 3, 1],
      model: [
        ...base(w, d), box(-1.5, 0, 0, 8, top, d, 0xdfe5ea), ...[0, 1, 2, 3, 4, 5].map((i) => box(-1.5, top + i * 0.5, 0, 8.5 * Math.sqrt(1 - ((i + 0.3) / 6.4) ** 2), 0.5, d + 0.25, i % 2 ? 0xc3ccd4 : 0xaeb9c3)),
        ...place(facade(d, 4, [1], { frame: accent }, rand), -1.5, 0, 0, -Math.PI / 2), ...place(facade(7, d / 2, [1], { frame: accent }, rand), -1.5, 0, 0, Math.PI),
        ...windowAt(-3.5, 1, front, { frame: accent, light: LIGHTS[1], width: 1.75 }),
        // La fusée et sa tour de lancement
        cyl(x, 0, 0.5, 3, 0.75, 3, 0x59626f), cyl(x, 0.75, 0.5, 1, 0.5, 1, 0xffa94d, { glow: 'light' }), cyl(x, 1.25, 0.5, 1.75, tall - 4, 1.75, WHITE), cyl(x, tall - 5, 0.5, 1.85, 0.75, 1.85, accent), cone(x, tall - 2.75, 0.5, 1.75, 2.75, 1.75, accent), cyl(x, 3, 0.5, 1.85, 0.5, 1.85, DARK),
        ...[0, 1, 2, 3].flatMap((i) => place([box(0, 0.75, 1.1, 0.25, 2, 0.9, accent)], x, 0, 0.5, (i * Math.PI) / 2 + Math.PI / 4)), box(x, tall - 4, 1.35, 0.5, 0.5, 0.25, 0x9fdcf0, { glow: 'window' }),
        box(x, 0, -2.25, 0.75, tall - 1, 0.75, 0xd8433f), ...[2.5, 4.5, 6.5].map((y) => box(x, y, -1.25, 0.25, 0.25, 2, 0xd8433f)),
        ...door(front, accent),
      ],
    };
  },
  // Grand magasin : vitrines, store rayé et sac géant
  retail({ extra, tint, rand }) {
    const [w, d, front] = [10.5, 8.5, 4.25];
    const levels = 2 + extra;
    const top = levels * 3 + 0.5;
    const accent = [0xe0527a, 0x8b5cf6, 0x1f8f80][tint];
    return {
      width: w, depth: d, walls: top, height: top + 0.75, accent, sign: { y: 4.25, width: 7.5 }, board: [-2.75, top + 0.75, 1.5],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, 0xfdf1ea), ...allSides(w, d, storeys(levels), { frame: accent }, rand), ...shopfront(w, front, accent, 2.25),
        // Mannequins en vitrine
        ...pair(box(w / 2 - 2.5, 0.75, front + 0.25, 0.5, 1, 0.25, accent), ball(w / 2 - 2.5, 1.8, front + 0.25, 0.4, 0.45, 0.25, 0xf6d9c4), box(w / 2 - 1.5, 0.75, front + 0.25, 0.5, 1, 0.25, 0xf2b632), ball(w / 2 - 1.5, 1.8, front + 0.25, 0.4, 0.45, 0.25, 0xf6d9c4)),
        ...awning(w - 0.5, 3.4, front, accent), ...roof(w, d, top, accent),
        box(2.25, top + 0.5, 0, 3.5, 3.75, 2, accent), box(2.25, top + 0.5, 0, 3.75, 0.5, 2.25, mix(accent, 0x2b3347, 0.25)), box(2.25, top + 2, 1, 1.75, 1, 0.25, WHITE), ...[-0.75, 0.75].map((x) => box(2.25 + x, top + 4.25, 0, 0.25, 1.25, 0.25, 0xf5ead2)), box(2.25, top + 5.25, 0, 1.75, 0.25, 0.25, 0xf5ead2),
        ...door(front, accent),
      ],
    };
  },
  // Restaurant : un burger sur le toit, une hotte qui fume
  food({ extra, tint, rand }) {
    const [w, d, front] = [10, 8.5, 4.25];
    const levels = 1 + extra;
    const top = levels * 3 + 1.25;
    const accent = [0xd8433f, 0x5f9d43, 0xc9743a][tint];
    return {
      width: w, depth: d, walls: top, height: top + 4.25, accent, sign: { y: 3.9, width: 6.5 }, chimney: [-3.75, top + 2.75, -2.75],
      model: [
        ...base(w, d, 0xb8a68e), box(0, 0, 0, w, top, d, 0xf7e3c0), ...[-w / 2 + 0.25, w / 2 - 0.25].map((x) => box(x, 0, front, 0.5, top, 0.25, 0x7a4b2c)), ...allSides(w, d, storeys(levels), { frame: 0x7a4b2c }, rand), ...shopfront(w, front, 0x7a4b2c, 1.75),
        ...awning(w - 0.5, 3.25, front, accent), ...roof(w, d, top, 0x7a4b2c),
        cyl(0.5, top + 0.5, 0, 5, 0.75, 5, 0xe0a04f), cyl(0.5, top + 1.25, 0, 5.5, 0.25, 5.5, 0x78b552), cyl(0.5, top + 1.5, 0, 5.1, 0.75, 5.1, 0x6b3f2c), box(0.5, top + 2.25, 0, 4.5, 0.25, 4.5, 0xffc531), cyl(0.5, top + 2.5, 0, 4.9, 0.25, 4.9, 0xd8433f), ball(0.5, top + 1.5, 0, 5.25, 4.5, 5.25, 0xe0a04f),
        cyl(0.5, top + 1.25, 0, 5.5, 0.25, 5.5, 0x78b552), cyl(0.5, top + 1.5, 0, 5.1, 0.75, 5.1, 0x6b3f2c), box(0.5, top + 2.25, 0, 4.75, 0.25, 4.75, 0xffc531), ...[[0, 0], [1.25, 0.75], [-1.25, 0.5], [0.5, -1.25], [-0.75, -1]].map(([x, z]) => box(0.5 + x, top + 5.6 - Math.hypot(x, z) * 0.5, z, 0.25, 0.25, 0.5, 0xfff3d6)),
        box(-3.75, top + 0.5, -2.75, 1, 2.25, 1, STEEL), box(-3.75, top + 2.5, -2.75, 1.5, 0.25, 1.5, 0x59626f),
        ...door(front, accent),
      ],
    };
  },
  // Cinéma : enseigne verticale, marquise d'ampoules et clap
  media({ extra, tint, rand }) {
    const [w, d, front] = [10.5, 9, 4.5];
    const top = 6.5 + extra * 2;
    const accent = [0xc0265a, 0x7c3aed, 0x0f766e][tint];
    const bulbs = (y: number) => Array.from({ length: 9 }, (_, i) => box(-4 + i, y, front + 1.9, 0.25, 0.25, 0.25, i % 2 ? 0xfff1c4 : 0xffc531, { glow: 'light' }));
    return {
      width: w, depth: d, walls: top, height: top + 0.75, accent, sign: { y: 3.55, width: 7.5, out: 1.75 }, board: [2.5, top + 0.75, 2.5],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, 0x3a3450), ...allSides(w, d, [1, 4], { frame: accent }, rand), box(0, 3.25, front + 0.75, 9, 1.75, 2, accent), ...bulbs(3.25), ...bulbs(4.75),
        // Affiches des films de part et d'autre
        ...pair(box(3.5, 0.75, front, 1.75, 2.25, 0.5, 0xf2c14e), box(3.5, 1, front + 0.05, 1.25, 1.75, 0.5, 0x79c0ff, { glow: 'light' })),
        box(-4.5, 5, front + 0.5, 1.25, top - 2, 1, accent), ...Array.from({ length: Math.floor((top - 2.5) / 0.75) }, (_, i) => box(-4.5, 5.25 + i * 0.75, front + 1, 0.5, 0.5, 0.25, 0xfff1c4, { glow: 'light' })), ...roof(w, d, top, accent),
        // Clap
        box(0, top + 0.5, -1.5, 5, 3, 0.75, DARK), ...[0, 1, 2, 3, 4].flatMap((i) => [box(-2 + i, top + 3.25, -1.5, 0.5, 0.5, 0.9, WHITE), box(-2 + i * 0.98, top + 4 + i * 0.18, -1.5, 1, 0.5, 0.75, i % 2 ? WHITE : DARK)]), box(0, top + 1.25, -1.1, 3.75, 0.25, 0.25, WHITE), box(-0.75, top + 2, -1.1, 2.25, 0.25, 0.25, WHITE),
        ...lobby(front, 0xf2c14e),
      ],
    };
  },
  // Faculté : colonnes et observatoire
  education({ extra, tint, rand }) {
    const [w, d, front] = [11, 8.5, 4.25];
    const levels = 2 + extra;
    const top = levels * 3 + 0.25;
    const accent = [0x7a2e3a, 0x2f5fa8, 0x3f6f4a][tint];
    return {
      width: w, depth: d, walls: top, height: top + 0.75, accent, sign: { y: 4.4, width: 7, out: 1.5 }, board: [-3, top + 0.75, 1.5],
      model: [
        ...base(w, d, 0xcfc6b4), box(0, 0, 0, w, top, d, 0xeadcc0), ...allSides(w, d, storeys(levels), { frame: WHITE }, rand), ...pair(...windowAt(w / 2 - 1.5, 1, front, { frame: WHITE, light: LIGHTS[1], width: 1 })),
        ...pair(cyl(1.75, 0, front + 1, 0.75, 4, 0.75, WHITE), cyl(3.25, 0, front + 1, 0.75, 4, 0.75, WHITE)), box(0, 4, front + 0.75, 8, 1.5, 1.5, WHITE), prism(0, 5.5, front + 0.75, 1.75, 1.5, 8.5, accent, { turn: [0, Math.PI / 2, 0] }), ...roof(w, d, top, accent),
        // Coupole et lunette
        cyl(2, top + 0.5, -1.25, 5, 1.25, 5, 0xf5efe2), ball(2, top - 0.5, -1.25, 5, 4.75, 5, 0x9fb0c4), box(2, top + 2, 0, 0.75, 2.25, 2.75, 0x26304a), cyl(2, top + 2.6, 1, 0.75, 3, 0.75, 0xf2c14e, { turn: [0.9, 0, 0] }),
        ...door(front, accent),
      ],
    };
  },
  // Bâtiment public : ardoise, drapeau et devise
  public({ extra, tint, rand }) {
    const [w, d, front] = [11, 8.5, 4.25];
    const levels = 2 + extra;
    const top = levels * 3 + 0.25;
    const slate = [0x55697a, 0x4a5a72, 0x5d6470][tint];
    return {
      width: w, depth: d, walls: top, height: top + 3, accent: 0x1f3fa0, sign: { y: 3, width: 6.5 }, board: [-3, top + 3, 0],
      model: [
        ...base(w, d, 0xcfc6b4), box(0, 0, 0, w, top, d, 0xf1e6cf), ...pair(...[1, 3, 5].map((y) => box(w / 2 - 0.25, y - 0.75, front, 0.75, 1, 0.25, 0xdccfb2))), ...allSides(w, d, storeys(levels), { frame: WHITE }, rand), ...pair(...windowAt(w / 2 - 1.75, 1, front, { frame: WHITE, light: LIGHTS[1] })),
        box(0, top, 0, w + 0.75, 0.5, d + 0.75, WHITE), box(0, top + 0.5, 0, w, 1.75, d, slate), box(0, top + 2.25, 0, w - 1.5, 0.75, d - 1.5, slate), ...[-3, 0, 3].flatMap((x) => [box(x, top + 0.5, front, 1.5, 1.5, 0.75, WHITE), box(x, top + 0.75, front + 0.25, 0.75, 1, 0.5, 0xffd27a, { glow: 'window' }), prism(x, top + 2, front, 0.75, 0.5, 1.75, slate, { turn: [0, Math.PI / 2, 0] })]),
        cyl(1, top + 3, 0, 0.25, 5, 0.25, 0xe9ecef), ...[0x1f3fa0, WHITE, 0xe1252f].map((color, i) => box(1.625 + i * 0.75, top + 6, 0, 0.75, 1.75, 0.25, color)),
        ...pair(...[0x1f3fa0, WHITE, 0xe1252f].map((color, i) => box(4.5 + i * 0.25, 2.75, front + 0.5, 0.25, 1, 0.25, color))),
        ...door(front, 0x1f3fa0),
      ],
    };
  },
  // Immeuble en chantier : échafaudage et grue
  construction({ extra, tint, rand }) {
    const [w, d, front] = [10, 8.5, 4.25];
    const levels = 2 + extra;
    const top = levels * 3 + 0.25;
    const accent = [0xf2a03d, 0xf5c518, 0xe8622a][tint];
    const mast = top + 7;
    return {
      width: w, depth: d, walls: top, height: top + 3.5, accent, sign: { y: 2.9, width: 6.5 }, board: [-2.75, top + 3.5, 1],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, 0xd8cdbd), ...allSides(w, d, storeys(levels), { frame: 0xf4efe4 }, rand), ...pair(...windowAt(w / 2 - 1.75, 1, front, { frame: 0xf4efe4, light: LIGHTS[1] })), box(0, top, 0, w + 0.5, 0.25, d + 0.5, 0xb0a99c),
        // Le dernier étage n'a encore que ses poteaux
        ...[-1, 0, 1].flatMap((i) => [-1, 1].map((s) => box(i * (w / 2 - 0.5), top + 0.25, s * (d / 2 - 0.5), 0.5, 3, 0.5, 0xb0a99c))), box(-2, top + 3.25, 0, w / 2 + 1, 0.25, d, 0xb0a99c), ...[1, 2, 3].map((x) => box(x * 1.25, top + 0.25, 2.5, 0.25, 1.75, 0.25, 0xa8604a)), box(2.75, top + 0.25, -1.75, 3, 1.25, 0.5, 0xa8604a),
        // Échafaudage sur le côté
        ...[-3.25, 0, 3.25].flatMap((z) => [0.5, 1.25].map((out) => box(-w / 2 - out, 0, z, 0.25, top + 1, 0.25, STEEL))), ...storeys(levels, 2.5).map((y) => box(-w / 2 - 0.9, y, 0, 1, 0.25, 7, 0xc79a63)),
        // Grue
        ...Array.from({ length: 7 }, (_, i) => box(3, top + 0.25 + i, -2.5, i % 2 ? 0.75 : 1, 1, i % 2 ? 0.75 : 1, accent)), box(0.5, mast, -2.5, 11, 0.5, 0.5, accent), box(6.5, mast - 1, -2.5, 1.25, 1, 1, 0x8f8a80), box(3, mast + 0.5, -2.5, 0.5, 1.5, 0.5, accent), box(3.75, mast - 1.25, -2, 1, 1.25, 1, 0x9fdcf0, { glow: 'window' }), box(-3.5, mast - 3, -2.5, 0.12, 3, 0.12, DARK), box(-3.5, mast - 4, -2.5, 1.5, 1, 0.75, 0xa8604a),
        ...pair(box(4, 0, front + 0.75, 1.5, 0.75, 0.25, WHITE), box(4, 0.25, front + 0.8, 1.5, 0.25, 0.25, 0xd8433f)),
        ...door(front, accent),
      ],
    };
  },
  // Entrepôt : quais de chargement, conteneurs et camion
  transport({ extra, tint, rand }) {
    const [w, d, front] = [11.5, 9, 4.5];
    const top = 5 + extra * 1.5;
    const accent = [0x2f6fb0, 0xd8433f, 0x2f9e8f][tint];
    const crate = (x: number, y: number, z: number, color: number): Prim[] => [box(x, y, z, 4.5, 2, 2, color), ...[-1.5, -0.5, 0.5, 1.5].map((k) => box(x + k, y + 0.25, z + 1, 0.25, 1.5, 0.25, mix(color, 0x000000, 0.16)))];
    return {
      width: w, depth: d, walls: top, height: top + 0.75, accent, sign: { y: 3.6, width: 7 }, board: [3, top + 0.75, 2.75],
      model: [
        ...base(w, d), box(0, 0, 0, w, top, d, 0xdfe3e6), box(0, 0, 0, w + 0.25, 1, d + 0.25, accent), box(0, top - 0.75, 0, w + 0.25, 0.5, d + 0.25, accent), ...allSides(w, d, [1.5], { frame: WHITE }, rand),
        ...pair(box(3.75, 0, front, 2.75, 3, 0.5, 0x59626f), box(3.75, 0, front + 0.1, 2.25, 2.75, 0.5, 0xe9ecef), ...[0.75, 1.5, 2.25].map((y) => box(3.75, y, front + 0.15, 2.25, 0.25, 0.5, 0xc3c9d0)), ...[2.25, 5.25].map((x) => box(x, 0, front + 0.5, 0.25, 1, 0.25, 0xffc531))),
        ...roof(w, d, top, accent), ...crate(-2.5, top + 0.5, -2.75, 0xd9655b), ...crate(2.5, top + 0.5, -2.75, 0x4a8fbf), ...crate(0, top + 2.5, -2.75, 0xf2b632),
        // Camion exposé sur le toit
        box(-3, top + 1, 1.75, 4, 2, 1.75, WHITE), box(-3, top + 1.75, 1.75, 4.1, 0.5, 1.85, accent), box(-0.25, top + 1, 1.75, 1.25, 1.5, 1.75, accent), box(0.1, top + 1.75, 1.75, 0.75, 0.5, 1.5, 0x9fdcf0, { glow: 'window' }), ...[-4.25, -2, -0.25].flatMap((x) => [-1, 1].map((s) => cyl(x, top + 0.5, 1.75 + s * 0.8, 0.9, 0.3, 0.9, DARK, { turn: [Math.PI / 2, 0, 0] }))),
        ...door(front, accent),
      ],
    };
  },
};

/** Allures différentes de chaque secteur, et celle que prend une entreprise : toujours la même. */
export const LOOKS = 3;
export const shapeFor = (seed: number): number => (seed >>> 13) % LOOKS;

/** Bâtiment d'un secteur ; `silent` : personne n'a jamais répondu, il prend la poussière. */
export function industryBuilding(industry: Industry, { seed, size, silent = false }: { seed: number; size: number; silent?: boolean }): Building {
  // Quelques variantes par secteur, pas davantage : chacune n'est taillée qu'une fois.
  const look = { extra: size >= 4 ? 2 : size > 1 ? 1 : (seed >>> 9) % 2, tint: (seed >>> 5) % 3 };
  const shape = shapeFor(seed);
  const draft = (shape === 0 ? FIRST[industry] : VARIANTS[industry][shape - 1])({ ...look, rand: random(look.tint * 5 + look.extra + 1) });
  return dress(draft, `${industry}:${shape}:${look.tint}:${look.extra}`, silent);
}

/** Du dessin au bâtiment : l'enseigne s'accroche à la façade ; `silent` : tout se couvre de poussière et de toiles. */
export function dress({ width, depth, walls, height, accent, model, sign, board, chimney }: Draft, key: string, silent: boolean): Building {
  const front = depth / 2;
  const dusty = (p: Prim): Prim => (p.glow === 'light' ? { ...p, glow: undefined, color: mix(p.color, DUST, 0.6) } : { ...p, color: mix(p.color, DUST, 0.5) });
  const hung = mount(silent ? model.map(dusty) : model, { y: sign.y, z: front + 0.3 + (sign.out ?? 0), width: sign.width });
  const prims: Model = silent ? [...hung.model, ...cobwebs(hung.model, width, walls, hung.sign)] : hung.model;
  return {
    key: `${key}:${silent}`, model: prims, width, depth, height, board, chimney: silent ? undefined : chimney,
    accent: silent ? mix(accent, DUST, 0.45) : accent,
    sign: hung.sign,
  };
}
