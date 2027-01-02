import type { CvContent, CvLayout } from '../shared/cv/model';
import { parseCv, type CvLine } from '../shared/cv/parse';
import type { Language } from '../shared/i18n';

/** CV fictif : chaque type de remarque utile à montrer y figure. */
export const DEMO_CV: Readonly<Record<Language, CvContent>> = {
  fr: {
    fileName: 'CV-camille-exemple.pdf', pages: 1, columns: true, layout: null,
    text: [
      'Camille Exemple', 'Data analyst', 'À la recherche d’un stage de 6 mois à partir de mars',
      'Contact', 'camille@example.org', '06 00 00 00 00', '69003 Lyon', '24 ans, permis B',
      'Compétences', 'Python, SQL, pandas', 'Power BI, Excel', 'Git, Docker',
      'Langues', 'Français : langue maternelle', 'Anglais : courant (C1)', 'Espagnol : notions',
      'Expériences', 'Stage data analyst, Verdanta, avril à août 2026', 'Création de tableaux de bord pour les équipes de production',
      'Nettoyage et contrôle des données issues des capteurs', 'Présentation des résultats aux responsables de site',
      'Développeuse web, association Les Ateliers du Quai', 'Refonte du site et formation des bénévoles à sa mise à jour',
      'Vente en boulangerie, été 2024', 'Accueil des clients et tenue de la caisse',
      'Formation', 'Master 2 informatique, Université fictive de Lyon, 2025 - 2027', 'Licence informatique, Université fictive de Lyon, 2022 - 2025',
      'Projets', 'Prévision de la consommation électrique d’un immeuble', 'Application de partage de recettes entre voisins',
      'Centres d’intérêt', 'Personne dynamique et motivée, je pratique l’escalade et la photographie',
    ].join('\n'),
  },
  en: {
    fileName: 'CV-camille-example.pdf', pages: 1, columns: true, layout: null,
    text: [
      'Camille Example', 'Data analyst', 'Looking for a 6-month internship starting in March',
      'Contact', 'camille@example.org', '+33 6 00 00 00 00', '69003 Lyon', '24 years old, driving licence',
      'Skills', 'Python, SQL, pandas', 'Power BI, Excel', 'Git, Docker',
      'Languages', 'French: native', 'English: fluent (C1)', 'Spanish: basics',
      'Experience', 'Data analyst intern, Verdanta, April to August 2026', 'Built dashboards for the production teams',
      'Cleaned and checked the data coming from sensors', 'Presented the results to site managers',
      'Web developer, Les Ateliers du Quai charity', 'Redesigned the website and trained volunteers to update it',
      'Bakery sales assistant, summer 2024', 'Welcomed customers and handled the till',
      'Education', 'Master’s in computer science, Fictional University of Lyon, 2025 - 2027', 'Bachelor’s in computer science, Fictional University of Lyon, 2022 - 2025',
      'Projects', 'Forecasting the electricity use of a building', 'Recipe sharing app for neighbours',
      'Interests', 'Motivated, detail-oriented person, I enjoy climbing and photography',
    ].join('\n'),
  },
};

const escapeXml = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const [WIDTH, HEIGHT] = [595, 842];

interface Drawn {
  text: string;
  x: number;
  y: number;
  size: number;
  bold: boolean;
}

/** La page de ce CV, dessinée : deux colonnes, comme le disent les remarques. */
function drawn(lang: Language): { lines: Drawn[]; columnStart: number } {
  const lines = parseCv(DEMO_CV[lang]);
  const columnStart = lines.findIndex((line) => line.section === 'experience');
  const column = (x: number, part: readonly CvLine[]): Drawn[] => {
    let y = 122;
    return part.map(({ text, heading }) => {
      y += heading ? 30 : 17;
      return { text, x, y, size: heading ? 13 : 9.5, bold: heading };
    });
  };
  const head = [{ y: 52, size: 26, bold: true }, { y: 76, size: 15, bold: false }, { y: 96, size: 9.5, bold: false }];
  return {
    columnStart,
    lines: [...head.map((style, i) => ({ ...style, text: lines[i].text, x: 28 })), ...column(28, lines.slice(3, columnStart)), ...column(212, lines.slice(columnStart))],
  };
}

export function demoPreview(lang: Language): string {
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="1190" height="1684" font-family="Arial, sans-serif" fill="#27272a">`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="#fff"/><rect y="118" width="188" height="724" fill="#eef2f7"/>`,
    ...drawn(lang).lines.map(({ text, x, y, size, bold }) => `<text x="${x}" y="${y}" font-size="${size}"${bold ? ' font-weight="700" fill="#1e3a5f"' : ''}>${escapeXml(text)}</text>`), '</svg>',
  ].join('');
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

export function demoLayout(lang: Language): CvLayout {
  const { lines, columnStart } = drawn(lang);
  return {
    pages: [{ width: WIDTH, height: HEIGHT, dark: false, image: 0, fill: 0.75 }], columnStart,
    boxes: lines.map(({ text, x, y, size, bold }) => [0, x / WIDTH, (y - size * 0.85) / HEIGHT, (text.length * size * (bold ? 0.54 : 0.47)) / WIDTH, (size * 1.15) / HEIGHT]),
    measured: true, hidden: [], faint: [], grid: [], smallText: false, tightMargins: false, headerContact: false,
  };
}
