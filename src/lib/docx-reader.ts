// Lecture d'un document Word, sans texte d'interface : elle tourne dans un Web Worker (docx.worker.ts),
// où une archive piégée ne fige pas la page.
import * as XLSX from 'xlsx';
import { documentText } from '@shared/cv/docx';

export type DocxResult = { text: string; columns: boolean } | null;

const BODY = '/word/document.xml';

/** null : ce n'est pas un document Word lisible. */
export function readDocx(data: ArrayBuffer): DocxResult {
  try {
    const archive = XLSX.CFB.read(new Uint8Array(data), { type: 'array' });
    const index = archive.FullPaths.findIndex((path: string) => path.endsWith(BODY));
    if (index === -1) return null;
    return documentText(new TextDecoder().decode(new Uint8Array(archive.FileIndex[index].content as ArrayLike<number>)));
  } catch {
    return null;
  }
}
