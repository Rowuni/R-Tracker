import type { OPS, PDFDocumentProxy, PDFPageProxy, PageViewport } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { TextItem } from '@shared/cv/layout';
import { MAX_PREVIEW_CHARS } from '@shared/cv/model';
import { BOX_SHARE, type PixelBox } from '@shared/cv/pixels';
import type { LookAnswer, LookRequest } from './page-look';

/** Un morceau de texte et sa matrice : un texte écrit de côté n'occupe pas la même place. */
export interface PlacedItem extends TextItem {
  transform: readonly number[];
}

export interface PageLook extends LookAnswer {
  /** Part de la page couverte par des images sans texte par-dessus. */
  imageShare: number;
  /** Faux si la page n'est pas dessinée, ou si un texte est posé sur une image absente. */
  measured: boolean;
}

const UNSEEN: PageLook = { image: null, dark: false, imageShare: 0, measured: false, tones: [] };

/** En pixels : environ 150 points par pouce sur une feuille A4. */
const WIDTH = 1240;

type Matrix = readonly number[];
export const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

/** Rectangle droit autour de quatre coins, une fois la matrice appliquée. */
function bounds(m: Matrix, width: number, height: number) {
  const corners = [[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

/** Cadre d'un morceau de texte, sans les jambages, à l'échelle de la page dessinée. */
function itemBox({ transform, width, height }: PlacedItem, viewport: PageViewport): PixelBox {
  const scale = Math.hypot(transform[0], transform[1]) || 1;
  return bounds(multiply(viewport.transform, transform), width / scale, (height * BOX_SHARE) / (Math.hypot(transform[2], transform[3]) || 1));
}

type Ops = typeof OPS;

interface PageImage extends PixelBox {
  /** Format que le lecteur PDF ne sait pas décoder : elle manque sur la page dessinée. */
  missing: boolean;
}

const DECODE_TIMEOUT_MS = 2000;

/** Images de la page, à l'échelle 1. */
async function imagesOf(page: PDFPageProxy, viewport: PageViewport, ops: Ops): Promise<PageImage[]> {
  const { fnArray, argsArray } = await page.getOperatorList();
  const stack: Matrix[] = [];
  const images: Promise<PageImage>[] = [];
  let current: Matrix = viewport.transform;
  // Le décodage se termine après la liste des opérations : sans attendre, une image saine paraîtrait absente.
  const isMissing = (id: unknown): Promise<boolean> => new Promise((resolve) => {
    if (typeof id !== 'string') return resolve(false);
    setTimeout(() => resolve(true), DECODE_TIMEOUT_MS);
    (id.startsWith('g_') ? page.commonObjs : page.objs).get(id, (image: unknown) => resolve(!image));
  });
  fnArray.forEach((fn: number, index: number) => {
    const args = argsArray[index] as unknown[] | null;
    if (fn === ops.save) stack.push(current);
    else if (fn === ops.restore) current = stack.pop() ?? current;
    else if (fn === ops.transform) current = multiply(current, args as number[]);
    else if (fn === ops.paintFormXObjectBegin) {
      stack.push(current);
      const matrix = args?.[0] as ArrayLike<number> | null;
      if (matrix) current = multiply(current, Array.from(matrix));
    } else if (fn === ops.paintFormXObjectEnd) current = stack.pop() ?? current;
    else if (fn === ops.paintImageXObject || fn === ops.paintInlineImageXObject) {
      const place = bounds(current, 1, 1);
      images.push(isMissing(args?.[0]).then((missing) => ({ ...place, missing })));
    }
  });
  return Promise.all(images);
}

const holds = (outer: PixelBox, { left, right, top, bottom }: PixelBox): boolean => {
  const [x, y] = [(left + right) / 2, (top + bottom) / 2];
  return x > outer.left && x < outer.right && y > outer.top && y < outer.bottom;
};

/** Plus de texte par-dessus : l'image sert de fond. */
const BACKGROUND_ITEMS = 5;

/** Part de la page couverte par des images qui ne sont pas un fond. */
function shareOf(images: readonly PageImage[], items: readonly PixelBox[], { width, height }: PageViewport): number {
  const covered = images.filter((image) => items.filter((item) => holds(image, item)).length < BACKGROUND_ITEMS).reduce((sum, image) => {
    const [w, h] = [Math.min(image.right, width) - Math.max(image.left, 0), Math.min(image.bottom, height) - Math.max(image.top, 0)];
    return w > 0 && h > 0 ? sum + w * h : sum;
  }, 0);
  return Math.min(1, covered / (width * height));
}

/** Espaces, points de suite ou traits qui alignent deux textes : du vide, ou presque, mais voulu. */
const FILLER = /[\s._\u2026\u00B7-]{2,}/g;
const gapOf = ({ text, height }: PlacedItem): number => Math.max(0, ...(text.match(FILLER) ?? []).map((filler) => filler.length)) * 0.6 * height;

/** Un Web Worker pour toutes les pages d'un CV. */
function createLooker() {
  const worker = new Worker(new URL('./page-look.worker.ts', import.meta.url), { type: 'module' });
  return {
    look: (request: LookRequest) => new Promise<LookAnswer | null>((resolve) => {
      worker.onmessage = (event: MessageEvent<LookAnswer | null>) => resolve(event.data);
      worker.onerror = () => resolve(null);
      worker.postMessage(request, request.under ? [request.page, request.under.bare] : [request.page]);
    }),
    close: () => worker.terminate(),
  };
}
type Looker = ReturnType<typeof createLooker>;

/** Au-delà, l'image est un scan et le texte posé dessus vient de sa lecture : il est invisible, mais honnête. */
const SCAN_SHARE = 0.5;

async function drawPage(page: PDFPageProxy, viewport: PageViewport, hiddenOps: readonly number[] = []): Promise<HTMLCanvasElement> {
  const canvas = window.document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const operationsFilter = hiddenOps.length > 0 ? (index: number, list: { fnArray: number[] }) => !hiddenOps.includes(list.fnArray[index]) : undefined;
  await page.render({ canvas, viewport, background: '#fff', operationsFilter }).promise;
  return canvas;
}

async function lookAtPage(page: PDFPageProxy, items: readonly PlacedItem[], maxChars: number, looker: Looker, ops: Ops): Promise<PageLook> {
  const sheet = page.getViewport({ scale: 1 });
  const scale = WIDTH / sheet.width;
  const viewport = page.getViewport({ scale });
  // Une page démesurée en hauteur dépasserait ce qu'un navigateur sait dessiner.
  if (viewport.height > 4 * WIDTH) return UNSEEN;
  const canvas = await drawPage(page, viewport);
  const images = await imagesOf(page, sheet, ops);
  const missing = images.filter((image) => image.missing);
  const places = items.map((item) => itemBox(item, sheet));
  // Un titre blanc sur une photo absente paraîtrait caché.
  const isBlank = (index: number): boolean => items[index].text.trim() === '';
  const isUncertain = (index: number): boolean => missing.some((image) => holds(image, places[index]));
  const skip = (index: number): boolean => isBlank(index) || isUncertain(index);
  const covers = images.filter(({ left, right, top, bottom, missing: absent }) => !absent && (right - left) * (bottom - top) < SCAN_SHARE * sheet.width * sheet.height);
  const indexes = places.flatMap((place, index) => (!skip(index) && covers.some((image) => holds(image, place)) ? [index] : []));
  const textOps = [ops.showText, ops.showSpacedText, ops.nextLineShowText, ops.nextLineSetSpacingShowText];
  const look = await looker.look({
    page: await createImageBitmap(canvas), maxChars,
    under: indexes.length > 0 ? { bare: await createImageBitmap(await drawPage(page, viewport, textOps)), indexes } : null,
    boxes: items.map((item, index) => (skip(index) ? null : { ...itemBox(item, viewport), gap: gapOf(item) * scale })),
  });
  return look === null ? UNSEEN : { ...look, imageShare: shareOf(images, places, sheet), measured: items.every((_, index) => isBlank(index) || !isUncertain(index)) };
}

/** Dessine chaque page, en garde l'image et mesure ce qui s'y voit. Sans dessin possible, le texte reste utile seul. */
export async function lookAtPages(document: PDFDocumentProxy, pages: readonly (readonly PlacedItem[])[], ops: Ops): Promise<PageLook[]> {
  if (typeof window === 'undefined' || typeof OffscreenCanvas === 'undefined') return pages.map(() => UNSEEN);
  const looker = createLooker();
  const looks: PageLook[] = [];
  let left = MAX_PREVIEW_CHARS;
  try {
    for (const [index, items] of pages.entries()) {
      const maxChars = Math.floor(left / (pages.length - index));
      const look = await document.getPage(index + 1).then((page) => lookAtPage(page, items, maxChars, looker, ops)).catch(() => UNSEEN);
      looks.push(look);
      left -= look.image?.length ?? 0;
    }
  } finally {
    looker.close();
  }
  return looks;
}
