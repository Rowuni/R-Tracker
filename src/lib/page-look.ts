// Mesure et compression d'une page dessinée. Dans un Web Worker (page-look.worker.ts) : sur l'interface, elles la figeaient.
import type { Tone } from '@shared/cv/layout';
import { isCovered, isDark, toneOf, type PixelBox, type Pixels } from '@shared/cv/pixels';

export interface LookRequest {
  page: ImageBitmap;
  /** Place de chaque morceau de texte ; null : rien à regarder. */
  boxes: (PixelBox | null)[];
  /** La même page sans son texte, et les textes qu'une image recouvre peut-être. */
  under: { bare: ImageBitmap; indexes: number[] } | null;
  maxChars: number;
}

export interface LookAnswer {
  /** null : trop lourde, même très compressée. */
  image: string | null;
  dark: boolean;
  tones: (Tone | undefined)[];
}

/** Part de la largeur et qualité : de moins en moins net, jusqu'à tenir dans la place prévue. */
const ATTEMPTS: readonly (readonly [scale: number, quality: number])[] = [[1, 0.85], [1, 0.6], [0.72, 0.6], [0.56, 0.4]];

function readDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('Image illisible'));
    reader.readAsDataURL(blob);
  });
}

/** Safari n'écrit pas de WebP et rend un PNG, bien plus lourd. */
async function encode(canvas: OffscreenCanvas, quality: number): Promise<Blob> {
  const webp = await canvas.convertToBlob({ type: 'image/webp', quality });
  return webp.type === 'image/webp' ? webp : canvas.convertToBlob({ type: 'image/jpeg', quality });
}

function draw(page: ImageBitmap, scale: number): { canvas: OffscreenCanvas; context: OffscreenCanvasRenderingContext2D } {
  const canvas = new OffscreenCanvas(Math.round(page.width * scale), Math.round(page.height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Dessin impossible');
  context.drawImage(page, 0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

/** Quatre lettres codent trois octets. */
const charsOf = (blob: Blob): number => Math.ceil(blob.size / 3) * 4 + 40;

export async function lookAt({ page, boxes, under, maxChars }: LookRequest): Promise<LookAnswer> {
  const full = draw(page, 1);
  const read = ({ canvas, context }: typeof full): Pixels => context.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = read(full);
  const bare = under && read(draw(under.bare, 1));
  const maybeCovered = new Set(under?.indexes);
  const tones = boxes.map((box, index) => {
    if (box === null) return undefined;
    return bare && maybeCovered.has(index) && isCovered(pixels, bare, box) ? 'hidden' : toneOf(pixels, box);
  });
  const look = { dark: isDark(pixels), tones };
  for (const [scale, quality] of ATTEMPTS) {
    const blob = await encode(scale === 1 ? full.canvas : draw(page, scale).canvas, quality);
    if (charsOf(blob) <= maxChars) return { ...look, image: await readDataUrl(blob) };
  }
  return { ...look, image: null };
}
