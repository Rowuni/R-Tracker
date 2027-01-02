import { MAX_CV_PAGES, type CvContent, type CvLayout } from './model';
import { marksOf, say, type CvIssue } from './issue';
import { hasDate } from './dates';
import { isPageNumber, type CvLine } from './parse';
import { hasJob } from './title';

/** Remarques sur la page : ce qu'un lecteur voit, et que le texte ne dit pas. */
type Check = (cv: CvContent, layout: CvLayout, lines: readonly CvLine[]) => CvIssue | null;

const hidden: Check = (_cv, layout) => (layout.hidden.length === 0 ? null : {
  id: 'hidden', level: 'danger', marks: marksOf(layout.hidden),
  title: say('Texte caché'),
  advice: say('Ce texte est invisible à l’œil, mais une machine le lit. Un recruteur qui le découvre y voit une tricherie, et peut écarter votre CV. Supprimez-le.'),
});

const faint: Check = (_cv, { faint: pale }) => (pale.length === 0 ? null : {
  id: 'faint', level: 'warning', marks: marksOf(pale),
  title: say('Texte trop pâle'),
  advice: say('Ces lignes se distinguent mal du fond, surtout une fois imprimées. Choisissez une couleur plus foncée.'),
});

const grid: Check = (_cv, layout) => (layout.grid.length === 0 ? null : {
  id: 'grid', level: 'tip', marks: marksOf(layout.grid),
  title: say('Une partie est en colonnes'),
  advice: say('Un logiciel la lit ligne par ligne, et peut coller des éléments sans rapport. Une liste simple, séparée par des virgules, est plus sûre.'),
});

const landscape: Check = (_cv, { pages }) => {
  const page = pages.findIndex(({ width, height }) => width > height);
  return page === -1 ? null : {
    id: 'landscape', level: 'warning', marks: [], page,
    title: say('CV en format paysage'),
    advice: say('Un CV se lit en hauteur : en largeur, il s’affiche en petit, s’imprime mal et surprend les recruteurs. Passez la page en portrait.'),
  };
};

/** Du format Lettre (1,29) au Legal (1,65), A4 compris (1,41). */
const [MIN_RATIO, MAX_RATIO] = [1.2, 1.7];

const format: Check = (_cv, { pages }) => {
  const page = pages.findIndex(({ width, height }) => height >= width && (height / width < MIN_RATIO || height / width > MAX_RATIO));
  return page === -1 ? null : {
    id: 'format', level: 'warning', marks: [], page,
    title: say('Format de page inhabituel'),
    advice: say('Cette page n’est pas au format A4 : elle s’imprime mal, et s’affiche en tout petit. Exportez votre CV en A4.'),
  };
};

const dark: Check = (_cv, { pages }) => {
  const page = pages.findIndex((p) => p.dark);
  return page === -1 ? null : {
    id: 'dark', level: 'warning', marks: [], page,
    title: say('Fond sombre'),
    advice: say('Beaucoup de recruteurs impriment les CV : un fond sombre devient illisible et vide la cartouche. Un texte foncé sur fond clair est plus sûr.'),
  };
};

const LARGE_IMAGE = 0.1;

const image: Check = (_cv, { pages }) => {
  const page = pages.findIndex((p) => p.image >= LARGE_IMAGE);
  return page === -1 ? null : {
    id: 'image', level: 'warning', marks: [], page,
    title: say('Une image occupe {0} % de la page {1}', Math.round(pages[page].image * 100), page + 1),
    advice: say('Une machine ne lit rien dans une image. Si elle contient du texte, réécrivez-le dans la page.'),
  };
};

const smallText: Check = (_cv, layout) => (!layout.smallText ? null : {
  id: 'small', level: 'warning', marks: [],
  title: say('Texte trop petit'),
  advice: say('Une grande partie du texte fait moins de 9 points. Visez 10 à 12 points, quitte à raccourcir.'),
});

const tightMargins: Check = (_cv, layout) => (!layout.tightMargins ? null : {
  id: 'margins', level: 'tip', marks: [],
  title: say('Marges trop étroites'),
  advice: say('Du texte touche presque le bord : une imprimante peut le couper. Gardez au moins 1 cm de marge.'),
});

const TWO_PAGES = say('Deux pages conviennent à un profil senior, rarement à un profil junior. Mettez l’essentiel sur la page 1 et le complément sur la page 2, sans phrase ni rubrique coupée entre les deux.');

const LONG_WORDS = 1000;

/** La longueur d'un document Word se juge aux mots : son nombre de pages n'est pas fiable. */
export function lengthIssue({ pages }: CvContent, words: number): CvIssue | null {
  if (pages === 2) return { id: 'two-pages', level: 'warning', marks: [], page: 1, title: say('CV sur deux pages'), advice: TWO_PAGES };
  if (pages === null ? words <= LONG_WORDS : pages <= 2) return null;
  return {
    id: 'length', level: 'warning', marks: [], ...(pages !== null && { page: 2 }),
    title: pages === null ? say('CV long') : say('CV long : {0} pages', Math.min(pages, MAX_CV_PAGES)),
    advice: say('Une page suffit en début de carrière, deux ensuite. Gardez ce qui sert au poste visé.'),
  };
}

const isBullet = (line: string): boolean => /^[-\u2013\u2014•▪◦*>]\s/.test(line);

const pageBreak: Check = ({ pages }, layout, lines) => {
  /** Numéro de page, ou nom répété en haut de chaque page. */
  const isFurniture = (index: number): boolean =>
    isPageNumber(lines[index].text) || lines.some((line, other) => line.text === lines[index].text && layout.boxes[other]?.[0] !== layout.boxes[index]?.[0]);
  const contentAt = (page: number): number[] => layout.boxes.flatMap((box, index) => (box[0] === page && !isFurniture(index) ? [index] : []));
  const cuts = Array.from({ length: (pages ?? 1) - 1 }, (_, i) => ({ before: contentAt(i).at(-1), line: contentAt(i + 1)[0] })).flatMap(({ before, line }) => {
    if (before === undefined || line === undefined || lines[line].heading || lines[line].section === null || lines[line].section !== lines[before].section) return [];
    const sentence = /^\p{Ll}/u.test(lines[line].text) && !/[.!?:;]$/.test(lines[before].text);
    // Une expérience datée, ou un métier, ouvre proprement la page.
    return [{ line, sentence, clean: !isBullet(lines[line].text) && !sentence && (hasDate(lines[line].text) || hasJob(lines[line].text)) }];
  });
  if (cuts.length === 0) return null;
  const first = cuts.find((cut) => cut.sentence) ?? cuts.find((cut) => !cut.clean) ?? cuts[0];
  const heading = lines.slice(0, first.line).findLast((line) => line.heading)?.text ?? '';
  const page = layout.boxes[first.line][0] + 1;
  return {
    id: 'page-break', level: cuts.every((cut) => cut.clean) ? 'tip' : 'warning', marks: marksOf([first.line, ...cuts.map((cut) => cut.line).filter((line) => line !== first.line)]),
    title: first.sentence ? say('Une phrase est coupée entre les pages {0} et {1}', page - 1, page)
      : first.clean ? say('« {0} » continue sur la page {1}', heading, page) : say('La page {0} commence au milieu de « {1} »', page, heading),
    advice: first.clean
      ? say('La coupure tombe entre deux expériences, c’est bien. Encore mieux : faire commencer la page par une nouvelle rubrique.')
      : say('Le lecteur perd le fil en tournant la page. Faites commencer chaque page par une rubrique ou, au moins, par une nouvelle expérience.'),
  };
};

const ALMOST_EMPTY = 0.3;

const lastPage: Check = ({ pages }, layout) => {
  const last = layout.pages.at(-1);
  if (pages === null || pages < 2 || !last || last.fill >= ALMOST_EMPTY || last.image >= LARGE_IMAGE) return null;
  return {
    id: 'last-page', level: 'warning', marks: [], page: pages - 1,
    title: say('La page {0} est presque vide', pages),
    advice: say('Quelques lignes seules donnent une impression d’inachevé. Resserrez le texte pour gagner une page, ou répartissez mieux le contenu.'),
  };
};

const CHECKS: readonly Check[] = [hidden, landscape, format, dark, image, faint, smallText, pageBreak, lastPage, grid, tightMargins];

export const pageIssues = (cv: CvContent, lines: readonly CvLine[]): CvIssue[] =>
  cv.layout === null ? [] : CHECKS.map((check) => check(cv, cv.layout as CvLayout, lines)).filter((issue) => issue !== null);
