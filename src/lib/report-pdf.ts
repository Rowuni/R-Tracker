import pdfMake from 'pdfmake/build/pdfmake.min';
import fonts from 'pdfmake/build/vfs_fonts';
import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import { REPORT_FONT_SIZE, type DrawText } from '@shared/search-report';
import { wrapText } from './wrap-text';

pdfMake.addVirtualFileSystem(fonts);

const FAMILY = 'R-Tracker PDF';
const LINE_HEIGHT = 12;
const BASELINE = 9;
/** Environ 220 points par pouce : net à l'impression, sans alourdir le fichier. */
const SCALE = 3;
const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u;

/** La police du PDF, pour que les lettres latines d'un texte dessiné ressemblent aux autres. */
async function loadFonts(): Promise<void> {
  const files = fonts as unknown as Record<string, string>;
  const load = async (file: string, weight: string) => {
    const bytes = Uint8Array.from(atob(files[file]), (char) => char.charCodeAt(0));
    document.fonts.add(await new FontFace(FAMILY, bytes, { weight }).load());
  };
  await Promise.all([load('Roboto-Regular.ttf', '400'), load('Roboto-Medium.ttf', '700')]);
}
let fontsReady: Promise<void> | null = null;

/** Le navigateur trouve les caractères manquants dans les polices de l'ordinateur, et sait écrire de droite à gauche. */
const drawText: DrawText = ({ text, width, bold = false, link }) => {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas indisponible');
  const font = `${bold ? 700 : 400} ${REPORT_FONT_SIZE}px "${FAMILY}", sans-serif`;
  context.font = font;
  const lines = wrapText(text, width, (part) => context.measureText(part).width);
  // Au moins 1 : un texte fait de caractères invisibles donnerait une image vide, refusée par pdfmake.
  const drawnWidth = Math.min(width, Math.ceil(Math.max(1, ...lines.map((line) => context.measureText(line).width))));
  canvas.width = drawnWidth * SCALE;
  canvas.height = Math.max(1, lines.length) * LINE_HEIGHT * SCALE;

  // Changer la taille du canevas efface ses réglages.
  context.scale(SCALE, SCALE);
  context.font = font;
  const rtl = RTL.test(text);
  context.direction = rtl ? 'rtl' : 'ltr';
  context.textAlign = rtl ? 'right' : 'left';
  lines.forEach((line, index) => {
    const y = index * LINE_HEIGHT + BASELINE;
    context.fillText(line, rtl ? drawnWidth : 0, y);
    if (!link) return;
    const lineWidth = context.measureText(line).width;
    context.fillRect(rtl ? drawnWidth - lineWidth : 0, y + 1, lineWidth, 0.5);
  });
  return { image: canvas.toDataURL('image/png'), width: drawnWidth, link };
};

export async function pdfBlob(build: (draw: DrawText) => TDocumentDefinitions): Promise<Blob> {
  fontsReady ??= loadFonts();
  await fontsReady;
  return pdfMake.createPdf(build(drawText)).getBlob();
}
