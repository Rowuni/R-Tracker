import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { column, makeDocx, makePdf, paragraph } from '../../test/cv-files';
import { readCv } from './cv-reader';

const load = () => Promise.resolve(pdfjs);
const fileOf = (name: string, content: Buffer | string) => new File([new Uint8Array(Buffer.from(content))], name);

const LEFT = ['Contact', 'camille@example.org', '06 00 00 00 00', 'Compétences', 'Python, SQL, Power BI', 'Langues', 'Anglais'];
const RIGHT = ['Expériences', 'Stage data analyst, Verdanta, avril 2026', 'Tableaux de bord pour 12 sites', 'Formation', 'Master informatique, 2025 - 2027', 'Licence informatique, 2022 - 2025'];

describe('lecture d’un CV', () => {
  it('lit un PDF en deux colonnes, dans l’ordre', async () => {
    const cv = await readCv(fileOf('CV.pdf', makePdf([[...column(40, 740, LEFT), ...column(260, 740, RIGHT), [40, 790, 'Camille Exemple']]])), load);
    expect(cv).toEqual({ fileName: 'CV.pdf', pages: 1, columns: true, preview: [], text: ['Camille Exemple', ...LEFT, ...RIGHT].join('\n'), layout: expect.objectContaining({ columnStart: 8, measured: false, hidden: [], smallText: false, tightMargins: false }) });
    expect(cv.layout?.pages).toEqual([expect.objectContaining({ width: 595, height: 842 })]);
    expect(cv.layout?.boxes).toHaveLength(14);
    const [page, x, y] = cv.layout!.boxes[0];
    expect([page, x, y].map((value) => Math.round(value * 100))).toEqual([0, 7, 5]);
  });

  it('lit les pages à la suite', async () => {
    const cv = await readCv(fileOf('cv.PDF', makePdf([column(40, 740, RIGHT), column(40, 740, LEFT)])), load);
    expect(cv).toMatchObject({ pages: 2, columns: false, text: [...RIGHT, ...LEFT].join('\n') });
  });

  it('lit un document Word', async () => {
    const cv = await readCv(fileOf('cv.docx', makeDocx([...LEFT, ...RIGHT].map(paragraph).join(''))));
    expect(cv).toEqual({ fileName: 'cv.docx', pages: null, columns: false, preview: [], text: [...LEFT, ...RIGHT].join('\n'), layout: expect.objectContaining({ measured: true, hidden: [], headerContact: false }) });
  });

  it.each([
    ['un scan', 'scan.pdf', makePdf([[]]), /image ou un scan/],
    ['un faux PDF', 'cv.pdf', 'bonjour', /Impossible de lire/],
    ['un faux document Word', 'cv.docx', 'bonjour', /Impossible de lire/],
    ['une archive sans document', 'cv.docx', Buffer.from('504b0506000000000000000000000000000000000000', 'hex'), /Impossible de lire/],
    ['un document trop long', 'livre.pdf', makePdf(Array.from({ length: 11 }, () => column(40, 740, RIGHT))), /trop long/],
    ['un texte trop long', 'cv.docx', makeDocx(paragraph('mot '.repeat(15_000))), /trop long/],
    ['un ancien document Word', 'cv.doc', 'bonjour', /en PDF ou en \.docx/],
    ['un autre format', 'cv.png', 'bonjour', /Format non pris en charge/],
    ['un fichier trop gros', 'cv.pdf', Buffer.alloc(10 * 1024 * 1024 + 1), /10 Mo/],
  ])('refuse %s en disant pourquoi', async (_, name, content, message) => {
    await expect(readCv(fileOf(name, content), load)).rejects.toThrow(message);
  });
});
