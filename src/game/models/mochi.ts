import { ball, box, cyl, pair, round, type Model, type Prim } from '../core/model';
import type { Rig } from './characters';

/**
 * Mochi, le barista. Il a existé : un matou blanc au dos tigré brun, une grande tache sur la joue gauche,
 * une flamme blanche sur le front, une raie brune jusqu'au bout du nez, et un poignet taché.
 */

const COLORS: Readonly<Record<string, number>> = {
  D: 0x241d18, T: 0x5e4730, B: 0x8b7050, C: 0xc2a57c, W: 0xf6f0e4, S: 0xe6dccb, P: 0xc98876, A: 0xc99a45, K: 0x120e0c, L: 0x4a3828,
};
/** Sa robe, un ton plus chaud que sur son portrait : de loin, le brun doit se voir. */
const FUR: Readonly<Record<string, number>> = { ...COLORS, D: 0x35271d, T: 0x71563a, B: 0xa07f57 };
/** Plus fin que les autres habitants : sa robe se reconnaît à ses détails. */
export const MOCHI_VOXEL = 0.04;
const V = MOCHI_VOXEL;

/** De face, tel qu'on le voit : sa gauche est à droite. De grandes pupilles sombres, cerclées d'ambre. */
const FACE = [
  'DDTDDDDDDTDDDDDDDDD',
  'DTDDDDDWDDDDDTTTDDD',
  'TTDTDDWWDDDTTBTTTDD',
  'TBTDDDWDDDWTTTBTTTD',
  'TTTTDWWDTDWWTBTTTTT',
  'WTTTWWWDTTWWWTTBTTT',
  'WWAKKAWDTTTWAKKATTT',
  'WWAKKAWTDTWWAKKATTT',
  'WWWAAWWTTBWWWAAWWTT',
  'WWWWWWWTTBTWWWWWWWT',
  'WWWWWWTTBTTWWWWWWWW',
  'SWWWWWTPPPTWWWWWWWW',
  'SWWWWWWWPWWWWWWWWWS',
  'SSWWWWWLWLWWWWWWWSS',
  'SSSWWWWWWWWWWWWWSSS',
];

/** Tigrure du dos : de larges marbrures, plus que des rayures. */
function coat(x: number, y: number, z: number): string {
  const swirl = Math.sin(x * 11 + Math.sin(y * 9) * 1.6) + Math.sin(y * 14 + z * 6 + 1.3) * 0.8;
  // Du brun surtout, marbré de sombre : des taches noires sur du blanc feraient penser à une vache.
  return swirl > 0.85 ? 'B' : swirl > -0.35 ? 'T' : 'D';
}

/** Taille un volume arrondi cube par cube, chacun de la couleur voulue ; les voisins identiques se rejoignent. */
function sculpt([w, h, d]: readonly [number, number, number], [cx, cy, cz]: readonly [number, number, number], colorAt: (x: number, y: number, z: number) => string): Prim[] {
  const prims: Prim[] = [];
  const range = (size: number, center: number) => [Math.floor((center - size / 2) / V), Math.ceil((center + size / 2) / V)] as const;
  const [[x0, x1], [y0, y1], [z0, z1]] = [range(w, cx), range(h, cy), range(d, cz)];
  const inside = (i: number, j: number, k: number) => (((i + 0.5) * V - cx) / w) ** 4 + (((j + 0.5) * V - cy) / h) ** 4 + (((k + 0.5) * V - cz) / d) ** 4 <= 0.0625;
  for (let j = y0; j < y1; j++) {
    for (let k = z0; k < z1; k++) {
      for (let i = x0; i < x1;) {
        if (!inside(i, j, k)) {
          i++;
          continue;
        }
        const color = colorAt((i + 0.5) * V, (j + 0.5) * V, (k + 0.5) * V);
        let end = i + 1;
        while (end < x1 && inside(end, j, k) && colorAt((end + 0.5) * V, (j + 0.5) * V, (k + 0.5) * V) === color) end++;
        prims.push({ kind: 'box', at: [((i + end) / 2) * V, (j + 0.5) * V, (k + 0.5) * V], size: [(end - i) * V, V, V], color: FUR[color] });
        i = end;
      }
    }
  }
  return prims;
}

/** Case du visage sous ce point ; null au-delà. */
function faceAt(x: number, y: number): string | null {
  const [width, height] = [FACE[0].length, FACE.length];
  const [i, j] = [Math.floor(x / V + width / 2), Math.floor((0.62 - y) / V)];
  return i < 0 || i >= width || j < 0 || j >= height ? null : FACE[j][i];
}

/** Trois moustaches fines d'un côté, en éventail : elles naissent sur la joue et dépassent largement du visage. */
const WHISKERS: Model = [[6, 1], [3, 0], [0, -1]].flatMap(([row, climb]) => [0, 1, 2, 3].map((n) => {
  // Par marches de trois cubes ; claires au-delà des joues, un peu plus foncées devant elles.
  const [x, y] = [6 + n * 3 + 1.5, row + climb * n];
  return box(x * V, y * V, (8.5 - n) * V, 3 * V, V, V, n < 2 ? 0xb3a38d : 0xfffaf0);
}));

/** Oreille large et pointue, rose à l'intérieur, ourlée de clair. */
const EAR: Model = [10, 9, 8, 6, 5, 3, 2].flatMap((wide, row): Prim[] => {
  const [x, y] = [(6.5 + row * 0.25) * V, (15 + row) * V];
  return [
    box(x, y, -0.5 * V, wide * V, V, 3 * V, row > 4 ? FUR.D : FUR.T), box(x, y, 1.5 * V, wide * V, V, V, COLORS.C), ...(wide > 4 ? [box(x, y, 2.5 * V, (wide - 4) * V, V, V, 0xe3a99b)] : []),
  ];
});

const head: Model = [
  ...sculpt([0.84, 0.66, 0.66], [0, 0.31, 0], (x, y, z) => {
    if (z > 0.18) return faceAt(x, y) ?? (y > 0.34 ? 'D' : 'W');
    // La grande tache descend sur sa joue gauche ; de l'autre côté, elle s'arrête plus haut.
    const edge = x > 0 ? 0.24 + Math.max(0, 0.02 - z) * 0.5 : 0.36;
    return y > edge ? coat(x, y, z) : 'W';
  }),
  // Museau rond, un peu en avant
  ...sculpt([0.36, 0.2, 0.14], [0, 0.13, 0.32], (x, y) => (y > 0.17 ? faceAt(x, y) ?? 'W' : Math.abs(x) < 0.03 && y > 0.12 ? 'L' : 'W')),
  box(0, 0.16, 0.39, 0.09, 0.05, 0.04, COLORS.P),
  ...pair(...WHISKERS, ...EAR),
];

const body: Model = [
  ...sculpt([0.7, 0.72, 0.6], [0, 0.46, 0], (x, y, z) => {
    // Plastron, ventre et collier blancs ; une encoche blanche entame le flanc.
    if (z > 0.06 || y < 0.16 || y > 0.76) return 'W';
    if (x > 0.12 && y > 0.36 && y < 0.44 && z > -0.14) return 'W';
    return z > 0.02 - (y - 0.4) * 0.2 ? 'S' : coat(x, y, z);
  }),
  // Tablier de barista, noué à la taille : on voit son plastron
  box(0, 0.12, 0.28, 0.5, 0.3, 0.05, 0x3f7a66), box(0, 0.4, 0.27, 0.62, 0.05, 0.08, 0x2f5f50), box(0, 0.2, 0.31, 0.22, 0.13, 0.03, 0x2f5f50),
  // Queue sombre, une tache beige à sa base
  ball(0, 0.16, -0.3, 0.24, 0.2, 0.16, COLORS.C),
  // Queue dressée, annelée, qui dépasse des épaules
  ...Array.from({ length: 10 }, (_, i): Prim => round(0.05 + Math.sin(i * 0.45) * 0.16, 0.14 + i * 0.095, -0.38 - Math.sin(i * 0.4) * 0.09, 0.15, 0.14, 0.15, i % 2 === 1 ? FUR.B : FUR.D)),
];

const paw = (y: number): Prim => ball(0, y, 0.02, 0.19, 0.15, 0.2, COLORS.W);

export const MOCHI: Rig = {
  body: { pivot: [0, 0, 0], model: body },
  head: { pivot: [0, 0.78, 0.02], model: head },
  // Son poignet gauche est taché de brun, juste au-dessus de la patte.
  armL: { pivot: [0.35, 0.68, 0.02], model: [round(0.03, -0.36, 0, 0.18, 0.42, 0.2, COLORS.W), box(0.03, -0.28, 0, 0.2, 0.09, 0.21, FUR.T), box(0.05, -0.24, 0.02, 0.17, 0.05, 0.19, COLORS.D), paw(-0.42)] },
  armR: { pivot: [-0.35, 0.68, 0.02], model: [round(-0.03, -0.36, 0, 0.18, 0.42, 0.2, COLORS.W), paw(-0.42)] },
  legL: { pivot: [0.17, 0.2, 0], model: [round(0, -0.2, 0.04, 0.25, 0.26, 0.34, COLORS.W)] },
  legR: { pivot: [-0.17, 0.2, 0], model: [round(0, -0.2, 0.04, 0.25, 0.26, 0.34, COLORS.W)] },
};

/** Couché de tout son long sur le tapis, comme il aimait. */
const NAP = [
  '.............DD.....',
  '.............DDWWW..',
  '............CDDWWWW.',
  '...........CCDWWWW..',
  '..........CCDDWWWWWW',
  '..........CBDTWWW.WW',
  '.........DBTDDDWWW..',
  '.........DDTTDDDWW..',
  '.........DDDTTDDDWW.',
  '.........DDDDDTDDWW.',
  '.........DDDDDWWWWW.',
  '.........DDDTWWWWWW.',
  '.........DDDDTTDWWW.',
  '.........DDTDDDDDWW.',
  '.........DDDTDBTDWW.',
  '.........DDDDTTDDDW.',
  '.........DDDDDTTDDWW',
  '.........DDTDDBDDDWW',
  '.........DDDTTDTDDWW',
  '.........DDDDDTTDDDW',
  '.........DDDTBDDDDWW',
  '.........DDDDDTTDDWW',
  '.........DTTDDDTDWWW',
  '.........DDDTTDDDWW.',
  '.........DDDDDTTDDW.',
  '.........DDWWTTTDDW.',
  '...C...C.WWWWWTTDDW.',
  '...CDD.CTWWWWWWTDDW.',
  '..DDDDDTTTWWWWWWTDW.',
  '..TDDWDTTTTWWWWWWTW.',
  '.TTDWWDTTTTWWWWWWW..',
  '..TWTWWTTTWWWWWWWWW.',
  '..WAKTWWKAWWWWWWWWWW',
  '...WWTTWWWWWWW.WWWWW',
  '...WWWTPWWWWW...WWWW',
  '.....WWWWWW.WWW..WTT',
  '............WWW...TW',
  '............WWW....W',
  '............WWW.....',
  '............WWWW....',
];

/** Son portrait encadré, gardé en réserve : pour l'instant, aucun mur ne le porte. */
export const PORTRAIT: Model = (() => {
  const [width, height] = [NAP[0].length, NAP.length];
  const cell = 0.0625;
  const prims: Prim[] = [
    box(0, 0, 0, (width + 6) * cell, (height + 6) * cell, 0.0625, 0x6b452d), box(0, cell, 0.03, (width + 4) * cell, (height + 4) * cell, 0.0625, 0xf2c14e), box(0, cell * 2, 0.06, (width + 2) * cell, (height + 2) * cell, 0.0625, 0x8f9f9a),
  ];
  NAP.forEach((row, j) => {
    for (let i = 0; i < width;) {
      const c = row[i];
      let end = i + 1;
      while (end < width && row[end] === c) end++;
      if (c !== '.') prims.push(box(((i + end) / 2 - width / 2) * cell, (height - j + 2) * cell, 0.125, (end - i) * cell, cell, 0.0625, COLORS[c]));
      i = end;
    }
  });
  return prims;
})();
export const PORTRAIT_SIZE = { width: (NAP[0].length + 6) * 0.0625, height: (NAP.length + 6) * 0.0625 } as const;

/** Sa tasse préférée, avec une empreinte. */
export const PAW_MUG: Model = [cyl(0, 0, 0, 0.26, 0.28, 0.26, 0xffffff), box(0.17, 0.08, 0, 0.1, 0.14, 0.05, 0xffffff), box(0, 0.08, 0.12, 0.09, 0.07, 0.04, COLORS.D), ...[-0.05, 0, 0.05].map((x) => box(x, 0.16, 0.12, 0.03, 0.03, 0.04, COLORS.D))];
