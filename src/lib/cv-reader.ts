import type * as Pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pageText, type TextItem } from '@shared/cv/layout';
import { MAX_CV_CHARS, MAX_CV_PAGES, cleanText, isReadable, type CvContent } from '@shared/cv/model';
import { t } from '@/lib/i18n';
import { readDocx, type DocxResult } from './docx-reader';

export class CvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CvError';
  }
}

type Layout = Pick<CvContent, 'pages' | 'columns' | 'text'>;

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

async function pagesOf(document: Pdfjs.PDFDocumentProxy): Promise<Layout> {
  if (document.numPages > MAX_CV_PAGES) throw tooLong();
  const lines: string[] = [];
  let columns = false;
  for (let number = 1; number <= document.numPages; number += 1) {
    const { items } = await (await document.getPage(number)).getTextContent();
    const page = pageText(items.flatMap((item): TextItem[] => ('str' in item
      ? [{ text: item.str, x: item.transform[4], y: item.transform[5], width: item.width, height: Math.hypot(item.transform[2], item.transform[3]) }]
      : [])));
    lines.push(...page.lines);
    columns ||= page.columns;
  }
  return { pages: document.numPages, columns, text: lines.join('\n') };
}

export async function readPdf(pdfjs: typeof Pdfjs, data: ArrayBuffer): Promise<Layout> {
  const task = pdfjs.getDocument({ data: new Uint8Array(data), verbosity: 0 });
  try {
    return await withTimeout(task.promise.then(pagesOf), () => void task.destroy());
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
  return { pages: null, ...document };
}

/** Lit un CV sur l'ordinateur. Seul son texte est gardé. */
export async function readCv(file: File, loadPdf = loadPdfjs): Promise<CvContent> {
  const layout = await readLayout(file, loadPdf);
  if (!isReadable(layout.text)) {
    throw new CvError(t('Aucun texte lisible dans ce CV : c’est sans doute une image ou un scan. Un logiciel de recrutement ne pourra pas le lire non plus. Exportez-le en PDF depuis le logiciel où vous l’avez écrit.'));
  }
  const text = cleanText(layout.text);
  if (text.length > MAX_CV_CHARS) throw tooLong();
  return { fileName: file.name, pages: layout.pages, columns: layout.columns, text };
}
