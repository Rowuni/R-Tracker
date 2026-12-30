import { box, type Prim } from '../core/model';

/** Couleurs d'une marque : murs, couleur principale, puis seconde couleur. */
export interface Paint {
  wall: number;
  accent: number;
  second: number;
}

/** Lettres : A et B sont les couleurs de la marque, les autres ne changent pas. */
const FIXED: Readonly<Record<string, number>> = { W: 0xfffaf0, K: 0x262a35, S: 0xaab3bf, Y: 0xffc531, R: 0xd8433f, G: 0x4fa35a, C: 0x9fdcf0, L: 0xd9b26a, D: 0x8a5a38, O: 0xf2842b, P: 0xf4b8a5 };

/** Ce qu'une entreprise fait ou vend, dessiné en cubes d'un demi-mètre : on le reconnaît du bout de la rue. */
export const PROPS = {
  // Voyager
  plane: ['.....A...', '.....AA..', 'B....AAA.', 'BB...AAA.', 'WWWWWWWWW', '.WCWCWCWK', 'BB...AAA.', '.....AA..'],
  rocket: ['....A....', '...AAA...', '...WWW...', '...WCW...', '...WWW...', '..BWWWB..', '.BBWWWBB.', '....O....'],
  satellite: ['.........', 'BBB.A.BBB', 'BWB.A.BWB', 'BBBAAABBB', 'BWB.A.BWB', 'BBB.A.BBB', '...SSS...'],
  jet: ['A........', 'AA.......', 'AAA..C...', 'WWWWWWWWA', '..AAAA...', '...AA....', '....A....'],
  train: ['..AAAAAAA', '.AACCACCA', 'AACCCACCA', 'AAAAAAAAA', 'BBBBBBBBB', 'WAAAAAAAA', '.KK...KK.'],
  metro: ['.AAAAAAA.', 'AWWWWWWWA', 'ACCCACCCA', 'ACCCACCCA', 'AAAAAAAAA', 'AYABBBAYA', 'AAAAAAAAA', '.K.....K.'],
  bus: ['AAAAAAAAA', 'ACCACCACC', 'ACCACCACC', 'BBBBBBBBB', 'AAAAAAAAY', '.KK...KK.', '.KK...KK.'],
  car: ['..AAAAA..', '.AACACCA.', '.ACCACCA.', 'AAAAAAAAA', 'YAABBBAAY', '.KK...KK.', '.KK...KK.'],
  truck: ['AAAAAA...', 'AAAAAABBB', 'AWWWWABCC', 'AAAAAABBB', 'AAAAAABBY', '.KK.K.KK.', '.KK...KK.'],
  ship: ['....B....', '..WWB....', '.AAWWBBW.', '.AAWWBBW.', 'AAAAAAAAA', '.AAAAAAA.', '..KKKKK..'],
  tire: ['..KKKKK..', '.KKKKKKK.', 'KKKAAAKKK', 'KKAASAAKK', 'KKASBSAKK', 'KKAASAAKK', 'KKKAAAKKK', '.KKKKKKK.', '..KKKKK..'],
  suitcase: ['...KKK...', '...K.K...', 'AAAAAAAAA', 'AABAAABAA', 'AABAAABAA', 'AABAAABAA', 'AAAAAAAAA', '.K.....K.'],
  bed: ['A........', 'A.WW.....', 'AWWWBBBBB', 'ABBBBBBBB', 'AAAAAAAAA', 'A.......A'],
  // Livrer
  parcel: ['LLLLALLLL', 'LLLLALLLL', 'AAAAAAAAA', 'LLLLALLLL', 'LLLLALLLL', 'LWWLALLLL', 'LLLLALLLL'],
  letter: ['WWWWWWWWW', 'WAWWWWWAW', 'WWAWWWAWW', 'WWWABAWWW', 'WWWWWWWWW', 'WWWWWWWWW'],
  bike: ['...B..AA.', '...B...A.', '...AAAAA.', '..A.A.A..', '.KK..A.KK', 'K..K..K..', 'K..K..K..', '.KK....KK'],
  // Manger
  burger: ['..LLLLL..', '.LLWLWLL.', 'LLLLLLLLL', 'GGGGGGGGG', 'DDDDDDDDD', 'YYYYYYYYY', 'LLLLLLLLL', '.LLLLLLL.'],
  bottle: ['...AA....', '...WW....', '...WW....', '..BBBB...', '.BBBBBB..', '.AAAAAA..', '.AWWWWA..', '.AAAAAA..', '.BBBBBB..'],
  can: ['.SSSSS...', 'AAAAAAA..', 'AAWWWAA..', 'AWAAAWA..', 'AAWWWAA..', 'AAAAAAA..', 'BBBBBBB..', '.SSSSS...'],
  mug: ['.WWWWW...', 'WWWWWWW..', 'YYYYYYYYY', 'YYYYYYY.Y', 'YYYYYYY.Y', 'YYYYYYYYY', 'YYYYYYY..', 'AAAAAAA..'],
  yogurt: ['...S.....', '..S......', '.WWWWWWW.', 'AAAAAAAAA', '.AAWWWAA.', '.AWBBBWA.', '.AAWWWAA.', '..AAAAA..'],
  cheese: ['.......YY', '.....YYYY', '...YYYLYY', '.YYYYYYYY', 'YYLYYYYLY', 'YYYYYYYYY', 'AAAAAAAAA'],
  chocolate: ['DDKDDKDD.', 'DDKDDKDD.', 'KKKKKKKK.', 'DDKDDKDD.', 'AAAAAAAAA', 'ABBBBBBBA', 'ABBBBBBBA', 'AAAAAAAAA'],
  wheat: ['....Y....', '..Y.Y.Y..', '..YYYYY..', '...YYY...', '..YYYYY..', '...YYY...', '.G..G..G.', '..GGGGG..', '....G....'],
  chef: ['..WWWWW..', '.WWWWWWW.', 'WWWWWWWWW', '.WWWWWWW.', '..WWWWW..', '..AAAAA..', '..WWWWW..'],
  // Acheter
  cart: ['A........', 'AA.......', '.AAAAAAAA', '.ABABABAA', '.ABABABA.', '.AAAAAAA.', '..A......', '..AAAAAA.', '..K....K.'],
  bag: ['...K.K...', '..K...K..', '.AAAAAAA.', '.AAAAAAA.', '.ABBBBBA.', '.AAAAAAA.', '.AAAAAAA.', '.AAAAAAA.'],
  ball: ['..AAAAA..', '.AWAAAWA.', 'AAAWAWAAA', 'AAAAWAAAA', 'BBBBWBBBB', 'AAAWAWAAA', '.AWAAAWA.', '..AAAAA..'],
  shirt: ['.AA...AA.', 'AAAABAAAA', 'AAAAAAAAA', 'A.AAAAA.A', '..ABBBA..', '..AAAAA..', '..AAAAA..', '..AAAAA..'],
  hanger: ['....SS...', '......S..', '.....S...', '....S....', '...SSS...', '.SS...SS.', 'AAAAAAAAA', '.AAAAAAA.'],
  perfume: ['...KK....', '...KK....', '..YYYY...', '.AAAAAA..', 'AACCCCAA.', 'ACCBBCCA.', 'ACCCCCCA.', 'AAAAAAAA.'],
  lipstick: ['....RR...', '...RRR...', '...RRR...', '...RRR...', '..YYYYY..', '..YYYYY..', '..AAAAA..', '..AAAAA..', '..AAAAA..'],
  diamond: ['.CCCCCCC.', 'CCWCCCWCC', 'CWCCCCCWC', '.CCWCWCC.', '..CCWCC..', '...CCC...', '....A....'],
  hammer: ['.SSSSSS..', 'SSSSSSSS.', '.SS.LSSS.', '....L....', '....L....', '....A....', '....A....', '....A....'],
  sofa: ['.AAAAAAA.', '.AAAAAAA.', 'AABBBBBAA', 'AABBBBBAA', 'AAAAAAAAA', 'AAAAAAAAA', '.K.....K.'],
  lamp: ['...AAA...', '..AAAAA..', '.AAAAAAA.', '...YYY...', '....K....', '....K....', '....K....', '..BBBBB..'],
  // Communiquer
  phone: ['.KKKKKK..', '.KAAAAK..', '.KAWWAK..', '.KABBAK..', '.KAWWAK..', '.KAAAAK..', '.KKKKKK..', '.KKSSKK..', '.KKKKKK..'],
  waves: ['AAAAAAAAA', 'A.......A', '..AAAAA..', '..A...A..', '....B....', '...BBB...', '....B....'],
  box: ['.........', '.S.....S.', '.S.....S.', '.S.....S.', 'AAAAAAAAA', 'AYGAAAAWA', 'AAAAAAAAA', '.K.....K.'],
  bubble: ['.AAAAAAA.', 'AAAAAAAAA', 'AAWAWAWAA', 'AAAAAAAAA', '.AAAAAAA.', '..AAA....', '..AA.....', '..A......'],
  // Compter
  coin: ['..YYYYY..', '.YYYYYYY.', 'YYYAAAYYY', 'YYAAYYYYY', 'YYYAAAYYY', 'YYYYYAAYY', 'YYYAAAYYY', '.YYYYYYY.', '..YYYYY..'],
  card: ['AAAAAAAAA', 'AAAAAAAAA', 'KKKKKKKKK', 'AAAAAAAAA', 'AYYAAABBA', 'AYYAAABBA', 'AAAAAAAAA'],
  umbrella: ['....K....', '..AAAAA..', '.AABBBAA.', 'AABBBBBAA', 'A.A.K.A.A', '....K....', '....K....', '..K.K....', '...KK....'],
  piggy: ['..Y......', '.PPPPPP..', 'PPPPPPPP.', 'PPPPPPKPP', 'PPPPPPPPP', '.PPPPPPP.', '.P.P.P.P.', '.A.A.A.A.'],
  shield: ['AAAAAAAAA', 'AWWWWBBBA', 'AWWWWBBBA', 'AWWWWBBBA', 'ABBBBWWWA', '.ABBBWWA.', '..ABBWA..', '...AAA...'],
  chart: ['.......A.', '......AAA', '....B..A.', '..B.B..A.', '..B.B.AA.', 'A.B.B.AA.', 'A.B.B.AA.', 'KKKKKKKKK'],
  safe: ['KKKKKKKKK', 'KAAAAAAAK', 'KAAASAAAK', 'KAASBSAAK', 'KAAASAAAK', 'KAAAAAAAK', 'KKKKKKKKK', '.K.....K.'],
  scales: ['....Y....', 'YYYYYYYYY', 'Y...Y...Y', 'A...Y...A', 'AA..Y..AA', '....Y....', '....Y....', '..BBBBB..'],
  // Soigner
  cross: ['...AAA...', '...AAA...', 'AAAAAAAAA', 'AAAABAAAA', 'AAAAAAAAA', '...AAA...', '...AAA...'],
  pill: ['......AAA', '.....AAAA', '....AAAAA', '...WAAAA.', '..WWWAA..', '.WWWWW...', 'WWWWW....', '.WWW.....'],
  flask: ['...SSS...', '...CCC...', '...CCC...', '..CCCCC..', '..AABAA..', '.AAAAAAA.', 'AABAAAABA', 'AAAAAAAAA'],
  glasses: ['K.......K', 'K.......K', 'AAAAKAAAA', 'ACCAKACCA', 'ACCA.ACCA', 'AAAA.AAAA'],
  heart: ['.AAA.AAA.', 'AAWAAAAAA', 'AWAAAAAAA', 'AAAAAAAAA', '.AAAAAAA.', '..AAAAA..', '...AAA...', '....A....'],
  dna: ['A.......B', '.AWWWWWB.', '..AWWWB..', '...ABA...', '..BWWWA..', '.BWWWWWA.', 'B.......A', '.BWWWWWA.'],
  // Produire
  bolt: ['....AAAA.', '...AAAA..', '..AAAA...', '.AAAAAAA.', '....AAA..', '...AAA...', '..AAA....', '.AA......'],
  drop: ['....A....', '...AAA...', '..AAAAA..', '..AAAAA..', '.AAWAAAA.', '.AWAAAAA.', '.AAAAAAA.', '..BBBBB..'],
  leaf: ['......AAA', '...AAAAAA', '..AAAAWAA', '.AAAAWAAA', '.AAAWAAA.', '.AAWAAA..', '..WAAA...', '.B.......'],
  sun: ['....A....', '.A..A..A.', '..AAAAA..', '..ABBBA..', 'AAABBBAAA', '..ABBBA..', '..AAAAA..', '.A..A..A.', '....A....'],
  atom: ['..A...A..', '.A.AAA.A.', '.AA...AA.', '.A.BBB.A.', 'A..BBB..A', '.A.BBB.A.', '.AA...AA.', '.A.AAA.A.', '..A...A..'],
  flame: ['....A....', '...AA....', '..AAAA.A.', '.AAAAAAA.', '.AABAAAA.', '.ABBBAAA.', '.ABYBBAA.', '..BYBBA..'],
  gear: ['...AAA...', '.AAAAAAA.', '.AAAAAAA.', 'AAABBBAAA', 'AAAB.BAAA', 'AAABBBAAA', '.AAAAAAA.', '.AAAAAAA.', '...AAA...'],
  arm: ['.....AA..', '....AAA..', '...AA.A..', '..AA..S..', '..AA.S.S.', '..AAA....', '.BBBBB...', 'BBBBBBB..'],
  pan: ['.........', '..WWWWW..', '.AAAAAAA.', '.AAAAAAAK', '.AAAAAAA.', '..OYOYO..', '..RORRO..'],
  washer: ['AAAAAAAAA', 'AYAAAABBA', 'AAAAAAAAA', 'AAACCCAAA', 'AACCWCCAA', 'AACCCCCAA', 'AAACCCAAA', 'AAAAAAAAA'],
  steel: ['AAAAAAAAA', 'AAAAAAAAA', '...SSS...', '...SSS...', '...SSS...', '...SSS...', 'AAAAAAAAA', 'AAAAAAAAA'],
  // Programmer
  code: ['...A.B...', '..AA.BB..', '.AA...BB.', 'AA.....BB', '.AA...BB.', '..AA.BB..', '...A.B...'],
  cloud: ['...AAA...', '..AAAAA..', '.AAAAAAAA', 'AAAAAAAAA', 'AAAAAAAAA', '.........', '..B.B.B..', '..B.B.B..'],
  chip: ['..Y.Y.Y..', '.KKKKKKK.', 'YKAAAAAKY', '.KABBBAK.', 'YKABBBAKY', '.KAAAAAK.', 'YKKKKKKKY', '..Y.Y.Y..'],
  lens: ['..AAAA...', '.ACCCCA..', 'ACWCCCCA.', 'ACCCCCCA.', 'ACCCCCCA.', '.ACCCCA..', '..AAAABB.', '......BBB', '.......BB'],
  windows: ['RRRR.GGGG', 'RRRR.GGGG', 'RRRR.GGGG', '.........', 'AAAA.YYYY', 'AAAA.YYYY', 'AAAA.YYYY'],
  robot: ['....B....', '....K....', '.AAAAAAA.', 'AACCACCAA', 'AACCACCAA', '.AAAAAAA.', '.AWWWWWA.', '..AAAAA..'],
  cube: ['...AAA...', '.AAAAAAA.', 'BAAAAAAAW', 'BBBAAAWWW', 'BBBBAWWWW', 'BBBBAWWWW', '.BBBAWWW.', '...BAW...'],
  shieldlock: ['.AAAAAAA.', 'AAAAAAAAA', 'AAAWWWAAA', 'AAAW.WAAA', 'AAYYYYYAA', 'AAYYKYYAA', '.AYYYYYA.', '..AAAAA..'],
  network: ['AA.....BB', 'AA.....BB', '..S...S..', '...WWW...', '...WWW...', '..S...S..', 'BB.....AA', 'BB.....AA'],
  // Divertir
  gamepad: ['.AAAAAAA.', 'AABAAAYAA', 'ABBBARAGA', 'AABAAACAA', 'AAAAAAAAA', 'AAA...AAA', 'AA.....AA'],
  tv: ['.S.....S.', '..S...S..', 'KKKKKKKKK', 'KAAABBBWK', 'KAAABBBWK', 'KAAABBBWK', 'KKKKKKKKK', '..K...K..'],
  play: ['AAAAAAAAA', 'AAAWAAAAA', 'AAAWWAAAA', 'AAAWWWAAA', 'AAAWWAAAA', 'AAAWAAAAA', 'AAAAAAAAA'],
  note: ['...AAAAAA', '...AAAAAA', '...A....A', '...A....A', '...A....A', '.BBA..BBA', 'BBBB.BBBB', '.BB...BB.'],
  book: ['.AAA.AAA.', 'AWWWAWWWA', 'AWKWAWKWA', 'AWWWAWWWA', 'AWKWAWKWA', 'AWWWAWWWA', 'AAAAAAAAA', '....B....'],
  mic: ['...AAA...', '..AWAAA..', '..AWAAA..', '..AAAAA..', '.K.AAA.K.', '.K.....K.', '..KKKKK..', '....K....', '..BBBBB..'],
  paper: ['WWWWWWWWW', 'WAAAAAAAW', 'WWWWWWWWW', 'WKKKWBBBW', 'WWWWWBBBW', 'WKKKWBBBW', 'WWWWWWWWW'],
  star: ['....A....', '....A....', '...AAA...', 'AAAABAAAA', '.AAAAAAA.', '..AAAAA..', '.AAA.AAA.', '.A.....A.'],
  mask: ['AAAAAAAAA', 'AWWAAAWWA', 'AWKAAAKWA', 'AAAAAAAAA', '.ARAAARA.', '.AARRRAA.', '..AAAAA..', '...AAA...'],
  // Apprendre, servir, bâtir
  cap: ['....A....', '..AAAAA..', 'AAAAAAAAA', '..AAAAA.Y', '..AAAAA.Y', '..BBBBB.Y', '........Y'],
  pencil: ['......RR.', '.....YRRR', '....YYYR.', '...YYYY..', '..YYYY...', '.LYYY....', 'KLLY.....', 'KKL......'],
  globe: ['..AAAAA..', '.AGGAAAA.', 'AGGGGAGAA', 'AAGGAAGGA', 'AAAGAAGGA', 'AAAGGAAAA', '.AAAAAAA.', '..AAAAA..', '...BBB...'],
  badge: ['....Y....', '..AAAAA..', 'AAAAAAAAA', 'AAAWWWAAA', 'AAWWYWWAA', 'AAAWWWAAA', '.AAAAAAA.', '...BBB...'],
  siren: ['....A....', '..AAAAA..', '..AWAAA..', '..AWAAA..', '..AAAAA..', '.KKKKKKK.', 'KKKKKKKKK'],
  crane: ['YYYYYYYYY', 'S..Y.....', 'S..Y.....', 'S.YYY....', 'AA.Y.....', 'AA.Y.....', '..YYY....', '.BBBBB...'],
  helmet: ['...AAA...', '..AABAA..', '.AAABAAA.', '.AAABAAA.', 'AAAABAAAA', 'AAAAAAAAA', '.........'],
  house: ['....A....', '...AAA...', '..AAAAA..', '.AAAAAAA.', 'AAAAAAAAA', '.WWCWCWW.', '.WWWBWWW.', '.WWWBWWW.'],
  key: ['.YYY.....', 'YYYYY....', 'YY.YYYYYY', 'YY.YYYYYY', 'YYYYY.Y.Y', '.YYY..Y.Y', '.AAA.....'],
} as const satisfies Record<string, readonly string[]>;
export type PropId = keyof typeof PROPS;

const UNIT = 0.5;
/** L'objet, posé sur un toit : son bas à `y`, son milieu à `x`. */
export function propAt(id: PropId, { accent, second }: Paint, [x, y, z]: readonly [number, number, number]): Prim[] {
  const rows: readonly string[] = PROPS[id];
  const width = Math.max(...rows.map((row) => row.length));
  const left = x - Math.floor(width / 2) * UNIT;
  return rows.flatMap((row, j) => {
    const prims: Prim[] = [];
    for (let i = 0; i < row.length;) {
      let end = i + 1;
      while (end < row.length && row[end] === row[i]) end++;
      const letter = row[i];
      const color = letter === 'A' ? accent : letter === 'B' ? second : FIXED[letter];
      if (letter !== '.') prims.push(box(left + ((i + end) / 2 - 0.5) * UNIT, y + (rows.length - 1 - j) * UNIT, z, (end - i) * UNIT, UNIT, 0.75, color, letter === 'C' ? { glow: 'window' } : {}));
      i = end;
    }
    return prims;
  });
}
export const propHeight = (id: PropId): number => PROPS[id].length * UNIT;
