import { z } from 'zod';

export const MAX_CV_CHARS = 50_000;
export const MAX_CV_PAGES = 10;
export const MAX_CVS = 10;
/** Images des pages d'un CV, environ 1 Mo : tous les CV tiennent dans une sauvegarde à restaurer (20 Mo). */
export const MAX_PREVIEW_CHARS = 1_400_000;

const MAX_LINES = 5000;
const share = z.number().min(0).max(1);
const lineList = z.array(z.number().int().min(0).max(MAX_LINES)).max(MAX_LINES);

/** Page d'une ligne (à partir de 0), puis x, y, largeur et hauteur en part de la page, depuis le haut. */
const boxSchema = z.tuple([z.number().int().min(0).max(MAX_CV_PAGES), ...[1, 2, 3, 4].map(() => z.number().min(-10).max(10))] as [z.ZodNumber, z.ZodNumber, z.ZodNumber, z.ZodNumber, z.ZodNumber]);
export type CvBox = z.infer<typeof boxSchema>;

/** Ce que le texte seul ne dit pas, mesuré à l'import : le fichier n'est pas gardé. Les lignes sont celles de `text`. */
export const cvLayoutSchema = z.object({
  pages: z.array(z.object({
    /** En points. */
    width: z.number().positive().max(20_000),
    height: z.number().positive().max(20_000),
    dark: z.boolean(),
    /** Part de la page couverte par des images sans texte par-dessus. */
    image: share,
    /** Hauteur occupée par le texte, depuis le haut. */
    fill: share,
  })).max(MAX_CV_PAGES),
  /** Vide pour un document Word. */
  boxes: z.array(boxSchema).max(MAX_LINES),
  /** Chaque texte a été regardé sur sa page dessinée, ou dans le document Word. Sinon, rien ne dit qu'aucun n'est caché. */
  measured: z.boolean().default(false),
  /** Lignes lues par une machine, mais invisibles. */
  hidden: lineList,
  /** Lignes trop pâles. */
  faint: lineList,
  /** Lignes dont le contenu est réparti en colonnes, dans une page qui n'en a pas. */
  grid: lineList,
  /** Première ligne de la deuxième colonne de la page 1. */
  columnStart: z.number().int().min(0).max(MAX_LINES).nullable(),
  smallText: z.boolean(),
  tightMargins: z.boolean(),
  /** E-mail ou téléphone écrit dans l'en-tête ou le pied de page d'un document Word. */
  headerContact: z.boolean(),
});
export type CvLayout = z.infer<typeof cvLayoutSchema>;

/** Ce que R-Tracker lit dans un CV. */
export const cvContentSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  /** null : un document Word n'a pas de nombre de pages fiable. */
  pages: z.number().int().min(1).max(MAX_CV_PAGES).nullable(),
  /** Mise en page en colonnes ou en tableau. */
  columns: z.boolean(),
  text: z.string().trim().min(1).max(MAX_CV_CHARS),
  /** null : importé avant ces mesures. */
  layout: cvLayoutSchema.nullable().default(null),
});
export type CvContent = z.infer<typeof cvContentSchema>;

/** Une image par page, affichée dans une balise <img>, où un SVG n'exécute rien. Vide pour un document Word. */
const previewSchema = z.array(z.string().max(MAX_PREVIEW_CHARS).regex(/^data:image\/(?:webp|jpeg|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/))
  .max(MAX_CV_PAGES)
  .refine((pages) => pages.reduce((sum, page) => sum + page.length, 0) <= MAX_PREVIEW_CHARS, 'Aperçu trop volumineux');

/** Ce que R-Tracker garde d'un CV : son texte et l'image de ses pages, jamais le fichier. */
export const cvInputSchema = cvContentSchema.extend({ preview: previewSchema });
export type CvInput = z.infer<typeof cvInputSchema>;

/** L'aperçu se demande à part : la liste reste légère. */
export interface StoredCv extends CvContent {
  id: string;
  importedAt: string;
  /** Remarques que la personne ne veut plus voir. */
  dismissed: string[];
}

const dismissedSchema = z.array(z.string().min(1).max(40)).max(60);
export const cvPatchSchema = z.object({ dismissed: dismissedSchema });

export const backupCvSchema = cvInputSchema.extend({
  id: z.string().min(1).max(100),
  dismissed: dismissedSchema.default([]),
  importedAt: z.string().max(40).refine((value) => !Number.isNaN(Date.parse(value)), 'Date invalide'),
});
export type BackupCv = z.infer<typeof backupCvSchema>;

/** En dessous, le document est une image, ou n'est pas un CV. */
const MIN_WORDS = 20;

export const countWords = (text: string): number => text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;

/** Un scan n'a pas de texte ; une police sans correspondance donne des caractères sans sens. */
export function isReadable(text: string): boolean {
  const unknown = text.match(/[\uE000-\uF8FF\uFFFD]/g)?.length ?? 0;
  return countWords(text) >= MIN_WORDS && unknown < text.length / 5;
}

/** Retire les icônes des polices à pictogrammes, les caractères invisibles et les lignes vides. */
export function cleanText(text: string): string {
  // Certains PDF écrivent « é » en deux caractères.
  return text.normalize('NFC')
    // « ﬁ » en une seule lettre : aucun mot ne serait reconnu.
    .replace(/[\uFB00-\uFB06]/g, (ligature) => ligature.normalize('NFKC'))
    // eslint-disable-next-line no-control-regex -- retirer les caractères de contrôle est le but même
    .replace(/[\uE000-\uF8FF\uFFFD\u200B-\u200D\uFEFF\u00AD]|[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => /[\p{L}\p{N}]/u.test(line))
    .join('\n');
}
