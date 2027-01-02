import { ball, box, cone, cyl, pair, place, prism, random, round, type Model } from '../core/model';
import { allSides, awning, door, planter, windowAt, type Building } from './building-parts';

export type ServiceId = 'home' | 'center' | 'hall' | 'post' | 'cafe' | 'workshop';

const ENVELOPE: Model = [
    box(0, 0, 0, 5, 3.25, 0.75, 0xfffaf0),
    box(-1.1, 1.7, 0.42, 3, 0.25, 0.12, 0xd9b26a, { turn: [0, 0, -0.62] }),
    box(1.1, 1.7, 0.42, 3, 0.25, 0.12, 0xd9b26a, { turn: [0, 0, 0.62] }),
    ball(0, 1.1, 0.42, 0.9, 0.9, 0.3, 0xd8433f),
];

const SERVICES: Readonly<Record<ServiceId, () => Omit<Building, 'key'>>> = {
  home() {
    const [w, d, h] = [10, 8, 3.5];
    const front = d / 2;
    const options = { frame: 0xffffff, light: 0xffd27a };
    return {
      width: w, depth: d, accent: 0x3f8f8a, height: 8, porch: 2.6, chimney: [0.5, h + 5.6, -2.2], sign: { y: 3, z: front + 1.7, width: 3.5 },
      model: [
        box(0, 0, 0, w + 0.5, 0.25, d + 0.5, 0xb8a68e),
        box(0, 0, 0, w, h, d, 0xfbeed3),
        box(0, h, 0, w, 0.25, d, 0xffffff),
        prism(0, h + 0.25, 0, w + 1.5, 4, d + 2, 0xe8722a),
        // Deux oreilles sur le toit : la maison du renard
        ...pair(cone(3.4, h + 2.6, 0.3, 3, 4.2, 1.6, 0xe8722a, { turn: [0, 0, -0.16] }), cone(3.4, h + 2.8, 0.85, 1.6, 2.6, 0.9, 0xfff3e2, { turn: [0, 0, -0.16] }), cone(3.75, h + 5, 0.3, 1.4, 1.9, 1, 0x42291f, { turn: [0, 0, -0.16] })),
        prism(0, h + 0.25, 0, w + 0.1, 3.4, d - 0.4, 0xfbeed3),
        // Porche
        ...pair(box(1.75, 0, front + 1.4, 0.25, 2.75, 0.25, 0xffffff)),
        box(0, 2.75, front + 0.8, 4.25, 0.25, 1.75, 0x42291f),
        box(0, 0, front + 0.8, 4.25, 0.12, 1.75, 0xc79a63),
        ...door(front, 0x3f8f8a),
        ...pair(...windowAt(3.5, 1, front, options)),
        ...pair(...planter(3.5, front + 0.5, 0xff7d9c)),
        ...place([...windowAt(-1.75, 1, w / 2, options), ...windowAt(1.75, 1, w / 2, options), ...windowAt(0, h + 1, w / 2, { ...options, width: 1, height: 1 })], 0, 0, 0, Math.PI / 2),
        ...place([...windowAt(-1.75, 1, w / 2, options), ...windowAt(1.75, 1, w / 2, options), ...windowAt(0, h + 1, w / 2, { ...options, width: 1, height: 1 })], 0, 0, 0, -Math.PI / 2),
        ...place([...windowAt(-2.5, 1, front, options), ...windowAt(2.5, 1, front, options)], 0, 0, 0, Math.PI),
        box(0.5, h + 1.5, -2.2, 1.25, 3.7, 1.25, 0xa8604a), box(0.5, h + 5.2, -2.2, 1.5, 0.25, 1.5, 0x8a4a38),
      ],
    };
  },
  center() {
    const [w, d, h] = [16, 10, 6.5];
    const front = d / 2;
    const glass = { frame: 0xffffff, light: 0xffe0a3, width: 1.5, height: 3.5 };
    return {
      width: w, depth: d, accent: 0x2f9e8f, height: 12, porch: 2.4, sign: { y: 4.7, z: front + 2.1, width: 9 },
      emblem: {
        y: h + 0.8, z: 0, motion: 'bob',
        model: [
          round(0, 0, 0, 6, 3.5, 2.25, 0x9a5f35), box(0, 1.5, 1, 6, 0.3, 0.35, 0x6f4224), box(0, 1.25, 1.1, 0.8, 0.8, 0.35, 0xf2c14e),
          ...pair(box(1, 3.3, 0, 0.3, 1, 0.4, 0x6f4224)), box(0, 4.1, 0, 2.3, 0.35, 0.4, 0x6f4224),
        ],
      },
      model: [
        box(0, 0, 0, w + 0.5, 0.25, d + 0.5, 0xb8b1a4),
        box(0, 0, 0, w, h, d, 0xf2f4f5), box(0, 0, 0, w + 0.5, 0.75, d + 0.5, 0x23796e),
        ...[3.75, 6.25].flatMap((x) => pair(...windowAt(x, 1.5, front, glass))),
        ...place([-6, -3, 0, 3, 6].flatMap((x) => windowAt(x, 1.5, front, glass)), 0, 0, 0, Math.PI),
        ...[1, -1].flatMap((s) => place([-3, 0, 3].flatMap((x) => windowAt(x, 1.5, w / 2, glass)), 0, 0, 0, (s * Math.PI) / 2)),
        box(0, h, 0, w + 0.5, 0.5, d + 0.5, 0x2f9e8f), box(0, h + 0.4, 0, w - 0.5, 0.2, d - 0.5, 0x9a958c),
        // Entrée : un cadre, deux portes vitrées et leurs barres, une imposte
        box(0, 0, front + 0.125, 5, 4, 0.75, 0x23796e),
        ...pair(box(1, 0, front + 0.25, 1.75, 2.75, 1, 0xffffff), box(1, 0.5, front + 0.25, 1.25, 2, 1, 0xffe0a3, { glow: 'window' }), box(0.375, 1, front + 0.875, 0.25, 1, 0.25, 0xf2c14e)),
        box(0, 3, front + 0.25, 3.75, 0.5, 1, 0xffe0a3, { glow: 'window' }),
        box(0, 0, front + 1.5, 4, 0.08, 1.5, 0x37414f),
        // Auvent
        box(0, 4, front + 1, 7, 0.5, 2.5, 0x2f9e8f), box(0, 4, front + 2.125, 7, 0.5, 0.25, 0xffffff), ...pair(cyl(3.1, 0, front + 1.9, 0.35, 4, 0.35, 0xffffff)),
      ],
    };
  },
  hall() {
    const [w, d, h] = [14, 9, 6];
    const front = d / 2;
    return {
      width: w, depth: d, accent: 0x7a4b2c, height: 16, porch: 2.6, sign: { y: 4.4, z: front + 2.2, width: 7 },
      model: [
        box(0, 0, 0, w + 0.5, 0.5, d + 0.5, 0xcfc6b4),
        box(0, 0, 0, w, h, d, 0xf3e6cd),
        ...[0, 1, 2].map((i) => box(0, 0, front + 0.6 + (2 - i) * 0.5, 9, 0.18 * (i + 1), 1.2, 0xe2dac9)),
        ...[-3.75, -1.9, 1.9, 3.75].map((x) => cyl(x, 0.3, front + 1.25, 0.65, 4.5, 0.65, 0xffffff)),
        box(0, 4.75, front + 1, 9, 1, 2, 0xffffff),
        prism(0, 5.75, front + 1, 2.2, 1.75, 9.5, 0x4f7f8f, { turn: [0, Math.PI / 2, 0] }),
        ...pair(...windowAt(5.75, 1.25, front, { frame: 0xffffff, light: 0xffd27a, height: 2.5 })),
        ...allSides(w, d, [1.5], { frame: 0xffffff, height: 2.25 }, random(4)),
        box(0, h, 0, w + 0.5, 0.5, d + 0.5, 0xffffff),
        prism(0, h + 0.5, 0, w, 2.5, d, 0x4f7f8f),
        // Beffroi
        box(0, h, -0.5, 3.5, 6, 3.5, 0xf3e6cd),
        box(0, h + 6, -0.5, 4, 0.5, 4, 0xffffff),
        cone(0, h + 6.5, -0.5, 4.6, 3.25, 4.6, 0x4f7f8f, { turn: [0, Math.PI / 4, 0] }),
        ...[0, 1, 2, 3].flatMap((i) => place([
          cyl(0, 0, 0, 2.25, 0.3, 2.25, 0xfffdf5, { turn: [Math.PI / 2, 0, 0]}),
        ].map((p) => ({ ...p, at: [0, h + 4.25, 1.75] as const })), 0, 0, -0.5, (i * Math.PI) / 2)),
        ...door(front, 0x7a4b2c, 0, 0.5),
      ],
    };
  },
  post() {
    const [w, d, h] = [12, 8, 4.5];
    const front = d / 2;
    const options = { frame: 0xffffff, light: 0xffd27a };
    return {
      width: w, depth: d, accent: 0x2f5fa8, height: 9, sign: { y: 2.9, z: front + 0.3, width: 6 },
      emblem: { model: ENVELOPE, y: h + 0.7, z: 0, motion: 'sway' },
      model: [
        box(0, 0, 0, w + 0.5, 0.25, d + 0.5, 0xb8b1a4),
        box(0, 0, 0, w, h, d, 0xf6c744),
        box(0, 0, 0, w + 0.1, 1, d + 0.1, 0x2f5fa8),
        ...allSides(w, d, [1.25], { frame: 0xffffff }, random(8)),
        ...pair(...windowAt(4, 1.25, front, { ...options, width: 2 })),
        box(0, h, 0, w + 0.75, 0.5, d + 0.75, 0x2f5fa8),
        box(0, h + 0.4, 0, w - 0.25, 0.2, d - 0.25, 0x9a958c),
        ...door(front, 0x2f5fa8),
      ],
    };
  },
  cafe() {
    const [w, d, h] = [10, 8, 4];
    const front = d / 2;
    return {
      width: w, depth: d, accent: 0x4a7f6a, height: 8.5, chimney: [-3.5, h + 3.6, -2.5], sign: { y: 4.05, z: front + 0.4, width: 5 },
      emblem: {
        y: h + 1.85, z: 0, motion: 'sway',
        model: [
          cyl(0, 0, 0, 4.25, 0.3, 4.25, 0xf3e0d0), cyl(0, 0.1, 0, 2.5, 2.5, 2.5, 0xffffff, { taper: 1.3 }), cyl(0, 2.4, 0, 2.8, 0.25, 2.8, 0x5b3422),
          box(1.9, 0.8, 0, 0.9, 0.35, 0.5, 0xffffff), box(1.9, 1.9, 0, 0.9, 0.35, 0.5, 0xffffff), box(2.3, 0.8, 0, 0.35, 1.4, 0.5, 0xffffff),
        ],
      },
      model: [
        box(0, 0, 0, w + 0.5, 0.25, d + 0.5, 0xb8a68e),
        box(0, 0, 0, w, h + 1, d, 0x8a5a48),
        ...allSides(w, d, [1.25], { frame: 0xfdf1dc }, random(12)),
        ...pair(...windowAt(3.25, 0.75, front, { frame: 0xfdf1dc, light: 0xffd27a, width: 2.25, height: 1.75 })),
        ...awning(w - 0.5, 3.4, front, 0xe0705f),
        box(0, h + 1, 0, w + 0.5, 0.5, d + 0.5, 0xfdf1dc),
        box(0, h + 1.4, 0, w - 0.25, 0.2, d - 0.25, 0x9a958c),
        box(-3.5, h + 1.5, -2.5, 0.75, 1.75, 0.75, 0xa8604a), box(-3.5, h + 3.25, -2.5, 1, 0.25, 1, 0x6b3f33),
        ...door(front, 0x4a7f6a),
      ],
    };
  },
  workshop() {
    const [w, d, h] = [11, 8, 4.5];
    const front = d / 2;
    return {
      width: w, depth: d, accent: 0xf2a03d, height: 9.5, sign: { y: 2.9, z: front + 0.3, width: 5.5 },
      emblem: {
        y: h + 3.6, z: 1.2, motion: 'spin',
        model: [
          cyl(0, -0.3, 0, 3.2, 0.6, 3.2, 0xf2a03d, { turn: [Math.PI / 2, 0, 0] }),
          ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => box(Math.cos((i * Math.PI) / 4) * 1.8, Math.sin((i * Math.PI) / 4) * 1.8 - 0.35, 0, 0.7, 0.7, 0.6, 0xf2a03d, { turn: [0, 0, (i * Math.PI) / 4] })),
          cyl(0, -0.33, 0, 1.2, 0.66, 1.2, 0x4b5f70, { turn: [Math.PI / 2, 0, 0] }),
        ],
      },
      model: [
        box(0, 0, 0, w + 0.5, 0.25, d + 0.5, 0xb8b1a4),
        box(0, 0, 0, w, h, d, 0x7ca0b5),
        ...allSides(w, d, [1.25], { frame: 0xe9eef2 }, random(16)),
        box(3.25, 0, front - 0.1, 3, 3, 0.35, 0xdfe5ea), ...[0.5, 1.25, 2].map((y) => box(3.25, y, front - 0.05, 3, 0.15, 0.4, 0xb5bfc9)),
        ...windowAt(-3.5, 1, front, { frame: 0xe9eef2, light: 0xffd27a, width: 2 }),
        ...[-1, 0, 1].map((i) => prism(i * (w / 3), h, 0, d + 0.5, 1.75, w / 3, i ? 0x4b5f70 : 0x5b7184, { turn: [0, Math.PI / 2, 0] })),
        ...door(front, 0xf2a03d, -0.75),
      ],
    };
  },
};

export const serviceBuilding = (id: ServiceId): Building => ({ ...SERVICES[id](), key: `service:${id}` });
