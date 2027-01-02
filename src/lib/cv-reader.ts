import type * as Pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pageText, type PageLine } from '@shared/cv/layout';
import { MAX_CV_CHARS, MAX_CV_PAGES, cleanText, isReadable, type CvBox, type CvInput } from '@shared/cv/model';
import { isPageNumber } from '@shared/cv/parse';
import { t } from '@/lib/i18n';
import { readDocx, type DocxResult } from './docx-reader';
import { lookAtPages, multiply, type PlacedItem } from './pdf-preview';

export class CvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CvError';
  }
}

type Layout = Omit<CvInput, 'fileName'>;

const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Au-delà, le fichier est considéré comme piégé ou hors de portée. */
const READ_TIMEOUT_MS = 30_000;

const unreadable = () => new CvError(t('Impossible de lire ce fichier : il est abîmé, ou ce n’est pas un vrai PDF ou document Word.'));
const tooLong = () => new CvError(t('Ce document est trop long pour un CV ({0} pages maximum).', MAX_CV_PAGES));

function withTimeout<T>(work: Promise<T>, stop: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(unreadable()), READ_TIMEOUT_MS);
  });
  return Promise.race([work, expired]).finally(() => {
    clearTimeout(timer);
    stop();
  });
}

interface Measured extends PageLine {
  page: number;
}

/** Largeur d'une feuille A4, en points : certains logiciels exportent des pages deux fois plus grandes. */
const A4_WIDTH = 595;
const SMALL_POINTS = 8.9;
const SMALL_SHARE = 0.4;
/** À cette taille, le texte n'est qu'un trait : il n'est là que pour une machine. */
const UNREADABLE_POINTS = 3;
/** Un demi-centimètre. */
const MIN_MARGIN = 14;
const MIN_EDGE_LINES = 3;

const indexesOf = (lines: readonly Measured[], matches: (line: Measured) => boolean): number[] => lines.flatMap((line, index) => (matches(line) ? [index] : []));
const rounded = (value: number): number => Math.round(value * 10_000) / 10_000;
const within = (value: number): number => Math.min(1, Math.max(0, value));

/** Sens dans lequel s'écrit l'essentiel du texte : [1, 0] vers la droite, [0, 1] vers le bas… */
function mainDirection(pieces: readonly { length: number; matrix: readonly number[] }[]): readonly [number, number] {
  const weights = new Map<string, number>();
  for (const { length, matrix: [a, b] } of pieces) {
    const key = Math.abs(a) >= Math.abs(b) ? `${Math.sign(a) || 1} 0` : `0 ${Math.sign(b)}`;
    weights.set(key, (weights.get(key) ?? 0) + length);
  }
  const [x, y] = ([...weights].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '1 0').split(' ').map(Number);
  return [x, y];
}

async function pagesOf(document: Pdfjs.PDFDocumentProxy, ops: typeof Pdfjs.OPS): Promise<Layout> {
  if (document.numPages > MAX_CV_PAGES) throw tooLong();
  const pages: { items: PlacedItem[]; width: number; height: number }[] = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number);
    const { width, height, transform } = page.getViewport({ scale: 1 });
    const { items } = await page.getTextContent();
    const turn = mainDirection(items.flatMap((item) => ('str' in item ? [{ length: item.str.length, matrix: multiply(transform, item.transform as number[]) }] : [])));
    pages.push({
      width, height,
      items: items.flatMap((item): PlacedItem[] => {
        if (!('str' in item)) return [];
        // Comme à l'écran : une page peut être enregistrée tournée, ou rognée.
        const [, , , , right, down] = multiply(transform, item.transform as number[]);
        // Un texte couché se lit dans son sens, pas dans celui de la page.
        const [x, y] = [right * turn[0] + down * turn[1], height - (down * turn[0] - right * turn[1])];
        return [{ text: item.str, x, y, width: item.width, height: Math.hypot(item.transform[2], item.transform[3]), transform: item.transform as number[] }];
      }),
    });
  }
  // Un scan est refusé ensuite : inutile de le dessiner.
  const readable = isReadable(pages.flatMap(({ items }) => items.map((item) => item.text)).join(' '));
  const looks = readable ? await lookAtPages(document, pages.map((page) => page.items), ops) : [];

  const lines: Measured[] = [];
  let columns = false;
  let columnStart: number | null = null;
  pages.forEach(({ items }, index) => {
    const page = pageText(items.map((item, i) => ({ ...item, tone: looks[index]?.tones[i] })));
    columns ||= page.columns;
    page.details.forEach((line, i) => {
      if (index === 0 && i === page.columnStart) columnStart = lines.length;
      const text = cleanText(line.text);
      if (text !== '') lines.push({ ...line, text, page: index });
    });
  });

  const points = ({ height, page }: Measured): number => (height * A4_WIDTH) / Math.min(pages[page].width, pages[page].height);
  for (const line of lines) if (points(line) < UNREADABLE_POINTS) line.tone = 'hidden';
  const chars = (list: readonly Measured[]): number => list.reduce((sum, line) => sum + line.text.length, 0);
  const visible = lines.filter((line) => line.tone !== 'hidden');
  const nearEdge = visible.filter(({ x, width, page }) => x < MIN_MARGIN || pages[page].width - x - width < MIN_MARGIN);
  const images = looks.map((look) => look.image);
  return {
    pages: document.numPages, columns, text: lines.map((line) => line.text).join('\n'),
    preview: images.every((image) => image !== null) ? images : [],
    layout: {
      pages: pages.map(({ width, height }, index) => {
        const lowest = Math.min(...visible.filter((line) => line.page === index && !isPageNumber(line.text)).map((line) => line.y));
        return { width, height, dark: looks[index]?.dark ?? false, image: looks[index]?.imageShare ?? 0, fill: within(1 - lowest / height) };
      }),
      boxes: lines.map(({ page, x, y, width, height }): CvBox => {
        const sheet = pages[page];
        return [page, ...[x / sheet.width, 1 - (y + height * 0.85) / sheet.height, width / sheet.width, (height * 1.15) / sheet.height].map(rounded)] as CvBox;
      }),
      measured: pages.every((_, index) => looks[index]?.measured ?? false),
      hidden: indexesOf(lines, (line) => line.tone === 'hidden'),
      faint: indexesOf(lines, (line) => line.tone === 'faint'),
      grid: indexesOf(lines, (line) => line.grid),
      columnStart,
      smallText: chars(visible.filter((line) => points(line) < SMALL_POINTS)) > SMALL_SHARE * chars(visible),
      tightMargins: nearEdge.length >= MIN_EDGE_LINES,
      headerContact: false,
    },
  };
}

export async function readPdf(pdfjs: typeof Pdfjs, data: ArrayBuffer): Promise<Layout> {
  const task = pdfjs.getDocument({ data: new Uint8Array(data), verbosity: 0 });
  try {
    return await withTimeout(task.promise.then((document) => pagesOf(document, pdfjs.OPS)), () => void task.destroy());
  } catch (error) {
    if (error instanceof CvError) throw error;
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new CvError(t('Ce PDF est protégé par un mot de passe : enregistrez-en une copie sans protection.'));
    }
    throw unreadable();
  }
}

/** Chargé seulement à l'import d'un CV : la bibliothèque pèse plus que le reste de l'interface. */
async function loadPdfjs(): Promise<typeof Pdfjs> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

function readDocxApart(data: ArrayBuffer): Promise<DocxResult> {
  // Hors d'un navigateur, la lecture se fait sur place.
  if (typeof Worker === 'undefined') return Promise.resolve(readDocx(data));
  const worker = new Worker(new URL('./docx.worker.ts', import.meta.url), { type: 'module' });
  const answer = new Promise<DocxResult>((resolve) => {
    worker.onmessage = (event: MessageEvent<DocxResult>) => resolve(event.data);
    worker.onerror = () => resolve(null);
    worker.postMessage(data);
  });
  return withTimeout(answer, () => worker.terminate());
}

async function readLayout(file: File, loadPdf: () => Promise<typeof Pdfjs>): Promise<Layout> {
  const extension = file.name.toLowerCase().split('.').pop();
  if (extension === 'doc' || extension === 'odt') throw new CvError(t('Enregistrez d’abord ce document en PDF ou en .docx.'));
  if (extension !== 'pdf' && extension !== 'docx') throw new CvError(t('Format non pris en charge : choisissez un PDF ou un document Word (.docx).'));
  if (file.size > MAX_FILE_BYTES) throw new CvError(t('Fichier trop volumineux (10 Mo maximum)'));
  const data = await file.arrayBuffer();
  if (extension === 'pdf') return readPdf(await loadPdf(), data);
  const document = await readDocxApart(data);
  if (document === null) throw unreadable();
  return { pages: null, preview: [], ...document };
}

/** Lit un CV sur l'ordinateur. Son texte et l'image de ses pages sont gardés, pas le fichier. */
export async function readCv(file: File, loadPdf = loadPdfjs): Promise<CvInput> {
  const layout = await readLayout(file, loadPdf);
  if (!isReadable(layout.text)) {
    throw new CvError(t('Aucun texte lisible dans ce CV : c’est sans doute une image ou un scan. Un logiciel de recrutement ne pourra pas le lire non plus. Exportez-le en PDF depuis le logiciel où vous l’avez écrit.'));
  }
  const text = cleanText(layout.text);
  if (text.length > MAX_CV_CHARS) throw tooLong();
  return { ...layout, fileName: file.name, text };
}
