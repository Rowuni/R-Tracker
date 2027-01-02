import type { Glow, Prim } from './model';

/** Dessins en petits carrés : lettres et icônes, montrés en cubes dans la ville et en SVG dans l'interface. */

/** Lettres de 7 rangs, du haut vers le bas ; un dièse par carré. */
const GLYPHS: Readonly<Record<string, string>> = {
  A: '.###./#...#/#...#/#####/#...#/#...#/#...#',
  B: '####./#...#/#...#/####./#...#/#...#/####.',
  C: '.####/#..../#..../#..../#..../#..../.####',
  D: '####./#...#/#...#/#...#/#...#/#...#/####.',
  E: '#####/#..../#..../####./#..../#..../#####',
  F: '#####/#..../#..../####./#..../#..../#....',
  G: '.####/#..../#..../#..##/#...#/#...#/.####',
  H: '#...#/#...#/#...#/#####/#...#/#...#/#...#',
  I: '###/.#./.#./.#./.#./.#./###',
  J: '..###/...#./...#./...#./...#./#..#./.##..',
  K: '#...#/#..#./#.#../##.../#.#../#..#./#...#',
  L: '#..../#..../#..../#..../#..../#..../#####',
  M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
  N: '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#',
  O: '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  P: '####./#...#/#...#/####./#..../#..../#....',
  Q: '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#',
  R: '####./#...#/#...#/####./#.#../#..#./#...#',
  S: '.####/#..../#..../.###./....#/....#/####.',
  T: '#####/..#../..#../..#../..#../..#../..#..',
  U: '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
  V: '#...#/#...#/#...#/#...#/#...#/.#.#./..#..',
  W: '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#',
  X: '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
  Y: '#...#/#...#/.#.#./..#../..#../..#../..#..',
  Z: '#####/....#/...#./..#../.#.../#..../#####',
  0: '.###./#...#/#..##/#.#.#/##..#/#...#/.###.',
  1: '.#./##./.#./.#./.#./.#./###',
  2: '.###./#...#/....#/...#./..#../.#.../#####',
  3: '####./....#/....#/.###./....#/....#/####.',
  4: '...#./..##./.#.#./#..#./#####/...#./...#.',
  5: '#####/#..../####./....#/....#/#...#/.###.',
  6: '.###./#..../#..../####./#...#/#...#/.###.',
  7: '#####/....#/...#./..#../..#../..#../..#..',
  8: '.###./#...#/#...#/.###./#...#/#...#/.###.',
  9: '.###./#...#/#...#/.####/....#/....#/.###.',
  '&': '.##../#..#./#..#./.##../#.#.#/#..#./.##.#',
  '-': '.../.../.../###/.../.../...',
  '.': './././././#/#',
  ',': '../../../../../.#/#.',
  "'": '#/#/./././.',
  '/': '..#/..#/.#./.#./.#./#../#..',
  '+': '...../..#../..#../#####/..#../..#../.....',
  '!': '#/#/#/#/#/./#',
  '?': '.###./#...#/....#/...#./..#../...../..#..',
  ':': './#/#/./#/#/.',
  '(': '.#/#./#./#./#./#./.#',
  ')': '#./.#/.#/.#/.#/.#/#.',
  '@': '.###./#...#/#.###/#.#.#/#.##./#..../.###.',
  '#': '.#.#./#####/.#.#./.#.#./.#.#./#####/.#.#.',
  '…': '...../...../...../...../...../...../#.#.#',
  ' ': '../../../../../../..',
};
/** Accents, en deux rangs au-dessus de la lettre. */
const ACCENTS: Readonly<Record<string, string>> = {
  '\u0300': '.#.../..#..', '\u0301': '...#./..#..', '\u0302': '..#../.#.#.', '\u0308': '...../.#.#.', '\u0303': '.##.#/#.##.',
};
const CEDILLA = '\u0327';
const TOP = 3;
export const LINE_HEIGHT = 7;

/** Carrés allumés, x vers la droite, y vers le haut ; (0, 0) est le bas de la première lettre. */
interface Cell {
  x: number;
  y: number;
  length: number;
}

const rowsOf = (glyph: string): string[] => glyph.split('/');

function runs(rows: readonly string[], x: number, top: number, match: (c: string) => boolean): Cell[] {
  return rows.flatMap((row, i) => {
    const cells: Cell[] = [];
    for (let k = 0; k < row.length; k++) {
      if (!match(row[k])) continue;
      let end = k + 1;
      while (end < row.length && row[end] === row[k]) end++;
      cells.push({ x: x + k, y: top - i, length: end - k });
      k = end - 1;
    }
    return cells;
  });
}

interface Letter {
  rows: string[];
  marks: string[];
}

function letters(text: string): Letter[] {
  const result: Letter[] = [];
  for (const char of text.normalize('NFD').replace(/[’‘`]/g, "'").replace(/[\u2013\u2014_]/g, '-').toUpperCase()) {
    if (/\p{M}/u.test(char)) result.at(-1)?.marks.push(char);
    else if (Object.hasOwn(GLYPHS, char)) result.push({ rows: rowsOf(GLYPHS[char]), marks: [] });
  }
  return result;
}

/** Faux pour un nom en grec, en japonais… : il faut alors une vraie police. */
export function canSpell(text: string): boolean {
  const wanted = text.normalize('NFD').replace(/[\p{M}\s]/gu, '');
  return wanted.length > 0 && letters(wanted).length >= wanted.length * 0.8;
}

export const measure = (text: string): number => Math.max(0, letters(text).reduce((sum, l) => sum + l.rows[0].length + 1, -1));

export function spell(text: string): Cell[] {
  let x = 0;
  return letters(text).flatMap(({ rows, marks }) => {
    const at = x;
    const width = rows[0].length;
    x += width + 1;
    const lit = (c: string) => c === '#';
    return [
      ...runs(rows, at, LINE_HEIGHT - 1, lit),
      ...marks.flatMap((mark) => {
        if (mark === CEDILLA) return [{ x: at + 2, y: -1, length: 1 }];
        const accent = ACCENTS[mark];
        return accent === undefined ? [] : runs(rowsOf(accent), at + Math.floor((width - 5) / 2), LINE_HEIGHT + TOP - 2, lit);
      }),
    ];
  });
}

/** Coupe un nom en deux lignes de longueurs proches, entre deux mots. */
export function splitName(text: string): string[] {
  const words = text.trim().split(/\s+/);
  let best = [text.trim()];
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    if (Math.max(...lines.map(measure)) < Math.max(...best.map(measure))) best = lines;
  }
  return best;
}

function shorten(text: string, cells: number): string {
  let shown = text;
  while (shown.length > 1 && measure(shown) > cells) shown = `${shown.slice(0, -2).trimEnd()}…`;
  return shown;
}

/** Petits mots qu'on ne laisse pas juste avant des points de suspension. */
const LINK = /(?:\s+(?:de|du|des|d’|d'|la|le|les|et|en|of|the|and|for|&|-))+$/i;

/** Remplit les lignes mot après mot ; ce qui ne tient pas devient des points de suspension, à la fin seulement. */
function wrap(text: string, cells: number, rows: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  while (words.length > 0 && lines.length < rows) {
    let line = words.shift()!;
    while (words.length > 0 && measure(`${line} ${words[0]}`) <= cells) line += ` ${words.shift()!}`;
    lines.push(line);
  }
  const last = lines.length - 1;
  // Un mot plus large que la façade se coupe ; ailleurs, on s'arrête entre deux mots.
  const whole = lines.findIndex((line) => measure(line) > cells);
  if (whole !== -1) return [...lines.slice(0, whole), shorten(lines[whole], cells)];
  if (words.length === 0) return lines;
  let end = lines[last].replace(LINK, '');
  while (measure(`${end}…`) > cells && end.includes(' ')) end = end.slice(0, end.lastIndexOf(' ')).replace(LINK, '');
  return [...lines.slice(0, last), shorten(`${end}…`, cells)];
}

interface Lettering {
  lines: string[];
  voxel: number;
}
const SIZES = [0.125, 0.1, 0.085, 0.0625];
/** Un nom sur deux lignes se lit mieux que des lettres minuscules, mais prend plus de place. */
const LINE_GAP = 2;

/** Les plus grandes lettres qui tiennent, sur une ligne ou deux ; au-delà, le nom finit par des points de suspension. */
export function fitName(text: string, width: number, height = 1.15, sizes: readonly number[] = SIZES): Lettering {
  const name = text.trim().replace(/\s+/g, ' ');
  const layouts = [[name], splitName(name)];
  for (const voxel of sizes) {
    const lines = layouts.find((option) => textBox(option).width * voxel <= width && textBox(option).height * voxel <= height);
    if (lines) return { lines, voxel };
  }
  const small = sizes[sizes.length - 1];
  return { lines: wrap(name, Math.floor(width / small), 2), voxel: small };
}

/** Place prise par des lignes, en carrés, accents et cédilles compris. */
export function textBox(lines: readonly string[]): { width: number; height: number; below: number } {
  const last = lines.length - 1;
  const top = Math.max(LINE_HEIGHT, ...spell(lines[0] ?? '').map((c) => c.y + 1));
  const below = -Math.min(0, ...spell(lines[last] ?? '').map((c) => c.y));
  return { width: Math.max(0, ...lines.map(measure)), height: last * (LINE_HEIGHT + LINE_GAP) + top + below, below };
}

/** Lettres en relief, centrées sur x = 0, posées sur y = 0. */
export function textModel(lines: readonly string[], voxel: number, color: number, { glow, depth = 1 }: { glow?: Glow; depth?: number } = {}): Prim[] {
  return lines.flatMap((line, row) => {
    const left = -Math.round(measure(line) / 2);
    const base = (lines.length - 1 - row) * (LINE_HEIGHT + LINE_GAP);
    return spell(line).map(({ x, y, length }): Prim => ({
      kind: 'box', color, glow,
      at: [(left + x + length / 2) * voxel, (base + y + 0.5) * voxel, (depth * voxel) / 2],
      size: [length * voxel, voxel, depth * voxel],
    }));
  });
}

const COLORS: Readonly<Record<string, number>> = {
  K: 0x2b3347, W: 0xfffaf0, S: 0xd9dde2, B: 0x9a5f35, D: 0x6f4224, Y: 0xffc531, O: 0xf2842b, R: 0xd8433f, G: 0x3fa77c, C: 0x9fe0f0, N: 0x2f5fa8, V: 0x8b5cf6, L: 0xd9b26a, P: 0x7d4fb3, E: 0x5f9d43, T: 0x1f7f73,
};

export const ICONS = {
  paw: ['...BB...BB...', '...BB...BB...', 'BB.........BB', 'BB..BBBBB..BB', '...BBBBBBB...', '..BBBBBBBBB..', '..BBBBBBBBB..', '...BB...BB...'],
  swim: ['.NNN...NNN.', 'NN.NN.NN.NN', 'N...NNN...N', '...........', '.CCC...CCC.', 'CC.CC.CC.CC', 'C...CCC...C', '...........', '.NNN...NNN.', 'NN.NN.NN.NN', 'N...NNN...N'],
  jump: ['.....O.....', '....OOO....', '...OOOOO...', '..OOOOOOO..', '....OOO....', '....OOO....', '....OOO....', '...........', '.EEEEEEEEE.', '.DDDDDDDDD.'],
  bush: ['...EEEEE...', '..EEEEEEE..', '.EEEREEEEE.', 'EEEEEEEEREE', 'EREEEEEEEEE', 'EEEEEREEEEE', '.EEEEEEEEE.', '....DDD....'],
  bed: ['D..........', 'D..........', 'DWWNNNNNNNN', 'DWWNNNNNNNN', 'DNNNNNNNNNN', 'DDDDDDDDDDD', 'D.........D'],
  home: ['.....R.....', '....RRR....', '...RRRRR...', '..RRRRRRR..', '.RRRRRRRRR.', '..LLLLLLL..', '..LNLDLNL..', '..LLLDLLL..', '..LLLDLLL..'],
  center: ['....DDD....', '...D...D...', '.BBBBBBBBB.', 'BBBBBBBBBBB', 'BBBBBBBBBBB', 'DDDDDYDDDDD', 'BBBBBYBBBBB', 'BBBBBBBBBBB', '.BBBBBBBBB.'],
  hall: ['..YYYYYYY..', 'YYYWYYYYYYY', 'Y.YWYYYYY.Y', 'Y.YWYYYYY.Y', '.YYYYYYYYY.', '...YYYYY...', '....YYY....', '.....Y.....', '...DDDDD...', '...DDDDD...'],
  post: ['LLLLLLLLLLL', 'LLWWWWWWWLL', 'LWLWWWWWLWL', 'LWWLWWWLWWL', 'LWWWRRRWWWL', 'LWWWRRRWWWL', 'LWWWWWWWWWL', 'LLLLLLLLLLL'],
  cafe: ['..L...L....', '...L...L...', '..L...L....', 'TTTTTTTTT..', 'TDDDDDDDTTT', 'TTTTTTTTT.T', 'TTTTTTTTTTT', '.TTTTTTT...', 'RRRRRRRRRRR'],
  workshop: ['....OOO....', '.OO.OOO.OO.', '.OOOOOOOOO.', '..OOKKKOO..', 'OOOK...KOOO', 'OOOK...KOOO', 'OOOK...KOOO', '..OOKKKOO..', '.OOOOOOOOO.', '.OO.OOO.OO.', '....OOO....'],
  port: ['....NNN....', '....N.N....', '....NNN....', '..NNNNNNN..', '.....N.....', '.....N.....', 'N....N....N', 'NN...N...NN', '.NN..N..NN.', '..NNNNNNN..', '....NNN....'],
  pipeline: ['YYY.VVV.GGG', 'YYY.VVV.GGG', '...........', 'WWW.WWW.WWW', 'WWW.WWW.WWW', '...........', 'WWW.WWW....', 'WWW.WWW....', '...........', 'WWW........', 'WWW........'],
  list: ['KKKKKKKKK', 'KWWWWWWWK', 'KRWNNNNWK', 'KWWWWWWWK', 'KYWNNNNWK', 'KWWWWWWWK', 'KGWNNNNWK', 'KWWWWWWWK', 'KKKKKKKKK'],
  dashboard: ['...KKKKK...', '.KKGWYWRKK.', '.KGWWWWWRK.', 'KGWWWWKWWRK', 'KWWWWKWWWWK', 'KWWWKWWWWWK', 'KWWKKKWWWWK', 'KKKKKKKKKKK'],
  wardrobe: ['...KKKKK...', '...KKKKK...', '...KKKKK...', '...KKKKK...', '...RRRRR...', '...KKKKK...', 'KKKKKKKKKKK'],
  browser: ['..KKKK.....', '.KCCCCK....', 'KCWWCCCK...', 'KCWCCCCK...', 'KCCCCCCK...', 'KCCCCCCK...', '.KCCCCK....', '..KKKKDD...', '......DDD..', '.......DDD.', '........DD.'],
  robot: ['.....Y.....', '.....K.....', '.VVVVVVVVV.', '.VKKKKKKKV.', 'VVKCKKKCKVV', 'VVKCKKKCKVV', '.VKKKKKKKV.', '.VKKCCCKKV.', '.VVVVVVVVV.', '...SSSSS...', '..SSSSSSS..'],
  // Une annonce épinglée, avec sa mallette : une offre d'emploi
  triage: ['.WWWWRWWWW.', '.WWWWWWWWW.', '.WWWDDDWWW.', '.WWWDWDWWW.', '.WBBBBBBBW.', '.WBBBBBBBW.', '.WDDDYDDDW.', '.WBBBBBBBW.', '.WBBBBBBBW.', '.WWWWWWWWW.', '.WSSSSSSSW.', '.WWWWWWWWW.'],
  star: ['.....Y.....', '....YYY....', '....YYY....', 'YYYYYYYYYYY', '.YYYYYYYYY.', '..YYYYYYY..', '..YYYYYYY..', '.YYYY.YYYY.', '.YY.....YY.'],
  ready: ['..........C', '........CCC', '......CCCWC', '....CCCCWCC', '..CCCCCWCC.', 'CCCCCCWCCC.', '..CCCWCCC..', '....NCCCC..', '....N.CCC..', '......CC...'],
  reply: ['.WWWWWWWWW.', 'WWWWWWWWWWW', 'WWNNNNNNNWW', 'WWWWWWWWWWW', 'WWNNNNNWWWW', 'WWWWWWWWWWW', '.WWWWWWWWW.', '...WWW.....', '..WW.......'],
  // Deux personnes face à face, de part et d'autre d'une table, et une bulle : un entretien
  interview: ['NNNNN.OOOOO', 'NWWWN.OWWWO', 'NNNNN.OOOOO', '.N.......O.', '...........', '.LLL...LLL.', '.LLL...LLL.', '.NNN...OOO.', 'NNNNDDDOOOO', 'NNNNDDDOOOO', 'NNN..D..OOO'],
  rocket: ['.....R.....', '....RRR....', '....RRR....', '...WWWWW...', '...WNNNW...', '...WNNNW...', '...WWWWW...', '..RWWWWWR..', '.RRWWWWWRR.', '.R..YOY..R.', '....YOY....', '.....Y.....'],
  car: ['...........', '...NNNNN...', '..NCCNCCN..', '.NNCCNCCNN.', 'NNNNNNNNNNN', 'YNNNNNNNNNR', 'NNNNNNNNNNN', '.KKK...KKK.', '.KSK...KSK.', '..K.....K..'],
  bus: ['.OOOOOOOOOOOOO.', 'OOOOOOOOOOOOOOO', 'OCCKCCKCCKCCKCC', 'OCCKCCKCCKCCKCC', 'OCCKCCKCCKCCKCC', 'OOOOOOOOOOOOOOO', 'WWWWWWWWWWWWWWW', 'ROOOOOOOOOOOOOY', '..KKK.....KKK..', '..KSK.....KSK..', '...K.......K...'],
  wheel: ['...WYWYW...', '..W..W..W..', '.R...W...R.', 'W.W..W..W.W', 'Y..W.W.W..Y', 'WWWWWKWWWWW', 'Y..W.K.W..Y', 'W.W.KKK.W.W', '.R..K.K..R.', '..WK...KW..', '..DDDDDDD..'],
  beach: ['....RRR....', '..RRWRWRR..', '.RRRWRWRRR.', 'RRRRWRWRRRR', '.....D.....', '.....D.....', '.....D..RR.', '.....D.WWW.', 'LLLLLDLLLLL', 'LLLLLLLLLLL'],
  bike: ['..DDD..KKK...', '...O.....O...', '...OOOOOOO...', '..O.O...O.O..', '.KK..O.O..KK.', 'K..K..O..K..K', 'K..K.....K..K', '.KK.......KK.'],
  gift: ['..RR...RR..', '.R..R.R..R.', '..RRRRRRR..', 'GGGGGRGGGGG', 'GGGGGRGGGGG', '.GGGGRGGGG.', '.GGGGRGGGG.', '.GGGGRGGGG.', '.GGGGRGGGG.'],
  shield: ['NNNNNNNNNNN', 'NCCCCNCCCCN', 'NCCCCNCCCCN', 'NCCCCNCCCCN', 'NNNNNNNNNNN', 'NCCCCNCCCCN', '.NCCCNCCCN.', '..NCCNCCN..', '...NNNNN...', '.....N.....'],
  scales: ['.....Y.....', 'YYYYYYYYYYY', 'Y....Y....Y', 'Y....Y....Y', 'YYY..Y..YYY', 'YYY..Y..YYY', '.....Y.....', '.....Y.....', '...DDDDD...', '..DDDDDDD..'],
  mouse: ['...SSSSS...', '..SSSKSSS..', '.SSSSKSSSS.', '.SSSSKSSSS.', '.KKKKKKKKK.', '.SSSSSSSSS.', '.SSSSSSSSS.', '.SSSSSSSSS.', '..SSSSSSS..', '...SSSSS...'],
  stats: ['........GG.', '........GG.', '.....OO.GG.', '.....OO.GG.', '..NN.OO.GG.', '..NN.OO.GG.', '..NN.OO.GG.', 'KKKKKKKKKKK'],
  training: ['.WWWWWWWWW.', 'WWWWTTTWWWW', 'WWWTWWWTWWW', 'WWWWWWWTWWW', 'WWWWWWTWWWW', 'WWWWWTWWWWW', 'WWWWWWWWWWW', 'WWWWWTWWWWW', '.WWWWWWWWW.', '...WWW.....', '..WW.......'],
  about: ['..NNNNN..', '.NNNWNNN.', 'NNNNNNNNN', 'NNNWWNNNN', 'NNNNWNNNN', 'NNNNWNNNN', 'NNNWWWNNN', '.NNNNNNN.', '..NNNNN..'],
  import: ['..N.....O..', '..N....OOO.', '..N...OOOOO', '..N.....O..', 'NNNNN...O..', '.NNN....O..', '..N.....O..', 'BB.......BB', 'BB.......BB', 'BBBBBBBBBBB'],
  folder: ['YYYYY......', 'YYYYYYYYYYY', 'YWWWWWWWWWY', 'YWWWWWWWWWY', 'YYYYYYYYYYY', 'YYYYYYYYYYY', 'YYYYYYYYYYY', 'YYYYYYYYYYY'],
  lock: ['...KKKKK...', '..KK...KK..', '..K.....K..', '..K.....K..', '.YYYYYYYYY.', '.YYYYKYYYY.', '.YYYKKKYYY.', '.YYYYKYYYY.', '.YYYYKYYYY.', '.YYYYYYYYY.'],
  propeller: ['GGGGG.GGGGG', '.GGG.Y.GGG.', '.....K.....', '...RRYRR...', '..RRRYRRR..', '.RRRYYYRRR.', '.RRRYYYRRR.', '.YYYYYYYYY.', 'NNNN.......', '.NNNN......'],
  wind: ['......CCC..', '.....C...C.', '.........C.', 'CCCCCCCCC..', '...........', 'NNNNNNNNNNN', '...........', 'CCCCCCC....', '.......C...', '...C...C...', '....CCC....'],
  key: ['..YYY......', '.YY.YY.....', '.Y...YYYYYY', '.YY.YY..Y.Y', '..YYY...Y.Y'],
  grapes: ['......E....', '...EEEE....', '..PPPPPPP..', '.PVPPVPPVP.', '.PPPPPPPPP.', '..PVPPVPP..', '..PPPPPPP..', '...PVPPP...', '....PPP....', '.....P.....'],
  duckling: ['...YYYY....', '..YYYYYY...', '..YKYYYOO..', '..YYYYYO...', 'Y..YYYY....', 'YYYYYYYYY..', 'YYYYYYYYYY.', '.YYYYYYYY..', '...O..O....'],
  fox: ['O.........O', 'OO.......OO', 'OKO.....OKO', 'OOOOOOOOOOO', 'OOOOOOOOOOO', 'OOKOOOOOKOO', 'WOKOOOOOKOW', 'WWWOOOOOWWW', '.WWWOOOWWW.', '...WWKWW...', '....WWW....'],
  bell: ['.....Y.....', '....YYY....', '...YYYYY...', '..YYYYYYY..', '..YWYYYYY..', '..YWYYYYY..', '.YYYYYYYYY.', 'YYYYYYYYYYY', '.....K.....'],
  check: ['.........GG', '........GGG', '.......GGG.', 'GG....GGG..', 'GGG..GGG...', '.GGGGGG....', '..GGGG.....', '...GG......'],
  cross: ['RR.....RR', 'RRR...RRR', '.RRR.RRR.', '..RRRRR..', '...RRR...', '..RRRRR..', '.RRR.RRR.', 'RRR...RRR', 'RR.....RR'],
  leave: ['....NN.....', '...NNN.....', '..NNNN.....', '.NNNNNNNNN.', 'NNNNNNNNNNN', '.NNNNNNNNNN', '..NNNN...NN', '...NNN...NN', '....NN..NNN', '.......NNN.'],
  ghost: ['...KKKKK...', '..KSSSSSK..', '.KSSSSSSSK.', '.KSKSSSKSK.', '.KSKSSSKSK.', '.KSSSSSSSK.', '.KSSSKSSSK.', '.KSSSSSSSK.', '.KSSSSSSSK.', '.KSKSSSKSK.', '.KK.KKK.KK.'],
  pencil: ['........RR.', '.......RRRR', '......OSRRR', '.....OOOSR.', '....OOOOO..', '...OOOOO...', '..OOOOO....', '.LOOOO.....', '.LLOO......', 'KLLL.......', 'KK.........'],
  shop: ['RRWWRRWWRRW', 'RRWWRRWWRRW', 'RRWWRRWWRRW', '.D.......D.', '.D.......D.', '.D.PP.OO.D.', 'BBBBBBBBBBB', 'BLLLLLLLLLB', 'BLLLLLLLLLB', 'BBBBBBBBBBB'],
  bridge: ['..R.....R..', '..R.....R..', '.RR.....RR.', 'R.RR...RR.R', 'R.R.RRR.R.R', 'RRRRRRRRRRR', 'DDDDDDDDDDD', '..R.....R..', 'NNRNNNNNRNN', 'CCCCCCCCCCC'],
  bug: ['.K.......K.', '..K.KKK.K..', '...KKKKK...', 'K..RRKRR..K', '.KRRRKRRRK.', '..RKRKRKR..', 'KKRRRKRRRKK', '..RKRKRKR..', '.KRRRKRRRK.', 'K..RRKRR..K'],
  alert: ['.....R.....', '....RRR....', '....RWR....', '...RRWRR...', '...RRWRR...', '..RRRWRRR..', '..RRRRRRR..', '.RRRRWRRRR.', 'RRRRRRRRRRR'],
  pin: ['..RRRRR..', '.RRRRRRR.', 'RRRWWWRRR', 'RRRWWWRRR', 'RRRWWWRRR', '.RRRRRRR.', '..RRRRR..', '...RRR...', '....R....'],
  coin: ['...YYYYY...', '.YYYYYYYYY.', '.YYOOOOOYY.', 'YYOYYYYYYYY', 'YYOYYYYYYYY', 'YOOOOOYYYYY', 'YYOYYYYYYYY', 'YYOYYYYYYYY', '.YYOOOOOYY.', '.YYYYYYYYY.', '...YYYYY...'],
  clock: ['...NNNNN...', '.NNWWWWWNN.', '.NWWWNWWWN.', 'NWWWWNWWWWN', 'NWWWWNWWWWN', 'NWWWWNNNWWN', 'NWWWWWWWWWN', 'NWWWWWWWWWN', '.NWWWWWWWN.', '.NNWWWWWNN.', '...NNNNN...'],
  calendar: ['..K.....K..', '.RKRRRRRKR.', 'RRKRRRRRKRR', 'RRRRRRRRRRR', 'WWWWWWWWWWW', 'WNWNWNWNWNW', 'WWWWWWWWWWW', 'WNWNWOOWNWW', 'WWWWWOOWWWW', 'WWWWWWWWWWW'],
  person: ['...DDDDD...', '..DDDDDDD..', '..DLLLLLD..', '..LKLLLKL..', '..LLLLLLL..', '...LLLLL...', '.TTTTTTTTT.', 'TTTTTTTTTTT', 'TTTTTTTTTTT', 'TTTTTTTTTTT'],
  computer: ['KKKKKKKKKKK', 'KCCCCCCCCCK', 'KCWCWWWCCCK', 'KCCCCCCCCCK', 'KCWWCWWWWCK', 'KCCCCCCCCCK', 'KKKKKKKKKKK', '....SSS....', '..SSSSSSS..'],
  antenna: ['R..R...R..R', 'R.R..R..R.R', 'R.R.RRR.R.R', 'R.R..R..R.R', 'R..R.K.R..R', '.....K.....', '....KSK....', '....KSK....', '...KS.SK...', '...KSSSK...', '..KS...SK..'],
  health: ['...RRRRR...', '...RWWWR...', '...RWWWR...', 'RRRRWWWRRRR', 'RWWWWWWWWWR', 'RWWWWWWWWWR', 'RWWWWWWWWWR', 'RRRRWWWRRRR', '...RWWWR...', '...RWWWR...', '...RRRRR...'],
  bolt: ['.....YYYY', '....YYYY.', '...YYYY..', '..YYYY...', '.YYYYYYY.', '....YYY..', '...YYY...', '..YYY....', '..YY.....', '.YY......'],
  fork: ['S.S.S..SS..', 'S.S.S.SSS..', 'S.S.S.SSS..', 'SSSSS.SSS..', '.SSS..SSS..', '..S...SSS..', '..B....B...', '..B....B...', '..B....B...', '..B....B...', '..B....B...'],
  film: ['KKWWKKWWKKW', 'KWWKKWWKKWW', 'KKKKKKKKKKK', 'KNNNNNNNNNK', 'KNNNYNNNNNK', 'KNNNYYYNNNK', 'KNNNYYYYNNK', 'KNNNYYYNNNK', 'KNNNYNNNNNK', 'KKKKKKKKKKK'],
  school: ['.....K.....', '...KKKKK...', '.KKKKKKKKK.', 'KKKKKKKKKKK', '.KKKKKKKKK.', '..NKKKKKN.Y', '..NNNKNNN.Y', '..NNNNNNN.Y', '...NNNNN.YY'],
  columns: ['.....S.....', '...SSSSS...', '.SSSSYSSSS.', 'SSSSSSSSSSS', '.WW.WWW.WW.', '.WW.WWW.WW.', '.WW.WWW.WW.', '.WW.WWW.WW.', 'SSSSSSSSSSS', 'SSSSSSSSSSS'],
  helmet: ['...YYYYY...', '..YYYWYYY..', '.YYYYWYYYY.', '.YYYYWYYYY.', 'YYYYYWYYYYY', 'YYYYYWYYYYY', 'OOOOOOOOOOO', 'YYYYYYYYYYY'],
  truck: ['WWWWWWW....', 'WWWWWWW....', 'WWWWWWWNNN.', 'WWWWWWWNCCN', 'WWWWWWWNCCN', 'WWWWWWWNNNN', 'SSSSSSSNNNN', '.KKK...KKK.', '.KSK...KSK.', '..K.....K..'],
} as const satisfies Record<string, readonly string[]>;
export type IconId = keyof typeof ICONS;

interface IconCell extends Cell {
  color: number;
}
export function iconCells(id: IconId): IconCell[] {
  const rows: readonly string[] = ICONS[id];
  return runs(rows, 0, rows.length - 1, (c) => c !== '.').map((cell) => ({ ...cell, color: COLORS[rows[rows.length - 1 - cell.y][cell.x]] }));
}
export const iconSize = (id: IconId): { width: number; height: number } => ({ width: ICONS[id][0].length, height: ICONS[id].length });

interface Relief {
  glow?: Glow;
  depth?: number;
}

/** Icône en relief, calée sur la grille des cubes : pour la centrer sur x = 0, voir `iconOffset`. */
export function iconModel(id: IconId, voxel: number, { glow, depth = 2 }: Relief = {}): Prim[] {
  const left = -Math.floor(iconSize(id).width / 2);
  return iconCells(id).map(({ x, y, length, color }): Prim => ({
    kind: 'box', color, glow, at: [(left + x + length / 2) * voxel, (y + 0.5) * voxel, 0], size: [length * voxel, voxel, depth * voxel],
  }));
}
/** Un nombre impair de carrés ne se centre pas sur la grille : il manque un demi-carré. */
export const iconOffset = (id: IconId, voxel: number): number => (iconSize(id).width % 2 === 0 ? 0 : -voxel / 2);

/** Icône posée sur un modèle plus grand, son milieu à `x`. */
export const iconOn = (id: IconId, voxel: number, x: number, y: number, z: number, relief: Relief = { depth: 1 }): Prim[] =>
  iconModel(id, voxel, relief).map((p) => ({ ...p, at: [p.at[0] + x + iconOffset(id, voxel), p.at[1] + y, p.at[2] + z] }));
