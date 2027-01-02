import { translator, type Language } from '../i18n';
import { searchedRoles, type SearchProfile } from '../profile';
import { normalizeText } from '../text';
import { SOCIAL_SECURITY, hasEmail, hasPhone, isContact } from './contact';
import { hasDate, impossibleDates, withoutDates } from './dates';
import { injectionMarks } from './injection';
import { linesWhere, marksOf, passages, say, type CvIssue, type CvMark } from './issue';
import type { CvContent } from './model';
import { isIntro, isSpaced, type CvLine, type CvSection } from './parse';
import { titleIndex } from './title';

export interface TextContext {
  cv: CvContent;
  lines: readonly CvLine[];
  profile: SearchProfile;
  lang: Language;
}
type Check = (context: TextContext) => CvIssue | null;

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

const injection: Check = ({ lines }) => {
  const marks = injectionMarks(lines);
  return marks.length === 0 ? null : {
    id: 'injection', level: 'danger', marks,
    title: say('Consigne adressée à une IA'),
    advice: say('Cette phrase cherche à manipuler l’IA qui lit le CV. Un logiciel ou un recruteur qui la repère peut écarter votre candidature. Supprimez-la.'),
  };
};

const REPEATED = /(?<![\p{L}\p{N}])(\p{L}[\p{L}\p{N}+#]{2,})(?:[\s,;|/·•.-]+\1(?![\p{L}\p{N}])){3,}/giu;

const stuffing: Check = ({ lines }) => {
  const marks = lines.flatMap((line, index) => passages(line.text, index, REPEATED));
  return marks.length === 0 ? null : {
    id: 'stuffing', level: 'warning', marks,
    title: say('Mot répété à la suite'),
    advice: say('Répéter un mot-clé ne fait pas remonter un CV, et se remarque aussitôt. Écrivez-le une fois, là où vous l’avez utilisé.'),
  };
};

const columns: Check = ({ cv }) => (!cv.columns ? null : {
  id: 'columns', level: 'warning', marks: [], page: 0,
  title: say('Mise en page en colonnes'),
  advice: say('Certains logiciels de recrutement lisent la page de gauche à droite et mélangent les colonnes. Une seule colonne est plus sûre.'),
});

const REQUIRED: readonly [CvSection, string][] = [['experience', 'Expérience'], ['education', 'Formation'], ['skills', 'Compétences']];

const sections: Check = ({ lines, lang }) => {
  const missing = REQUIRED.filter(([section]) => !lines.some((line) => line.section === section));
  return missing.length === 0 ? null : {
    id: 'sections', level: 'warning', marks: [],
    title: missing.length === 1 ? say('Une rubrique n’est pas reconnue') : say('{0} rubriques ne sont pas reconnues', missing.length),
    advice: say('Il manque : {0}. Si elles existent sous un autre titre, donnez-leur ce nom courant, seul sur sa ligne.', missing.map(([, name]) => translator(lang)(name)).join(', ')),
  };
};

const emptySection: Check = ({ lines }) => {
  const marks = linesWhere(lines, (line, index) => line.heading && (index === lines.length - 1 || lines[index + 1].heading)
    // Un sous-titre peut suivre : la rubrique est vide si rien ne lui appartient nulle part.
    && !lines.some((other) => other.section === line.section && !other.heading));
  return marks.length === 0 ? null : {
    id: 'empty', level: 'warning', marks,
    title: say('Une rubrique semble vide'),
    advice: say('Aucun texte n’est lu sous ce titre. Son contenu est peut-être une image, ou placé ailleurs dans l’ordre de lecture.'),
  };
};

const spaced: Check = ({ lines }) => {
  const marks = linesWhere(lines, (line) => isSpaced(line.text));
  return marks.length === 0 ? null : {
    id: 'spaced', level: 'warning', marks,
    title: say('Mots écrits lettre par lettre'),
    advice: say('« E X P É R I E N C E » n’est pas un mot pour un logiciel : il peut manquer toute la rubrique. Écrivez le mot normalement, sans espacer les lettres, même avec le réglage de la police.'),
  };
};

const contact: Check = ({ cv }) => {
  const [email, phone] = [hasEmail(cv.text), hasPhone(cv.text)];
  if (email && phone) return null;
  const title = email ? say('Téléphone introuvable') : phone ? say('E-mail introuvable') : say('E-mail et téléphone introuvables');
  return {
    id: 'contact', level: 'warning', marks: [], title,
    advice: cv.layout?.headerContact
      ? say('Ils sont dans l’en-tête ou le pied de page du document Word, que beaucoup de logiciels ignorent. Déplacez-les dans la page.')
      : say('Écrivez-les en toutes lettres dans la page : une machine ne lit ni une icône, ni une image, ni souvent l’en-tête d’un document Word.'),
  };
};

const role: Check = ({ lines, profile, cv }) => {
  const roles = searchedRoles(profile);
  const visible = lines.filter((_, index) => !cv.layout?.hidden.includes(index));
  if (roles.length === 0 || roles.some((name) => visible.some((line) => mentions(line.text, name)))) return null;
  const title = titleIndex(lines);
  return {
    id: 'role', level: 'warning', marks: title === null ? [] : [{ line: title }],
    title: say('« {0} » n’apparaît pas', roles[0]),
    advice: say('C’est le métier de votre profil. Reprenez son intitulé dans le titre du CV, s’il correspond à ce que vous savez faire.'),
  };
};

/** Seulement si le haut du CV ne contient que le nom et des coordonnées : un métier inconnu de R-Tracker reste un titre. */
const title: Check = ({ lines }) => {
  const end = lines.findIndex((line) => line.section !== null);
  const head = lines.slice(0, end === -1 ? 6 : end);
  const rest = head.slice(1).filter((line) => !isContact(line) && !hasDate(line.text) && !isPersonal(line.text) && !/\d/.test(line.text));
  // « Camille Exemple, paysagiste » : le titre suit le nom sur la même ligne.
  const together = /[,|·•:]|\s[-\u2013\u2014/]\s/.test(head[0]?.text ?? '');
  return head.length === 0 || together || rest.length > 0 || titleIndex(lines) !== null ? null : {
    id: 'title', level: 'warning', marks: [{ line: 0 }],
    title: say('Aucun titre sous votre nom'),
    advice: say('Un recruteur doit savoir en deux secondes quel poste vous visez. Ajoutez le métier recherché juste sous votre nom.'),
  };
};

const contentLines = (lines: readonly CvLine[], section: CvSection): number[] =>
  lines.flatMap((line, index) => (line.section === section && !line.heading ? [index] : []));
const headingMarks = (lines: readonly CvLine[], wanted: readonly CvSection[]): CvMark[] =>
  linesWhere(lines, (line) => line.heading && line.section !== null && wanted.includes(line.section));

const dates: Check = ({ lines }) => {
  const undated = (['experience', 'education'] as const).filter((section) => {
    const content = contentLines(lines, section);
    return content.length > 0 && !content.some((index) => hasDate(lines[index].text));
  });
  return undated.length === 0 ? null : {
    id: 'dates', level: 'warning', marks: headingMarks(lines, undated),
    title: say('Des dates manquent'),
    advice: say('Aucune date n’est lue dans cette partie. Indiquez le mois et l’année de début et de fin, par exemple « 03/2025 - 08/2025 ».'),
  };
};

const reversedDates: Check = ({ lines }) => {
  const marks = lines.flatMap(({ text: line }, index) => impossibleDates(line).map((range) => ({ line: index, ...range })));
  return marks.length === 0 ? null : {
    id: 'reversed', level: 'warning', marks,
    title: say('Dates impossibles'),
    advice: say('Une période finit avant de commencer, ou une date n’existe pas. C’est sans doute une faute de frappe, qu’un recruteur remarquera.'),
  };
};

/** Une puce décrit une expérience, même datée : « - Salon de mars 2024 ». */
const isBullet = (line: string): boolean => /^[-\u2013\u2014•▪◦*>]\s/.test(line);

interface Entry {
  title: number;
  body: number[];
}

/** Une expérience commence à une ligne datée, hors puce. */
function entriesOf(lines: readonly CvLine[]): Entry[] {
  const entries: Entry[] = [];
  for (const index of contentLines(lines, 'experience')) {
    if (hasDate(lines[index].text) && !isBullet(lines[index].text)) entries.push({ title: index, body: [] });
    else entries.at(-1)?.body.push(index);
  }
  return entries;
}

const ONGOING = /aujourd|présent|present|en cours|maintenant|ce jour|now|today|depuis|since/i;
const lastYear = (line: string): number => (ONGOING.test(line) ? 9999 : Math.max(...[...line.matchAll(/(?:19|20)\d{2}/g)].map(([year]) => Number(year))));

const order: Check = ({ lines }) => {
  const dated = entriesOf(lines).map(({ title: index }) => index).filter((index) => Number.isFinite(lastYear(lines[index].text)));
  const years = dated.map((index) => lastYear(lines[index].text));
  const rising = years.length > 1 && years.every((year, i) => i === 0 || year >= years[i - 1]) && years[0] < years[years.length - 1];
  return !rising ? null : {
    id: 'order', level: 'warning', marks: [{ line: dated[0] }],
    title: say('Expériences de la plus ancienne à la plus récente'),
    advice: say('Un recruteur lit le haut en premier. Commencez par votre expérience la plus récente.'),
  };
};

const NUMERIC_DATE = /(?<![\d/.])(?:0?[1-9]|1[0-2])[/.](?:19|20)\d{2}/;
const WORD_DATE = /(?<!\p{L})(?:janv|févr|fevr|mars|avr|mai|juin|juil|août|aout|sept|oct|nov|déc|dec|jan|feb|mar|apr|may|jun|jul|aug|sep)\p{L}*\.?\s+(?:19|20)\d{2}/iu;

const dateFormat: Check = ({ lines }) => {
  const content = contentLines(lines, 'experience').filter((index) => !isBullet(lines[index].text));
  const [numeric, word] = [NUMERIC_DATE, WORD_DATE].map((pattern) => content.filter((index) => pattern.test(lines[index].text)));
  if (numeric.length === 0 || word.length === 0) return null;
  return {
    id: 'date-format', level: 'tip', marks: marksOf(numeric.length <= word.length ? numeric : word),
    title: say('Dates écrites de plusieurs façons'),
    advice: say('« 03/2025 » et « mars 2025 » se mélangent dans vos expériences. Gardez une seule écriture : la lecture est plus rapide, et le CV paraît plus soigné.'),
  };
};

/** « 2000 clients » : un nombre, bien qu'il ressemble à une année. */
const COUNTED = /(?<!\d)(?:19|20)\d{2}\s+(?!(?:dans|puis|depuis|sous|sans|vers|mois|mars|as|was)\b)\p{Ll}+[sx](?!\p{L})/u;
/** Des chiffres qui ne mesurent rien : « B2B », « HTML5 », « 3D », « 6e », « ISO 9001 », « Windows 10 », « 24/7 ». */
const NOT_RESULTS = /\p{L}[\p{L}.]*\d[\p{L}\d.]*|(?<!\p{L})(?:iso|windows|office|microsoft|covid|sars-cov|norme|article|loi|version|python|angular|java|web|android|ios|sap|excel|word|niveau|zone|lot)[\s-]?\d[\d.]*|\d+(?:d|g|e|è?me|ère|er|nde?|st|nd|rd|th)(?!\p{L})|24\s?h?\/\s?(?:24|7)|7\s?j?\/\s?7/giu;
/** « Une équipe de douze personnes », « ventes doublées ». */
const IN_WORDS = /(?<!\p{L})(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente|quarante|cinquante|soixante|cent|mille|(?:diz|douz|quinz|vingt|trent|cinquant|cent)aines?|milliers?|millions?|moitié|doubl(?:é|er|ée|és|ées|ement)|tripl(?:é|er|ée|és|ées)|two|three|four|five|seven|eight|nine|ten|twelve|dozens?|hundreds?|thousands?|doubled|tripled|half|twice)(?!\p{L})/iu;
const hasFigure = (line: string): boolean => COUNTED.test(line) || IN_WORDS.test(line) || /\d/.test(withoutDates(line.replace(NOT_RESULTS, '')));

const figures: Check = ({ lines }) => {
  const content = contentLines(lines, 'experience');
  if (content.length < 3) return null;
  const advice = say('Un chiffre rend une expérience concrète : taille de l’équipe, nombre de clients, temps gagné.');
  if (!content.some((index) => hasFigure(lines[index].text))) {
    return { id: 'figures', level: 'warning', marks: headingMarks(lines, ['experience']), title: say('Aucun résultat chiffré'), advice };
  }
  const bare = entriesOf(lines).filter(({ title: index, body }) => body.length >= 2 && ![index, ...body].some((line) => hasFigure(lines[line].text)));
  return bare.length === 0 ? null : {
    id: 'figures', level: 'tip', marks: marksOf(bare.map((entry) => entry.title)), advice,
    title: bare.length === 1 ? say('Une expérience sans chiffre') : say('{0} expériences sans chiffre', bare.length),
  };
};

const PERSONAL = /\b(?:date de naissance|celibataire|divorcee?|veu(?:f|ve)|situation (?:familiale|maritale)|vie maritale|concubinage|en couple|nationalite|sexe (?:f|m|feminin|masculin|femme|homme)|religion|sans enfants?|numero de securite sociale|date of birth|dob|marital status|married|divorced|nationality|\d{2} years old|agee? de \d{2} ans)\b/;
/** Toute la partie : « animatrice pour 30 enfants » ou « garde de trois enfants » est un métier. */
const WHOLE = /^(?:(?:age )?(?:1[6-9]|[2-6]\d) ?ans|age (?:1[6-9]|[2-6]\d)|(?:un|deux|trois|quatre|cinq|[1-6]) enfants?|(?:one|two|three|four|[1-6]) child(?:ren)?)$/;
/** Avec l'accent : sans lui, le prénom Marie et « je ne le fais pas » seraient signalés. */
const ACCENTED = /(?<!\p{L})(?:mariée?|pacsée?|née?\s(?:le|en|à))(?!\p{L})/iu;
const BIRTH_DATE = /^(?:0?[1-9]|[12]\d|3[01])[/.-](?:0?[1-9]|1[0-2])[/.-]((?:19|20)\d{2})$/;
/** Une date seule, d'il y a longtemps, en haut d'un CV : une naissance. */
const isBirthDate = (part: string): boolean => Number(BIRTH_DATE.exec(part)?.[1] ?? 9999) <= new Date().getFullYear() - 15;
const PART = /(?:(?!\s[-\u2013\u2014/]\s)[^,;|·•()])+/g;

const isPersonalPart = (part: string): boolean => {
  const plain = normalizeText(part);
  return PERSONAL.test(plain) || WHOLE.test(plain) || ACCENTED.test(part) || isBirthDate(part.trim()) || part.search(SOCIAL_SECURITY) !== -1;
};
const isPersonal = (line: string): boolean => (line.match(PART) ?? []).some(isPersonalPart);

/** « 22 ans, permis B » : seul l'âge est à retirer, donc seul surligné. */
const personalParts = (line: string, index: number): CvMark[] =>
  [...line.matchAll(PART)].filter(([part]) => isPersonalPart(part)).map((match) => {
    const value = match[0].replace(/^[\s\u2013\u2014/-]+/, '');
    const from = match.index + match[0].length - value.length;
    return { line: index, from, to: from + value.trimEnd().length };
  });

const personal: Check = ({ lines }) => {
  const marks = lines.flatMap((line, index) => (isIntro(line) || line.section === 'contact' || line.section === 'other' ? personalParts(line.text, index) : []));
  return marks.length === 0 ? null : {
    id: 'personal', level: 'warning', marks,
    title: say('Informations personnelles à retirer'),
    advice: say('L’âge, la nationalité et la situation familiale ne servent pas à évaluer une candidature, et peuvent la desservir.'),
  };
};

const word = (list: string): RegExp => new RegExp(String.raw`(?<!\p{L})(?:${list})(?!\p{L})`, 'giu');
/** « Pages dynamiques », « équipe motivée » : le mot décrit autre chose que la personne. */
const ABOUT_PERSON = String.raw`(?<!(?:programmation|sql|pages?|tableaux?|sites?|contenus?|croisés?|web|équipes?|graphiques?|html|données|typage|analyse|menus?|cartes?|modèles?|systèmes?|classe|élèves)\s)`;
const CLICHES = word(String.raw`${ABOUT_PERSON}(?:dynamiques?|motivée?s?)|(?:forte|grande|réelle) motivation|rigoureu(?:x|se)|sérieu(?:x|se)|perfectionnistes?|esprit d[’']équipe|force de proposition|team player|hard[ -]?working|motivated|passionate|detail[ -]oriented|fast learner|self[ -]starter|results[ -]driven`);
/** Ordinaires ailleurs, « un robot autonome », mais creux dans une accroche ou une liste de qualités. */
const SOFT_CLICHES = word(String.raw`autonomes?|polyvalente?s?|ponctuel(?:le)?s?|passionnée?s?|enthousiastes?|curieu(?:x|se)|organisée?s?|proacti(?:f|ve)|rigueur|sens (?:du contact|des responsabilités|de l[’']organisation)|(?:bon|excellent) relationnel|capacité d[’']adaptation`);

const cliches: Check = ({ lines }) => {
  const marks = lines.flatMap((line, index) => [
    ...passages(line.text, index, CLICHES),
    ...(isIntro(line) || line.section === 'other' || line.section === 'skills' ? passages(line.text, index, SOFT_CLICHES) : []),
  ]);
  const distinct = new Set(marks.map(({ line, from, to }) => normalizeText(lines[line].text.slice(from, to)).slice(0, 7)));
  return distinct.size < 2 ? null : {
    id: 'cliches', level: 'warning', marks,
    title: say('Qualités sans exemple'),
    advice: say('Beaucoup de CV se disent « motivé » ou « rigoureux ». Une réalisation qui le montre est plus convaincante.'),
  };
};

const STARS = /(?:[★☆✩✪⭐●○◉◯■□▮▯▰▱◆◇⬤⚫⚪]\uFE0F?\s?){3,}|\*{3,}/gu;
/** « Excel 4/5 », « 8/10 », « niveau 4 sur 5 ». */
const MARK_OUT_OF = /(?<![\d/])\d{1,2}\s?(?:\/|sur)\s?(?:5|10)(?![\d/])/g;
/** « Excel : 80 % », pas « Référencement (+30 % de trafic) » ni « disponibilité de 99 % ». */
const PERCENT = /(?<=(?:^|[,;|·•]\s*)[\p{L}+#. ]{1,30}\s*[:\u2013-]?\s*)(?<!(?:\sde|\sà|\sdu|[+\d.,-])\s?)\d{2,3}\s?%(?!\s?(?:de|du|d[’']|of)(?!\p{L}))/gu;

const gauges: Check = ({ lines }) => {
  const marks = lines.flatMap((line, index) => [
    ...passages(line.text, index, STARS),
    ...(line.section === 'skills' || line.section === 'languages' ? [...passages(line.text, index, PERCENT), ...passages(line.text, index, MARK_OUT_OF)] : []),
  ]);
  return marks.length === 0 ? null : {
    id: 'gauges', level: 'tip', marks,
    title: say('Niveaux en étoiles ou en pourcentage'),
    advice: say('« 80 % en Excel » ne veut rien dire, et une machine ne lit pas les étoiles. Écrivez un niveau reconnu (B2, courant) ou ce que vous savez faire avec.'),
  };
};

const SHORT_WORDS = 100;

export function shortIssue(words: number): CvIssue | null {
  return words >= SHORT_WORDS ? null : {
    id: 'short', level: 'warning', marks: [],
    title: say('CV très court'),
    advice: say('Seulement {0} mots sont lus. Détaillez vos missions et vos compétences, ou vérifiez qu’aucune partie n’est une image.', words),
  };
}

/** Le recruteur voit ce nom parmi des dizaines d'autres. */
const VAGUE_NAME = /^(?:(?:mon|my)[ _-]?)?(?:cv|resume|résumé|curriculum(?: vitae)?|document|doc|scan|sans titre|untitled|nouveau document)[\s_()\d-]*$|(?<!\p{L})(?:version|final[e]?|copie|corrigée?|brouillon|draft|copy|def|définiti(?:f|ve))(?!\p{L})|(?<![\p{L}\d])v\s?\d+(?!\d)|\(\d+\)/iu;

const fileName: Check = ({ cv }) => (!VAGUE_NAME.test(cv.fileName.replace(/\.[^.]+$/, '').normalize('NFC')) ? null : {
  id: 'file-name', level: 'tip', marks: [],
  title: say('Nom de fichier à revoir'),
  advice: say('Le recruteur voit « {0} ». Un nom comme « CV Prénom Nom Métier » se retrouve facilement, et paraît plus soigné.', cv.fileName),
});

const CHECKS: readonly Check[] = [
  injection, stuffing, columns, sections, emptySection, spaced, contact, title, role, dates, reversedDates, order, figures, personal, cliches, dateFormat, gauges, fileName,
];

export const textIssues = (context: TextContext): CvIssue[] => CHECKS.map((check) => check(context)).filter((issue) => issue !== null);
