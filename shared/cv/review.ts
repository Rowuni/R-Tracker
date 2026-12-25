import { translator, type Language, type Text } from '../i18n';
import { searchedRoles, type SearchProfile } from '../profile';
import { normalizeText } from '../text';
import { hasEmail, hasPhone } from './contact';
import { hasDate, withoutDates } from './dates';
import { countWords, type CvContent } from './model';
import { contentOf, isIntro, parseCv, type CvLine, type CvSection } from './parse';
import { titleIndex } from './title';

export interface CvIssue {
  id: 'columns' | 'sections' | 'contact' | 'role' | 'dates' | 'figures' | 'personal' | 'cliches' | 'length';
  title: Text;
  advice: Text;
  /** Lignes concernées, à surligner. Vide si la remarque porte sur tout le CV. */
  lines: number[];
}

export interface CvReview {
  lines: CvLine[];
  words: number;
  issues: CvIssue[];
  strengths: Text[];
}

const indexes = (lines: readonly CvLine[], matches: (line: CvLine) => boolean): number[] =>
  lines.flatMap((line, index) => (matches(line) ? [index] : []));

const compact = (value: string): string => normalizeText(value).replace(/ /g, '');

/** « Développeuse back-end » contient « Développeur backend » : on compare le début des mots. */
function mentions(line: string, role: string): boolean {
  const all = normalizeText(role).split(' ');
  const words = all.filter((word) => word.length > 2 && !/^(?:des|les|the|and|pour|for)$/.test(word));
  if (words.length === 0) {
    // Un sigle, « RH » ou « UI/UX » : le mot entier, sinon il se trouverait partout.
    const present = new Set(normalizeText(line).split(' '));
    return all.every((word) => present.has(word));
  }
  const target = compact(line);
  return words.every((word) => target.includes(word.slice(0, Math.max(4, word.length - 3))));
}

const REQUIRED: readonly [CvSection, string][] = [
  ['experience', 'Expérience'],
  ['education', 'Formation'],
  ['skills', 'Compétences'],
];

const PERSONAL = /\b(?:date de naissance|nee? le|celibataire|situation familiale|date of birth|marital status|\d{2} years old|agee? de \d{2} ans)\b/;
/** Avec l'accent : sans lui, le prénom Marie serait signalé. */
const MARRIED = /(?<!\p{L})(?:mariée?|pacsée?)(?!\p{L})/iu;
/** Seul entre deux virgules : « 15 ans en cabinet » est une expérience. */
const AGE = /^(?:âge\s*:?\s*)?(?:1[6-9]|[2-6]\d) ans$/i;

const isPersonal = (text: string): boolean =>
  PERSONAL.test(normalizeText(text)) || MARRIED.test(text) || text.split(/[,;|·•()]|\s-\s/).some((part) => AGE.test(part.trim()));

/** « 2000 clients » : un nombre, bien qu'il ressemble à une année. */
const COUNTED = /(?<!\d)(?:19|20)\d{2}\s+(?!(?:dans|puis|depuis|sous|sans|vers|mois|mars|as|was)\b)\p{Ll}+[sx](?!\p{L})/u;
const hasFigure = (line: string): boolean => COUNTED.test(line) || /\d/.test(withoutDates(line));
const CLICHES = /\b(?:dynamique|motivee?|rigoureu(?:x|se)|serieu(?:x|se)|perfectionniste|esprit d equipe|force de proposition|team player|hard working|motivated|detail oriented|fast learner)\b/g;

const SHORT_WORDS = 100;
const LONG_PAGES = 2;
const LONG_WORDS = 1000;

function columnsIssue(cv: CvContent): CvIssue | null {
  if (!cv.columns) return null;
  return {
    id: 'columns', lines: [],
    title: { key: 'Mise en page en colonnes', args: [] },
    advice: { key: 'Certains logiciels de recrutement lisent la page de gauche à droite et mélangent les colonnes. Une seule colonne est plus sûre.', args: [] },
  };
}

function sectionsIssue(lines: readonly CvLine[], lang: Language): CvIssue | null {
  const missing = REQUIRED.filter(([section]) => !lines.some((line) => line.section === section));
  if (missing.length === 0) return null;
  return {
    id: 'sections', lines: [],
    title: missing.length === 1 ? { key: 'Une rubrique n’est pas reconnue', args: [] } : { key: '{0} rubriques ne sont pas reconnues', args: [missing.length] },
    advice: { key: 'Il manque : {0}. Si elles existent sous un autre titre, donnez-leur ce nom courant, seul sur sa ligne.', args: [missing.map(([, name]) => translator(lang)(name)).join(', ')] },
  };
}

function contactIssue({ text }: CvContent): CvIssue | null {
  const [email, phone] = [hasEmail(text), hasPhone(text)];
  if (email && phone) return null;
  return {
    id: 'contact', lines: [],
    title: email ? { key: 'Téléphone introuvable', args: [] } : phone ? { key: 'E-mail introuvable', args: [] } : { key: 'E-mail et téléphone introuvables', args: [] },
    advice: { key: 'Écrivez-les en toutes lettres dans la page : une machine ne lit ni une icône, ni une image, ni souvent l’en-tête d’un document Word.', args: [] },
  };
}

function roleIssue(lines: readonly CvLine[], profile: SearchProfile): CvIssue | null {
  const roles = searchedRoles(profile);
  if (roles.length === 0 || roles.some((role) => lines.some((line) => mentions(line.text, role)))) return null;
  const title = titleIndex(lines);
  return {
    id: 'role', lines: title === null ? [] : [title],
    title: { key: '« {0} » n’apparaît pas', args: [roles[0]] },
    advice: { key: 'C’est le métier de votre profil. Reprenez son intitulé dans le titre du CV, s’il correspond à ce que vous savez faire.', args: [] },
  };
}

function datesIssue(lines: readonly CvLine[]): CvIssue | null {
  const undated = (['experience', 'education'] as const).filter((section) => {
    const content = contentOf(lines, section);
    return content.length > 0 && !content.some(hasDate);
  });
  if (undated.length === 0) return null;
  return {
    id: 'dates', lines: indexes(lines, (line) => line.heading && undated.some((section) => section === line.section)),
    title: { key: 'Des dates manquent', args: [] },
    advice: { key: 'Aucune date n’est lue dans cette partie. Indiquez le mois et l’année de début et de fin, par exemple « 03/2025 - 08/2025 ».', args: [] },
  };
}

function figuresIssue(lines: readonly CvLine[]): CvIssue | null {
  const content = contentOf(lines, 'experience');
  if (content.length < 3 || content.some(hasFigure)) return null;
  return {
    id: 'figures', lines: indexes(lines, (line) => line.heading && line.section === 'experience'),
    title: { key: 'Aucun résultat chiffré', args: [] },
    advice: { key: 'Un chiffre rend une expérience concrète : taille de l’équipe, nombre de clients, temps gagné.', args: [] },
  };
}

function personalIssue(lines: readonly CvLine[]): CvIssue | null {
  const concerned = indexes(lines, (line) => (isIntro(line) || line.section === 'contact' || line.section === 'other') && isPersonal(line.text));
  if (concerned.length === 0) return null;
  return {
    id: 'personal', lines: concerned,
    title: { key: 'Informations personnelles à retirer', args: [] },
    advice: { key: 'L’âge et la situation familiale ne servent pas à évaluer une candidature, et peuvent la desservir.', args: [] },
  };
}

function clichesIssue(lines: readonly CvLine[]): CvIssue | null {
  const found = lines.map((line) => normalizeText(line.text).match(CLICHES) ?? []);
  if (new Set(found.flat()).size < 2) return null;
  return {
    id: 'cliches', lines: found.flatMap((words, index) => (words.length > 0 ? [index] : [])),
    title: { key: 'Qualités sans exemple', args: [] },
    advice: { key: 'Beaucoup de CV se disent « motivé » ou « rigoureux ». Une réalisation qui le montre est plus convaincante.', args: [] },
  };
}

function lengthIssue({ pages }: CvContent, words: number): CvIssue | null {
  if (words < SHORT_WORDS) {
    return {
      id: 'length', lines: [],
      title: { key: 'CV très court', args: [] },
      advice: { key: 'Seulement {0} mots sont lus. Détaillez vos missions et vos compétences, ou vérifiez qu’aucune partie n’est une image.', args: [words] },
    };
  }
  if (pages === null ? words <= LONG_WORDS : pages <= LONG_PAGES) return null;
  return {
    id: 'length', lines: [],
    title: { key: 'CV long', args: [] },
    advice: { key: 'Une page suffit en début de carrière, deux ensuite. Gardez ce qui sert au poste visé.', args: [] },
  };
}

/** Des règles simples, sans note : chaque remarque dit quoi changer. */
export function reviewCv(cv: CvContent, profile: SearchProfile, lang: Language = 'fr'): CvReview {
  const lines = parseCv(cv);
  const words = countWords(cv.text);
  const issues = [
    columnsIssue(cv), sectionsIssue(lines, lang), contactIssue(cv), roleIssue(lines, profile), datesIssue(lines),
    figuresIssue(lines), personalIssue(lines), clichesIssue(lines), lengthIssue(cv, words),
  ].filter((issue) => issue !== null);
  const fine = (id: CvIssue['id']) => !issues.some((issue) => issue.id === id);
  const strengths = [
    { key: 'Texte lisible par une machine', args: [] },
    fine('sections') && { key: 'Rubriques reconnues', args: [] },
    fine('contact') && { key: 'E-mail et téléphone trouvés', args: [] },
    fine('columns') && { key: 'Une seule colonne', args: [] },
    fine('length') && { key: 'Longueur adaptée', args: [] },
  ].filter((strength) => strength !== false);
  return { lines, words, issues, strengths };
}
