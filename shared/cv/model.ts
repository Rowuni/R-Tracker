import { z } from 'zod';

export const MAX_CV_CHARS = 50_000;
export const MAX_CV_PAGES = 10;

/** Ce que R-Tracker garde d'un CV : son texte, jamais le fichier. */
export const cvContentSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  /** null : un document Word n'a pas de nombre de pages fiable. */
  pages: z.number().int().min(1).max(MAX_CV_PAGES).nullable(),
  /** Mise en page en colonnes ou en tableau. */
  columns: z.boolean(),
  text: z.string().trim().min(1).max(MAX_CV_CHARS),
});
export type CvContent = z.infer<typeof cvContentSchema>;

export const storedCvSchema = cvContentSchema.extend({ importedAt: z.string().max(40) });
export type StoredCv = z.infer<typeof storedCvSchema>;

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
    // eslint-disable-next-line no-control-regex -- retirer les caractères de contrôle est le but même
    .replace(/[\uE000-\uF8FF\uFFFD\u200B-\u200D\uFEFF\u00AD]|[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => /[\p{L}\p{N}]/u.test(line))
    .join('\n');
}
