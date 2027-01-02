import * as XLSX from 'xlsx';

/** Texte à placer dans une page : abscisse, ordonnée depuis le bas, contenu, et gris de 0 (noir) à 1 (blanc). */
export type Placed = readonly [x: number, y: number, text: string, gray?: number];

const escape = (text: string): string =>
  [...text].map((char) => (/[()\\]/.test(char) ? `\\${char}` : char.charCodeAt(0) > 126 ? `\\${char.charCodeAt(0).toString(8)}` : char)).join('');

/** Un vrai PDF, sans bibliothèque. Lettres accentuées comprises, tant qu'elles sont en Latin-1. */
export function makePdf(pages: readonly (readonly Placed[])[], size = 10): Buffer {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  pages.forEach((items, i) => {
    const content = items.map(([x, y, text, gray = 0]) => `${gray} g BT /F1 ${size} Tf ${x} ${y} Td (${escape(text)}) Tj ET`).join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`);
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });
  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`;
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(file, 'latin1');
}

/** Une colonne de lignes, espacées de 16 points. */
export const column = (x: number, top: number, lines: readonly string[]): Placed[] => lines.map((line, i) => [x, top - i * 16, line]);

export function makeDocx(body: string): Buffer {
  const archive = XLSX.CFB.utils.cfb_new();
  XLSX.CFB.utils.cfb_add(archive, '/word/document.xml', Buffer.from(`<w:document><w:body>${body}</w:body></w:document>`, 'utf8'));
  return XLSX.CFB.write(archive, { fileType: 'zip', type: 'buffer', compression: true }) as Buffer;
}

export const paragraph = (text: string): string => `<w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
