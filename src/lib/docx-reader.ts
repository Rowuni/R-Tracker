// Lecture d'un document Word, sans texte d'interface : elle tourne dans un Web Worker (docx.worker.ts),
// où une archive piégée ne fige pas la page.
import * as XLSX from 'xlsx';
import { documentLayout, documentText } from '@shared/cv/docx';
import { cleanText, type CvLayout } from '@shared/cv/model';

export type DocxResult = { text: string; columns: boolean; layout: CvLayout } | null;

const BODY = '/word/document.xml';
const AROUND = /\/word\/(?:header|footer)\d*\.xml$/;

/** null : ce n'est pas un document Word lisible. */
export function readDocx(data: ArrayBuffer): DocxResult {
  try {
    const archive = XLSX.CFB.read(new Uint8Array(data), { type: 'array' });
    const read = (index: number): string => new TextDecoder().decode(new Uint8Array(archive.FileIndex[index].content as ArrayLike<number>));
    const index = archive.FullPaths.findIndex((path: string) => path.endsWith(BODY));
    if (index === -1) return null;
    const xml = read(index);
    const { text, columns, hidden } = documentText(xml);
    // Les lignes vides disparaissent : les rangs sont ceux du texte gardé.
    const kept: string[] = [];
    const moved = new Map<number, number>();
    text.split('\n').forEach((line, i) => {
      const clean = cleanText(line);
      if (clean === '') return;
      moved.set(i, kept.length);
      kept.push(clean);
    });
    const headers = archive.FullPaths.flatMap((path: string, i: number) => (AROUND.test(path) ? [read(i)] : []));
    return { text: kept.join('\n'), columns, layout: documentLayout(xml, headers, hidden.flatMap((line) => moved.get(line) ?? [])) };
  } catch {
    return null;
  }
}
