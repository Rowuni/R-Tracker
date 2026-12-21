import * as XLSX from 'xlsx';
import { SHEET_ROWS, readWorkbookMatrix, type WorkbookResult } from './workbook-reader';
import { IMPORT_FIELDS } from '@shared/import/mapping';
import type { Application } from '@shared/schema';
import type { Pipeline } from '@shared/pipeline';

export interface ParsedTable {
  columns: string[];
  rows: Record<string, unknown>[];
  sheetNames: string[];
  sheetName: string | null;
  isBackup: boolean;
}

export class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParseError';
  }
}

const MAX_ROWS = 5000;

function isBlank(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

function uniqueColumns(header: readonly unknown[], width: number): string[] {
  const seen = new Map<string, number>();
  return Array.from({ length: width }, (_, i) => {
    const raw = isBlank(header[i]) ? t('Colonne {0}', i + 1) : String(header[i]).trim();
    const count = (seen.get(raw) ?? 0) + 1;
    seen.set(raw, count);
    return count === 1 ? raw : `${raw} (${count})`;
  });
}

export function tableFromMatrix(matrix: readonly (readonly unknown[])[]): Pick<ParsedTable, 'columns' | 'rows'> {
  const headerIndex = matrix.findIndex((row) => row.some((cell) => !isBlank(cell)));
  if (headerIndex === -1) return { columns: [], rows: [] };
  const body = matrix.slice(headerIndex + 1).filter((row) => row.some((cell) => !isBlank(cell)));
  if (body.length > MAX_ROWS) throw new ParseError(t('Fichier trop volumineux ({0} lignes, max {1})', body.length, MAX_ROWS));
  const width = Math.max(...matrix.slice(headerIndex).map((row) => row.length));
  const columns = uniqueColumns(matrix[headerIndex], width);
  const rows = body.map((row) =>
    Object.fromEntries(columns.map((col, i) => [col, typeof row[i] === 'string' ? (row[i] as string).trim() : (row[i] ?? '')])),
  );
  return { columns, rows };
}

/** xlsx/ods : zip ; xls : OLE ; un « xls » en HTML ou XML est du texte. */
function looksLikeSpreadsheet(bytes: Uint8Array): boolean {
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const ole = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  const text = bytes.length > 0 && !bytes.subarray(0, 512).includes(0);
  return zip || ole || text;
}

/** Ce que la lecture d'un classeur a échoué à faire. */
const FAILURES = {
  empty: () => t('Le classeur ne contient aucune feuille'),
  unreadable: () => t('Impossible de lire ce classeur (format non pris en charge ou fichier corrompu)'),
  'too-large': () => t('Feuille trop grande (plus de {0} lignes) : supprimez les lignes inutiles ou découpez le fichier.', SHEET_ROWS),
};

function tableFromResult(result: WorkbookResult): ParsedTable {
  if ('failure' in result) throw new ParseError(FAILURES[result.failure]());
  const { sheetNames, sheetName, matrix } = result;
  return { ...tableFromMatrix(matrix), sheetNames, sheetName, isBackup: false };
}

function assertSpreadsheet(data: ArrayBuffer | Uint8Array): void {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (!looksLikeSpreadsheet(bytes)) {
    throw new ParseError(t('Ce fichier ne ressemble pas à un classeur Excel ou OpenDocument'));
  }
}

export function parseWorkbook(data: ArrayBuffer | Uint8Array, sheetName?: string): ParsedTable {
  assertSpreadsheet(data);
  return tableFromResult(readWorkbookMatrix(data, sheetName));
}

/** Au-delà, le fichier est considéré comme piégé ou hors de portée. */
export const PARSE_TIMEOUT_MS = 30_000;

export type WorkerLike = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>;

/** Nul hors d'un navigateur : la lecture se fait alors sur place. */
const defaultWorker = (): WorkerLike | null =>
  typeof Worker === 'undefined' ? null : new Worker(new URL('./spreadsheet.worker.ts', import.meta.url), { type: 'module' });

/** Lit le classeur à part : la page reste réactive, et la lecture s'arrête après un délai. */
export function readWorkbook(data: ArrayBuffer, sheetName?: string, createWorker: () => WorkerLike | null = defaultWorker): Promise<ParsedTable> {
  return new Promise((resolve, reject) => {
    assertSpreadsheet(data);
    const worker = createWorker();
    if (worker === null) {
      resolve(parseWorkbook(data, sheetName));
      return;
    }
    const settle = (read: () => ParsedTable) => {
      clearTimeout(timer);
      worker.terminate();
      try {
        resolve(read());
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    };
    const timer = setTimeout(() => settle(() => tableFromResult({ failure: 'unreadable' })), PARSE_TIMEOUT_MS);
    worker.onmessage = (event: MessageEvent<WorkbookResult>) => settle(() => tableFromResult(event.data));
    worker.onerror = () => settle(() => tableFromResult({ failure: 'unreadable' }));
    worker.postMessage({ data, sheetName });
  });
}

export function parseDelimitedText(text: string): ParsedTable {
  if (text.trim() === '') throw new ParseError(t('Aucune donnée à importer'));
  // Pas de décompression : la limite de 20 Mo du fichier borne la mémoire.
  const workbook = XLSX.read(text.replace(/^\uFEFF/, ''), { type: 'string', raw: true });
  const sheetName = workbook.SheetNames[0];
  const sheet = sheetName === undefined ? undefined : workbook.Sheets[sheetName];
  if (sheetName === undefined || !sheet) return tableFromResult({ failure: 'empty' });
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '', blankrows: false });
  return tableFromResult({ sheetNames: workbook.SheetNames, sheetName, matrix });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function findRecords(data: unknown): unknown[] | null {
  if (Array.isArray(data)) return data;
  if (!isPlainObject(data)) return null;
  if (Array.isArray(data.applications)) return data.applications;
  return Object.values(data).find((v): v is unknown[] => Array.isArray(v) && v.some(isPlainObject)) ?? null;
}

export function parseJsonText(text: string): ParsedTable {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new ParseError(t('JSON invalide : vérifiez la syntaxe du fichier'));
  }
  const records = findRecords(data);
  if (records === null) throw new ParseError(t('Aucune liste de candidatures trouvée dans ce JSON'));
  const objects = records.filter(isPlainObject);
  if (objects.length > MAX_ROWS) throw new ParseError(t('Trop de lignes ({0}, max {1})', objects.length, MAX_ROWS));
  const columns: string[] = [];
  for (const obj of objects) for (const key of Object.keys(obj)) if (!columns.includes(key)) columns.push(key);
  const isBackup = isPlainObject(data) && typeof data.version === 'number' && Array.isArray(data.events);
  return { columns, rows: objects, sheetNames: [], sheetName: null, isBackup };
}

const CODE_BLOCK = /```[a-z]*\s*\n([\s\S]*?)```/i;

export function parsePastedText(text: string): ParsedTable {
  const content = (CODE_BLOCK.exec(text)?.[1] ?? text).trim();
  return /^[[{]/.test(content) ? parseJsonText(content) : parseDelimitedText(content);
}

/** Windows-1252 : export Excel français. */
export { decodeText } from './text-decode';
import { decodeText } from './text-decode';
import { t } from '@/lib/i18n';
import { IMPORT_FIELD_LABELS, WORK_MODE_LABELS } from '@/lib/labels';
export type FileKind = 'workbook' | 'csv' | 'json';

export function fileKind(name: string): FileKind | null {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (['xlsx', 'xlsm', 'xls', 'ods'].includes(ext)) return 'workbook';
  if (['csv', 'tsv', 'txt'].includes(ext)) return 'csv';
  if (ext === 'json') return 'json';
  return null;
}

const MAX_FILE_BYTES = 20 * 1024 * 1024;

export interface LoadedSource {
  name: string;
  buffer: ArrayBuffer | null;
  table: ParsedTable;
}

export async function loadFile(file: File): Promise<LoadedSource> {
  const kind = fileKind(file.name);
  if (kind === null) throw new ParseError(t('Format non pris en charge (xlsx, xls, ods, csv ou json attendu)'));
  if (file.size > MAX_FILE_BYTES) throw new ParseError(t('Fichier trop volumineux (20 Mo maximum)'));
  const buffer = await file.arrayBuffer();
  if (kind === 'workbook') return { name: file.name, buffer, table: await readWorkbook(buffer) };
  const text = decodeText(buffer);
  const table = kind === 'json' ? parseJsonText(text) : parseDelimitedText(text);
  return { name: file.name, buffer: null, table };
}

function applicationsToRows(apps: readonly Application[], pipeline: Pipeline): Record<string, string | number>[] {
  return apps.map((app) =>
    Object.fromEntries(
      IMPORT_FIELDS.map((field) => {
        const label = IMPORT_FIELD_LABELS[field];
        switch (field) {
          case 'status':
            return [label, pipeline.get(app.status).label];
          case 'workMode':
            return [label, app.workMode ? WORK_MODE_LABELS[app.workMode] : ''];
          case 'tags':
            return [label, app.tags.join(', ')];
          case 'interest':
            return [label, app.interest];
          default:
            return [label, app[field] ?? ''];
        }
      }),
    ),
  );
}

const COLUMN_WIDTHS: Partial<Record<(typeof IMPORT_FIELDS)[number], number>> = {
  company: 24, position: 30, url: 40, notes: 50, nextAction: 30, tags: 24, contactEmail: 28,
};

const FORMULA_START = /^[=+\-@\t\r]/;

/** Neutralise l'injection de formules CSV dans Excel. */
export function neutralizeFormula<T extends string | number>(value: T): T | string {
  return typeof value === 'string' && FORMULA_START.test(value) ? `'${value}` : value;
}

function sheetFromApplications(apps: readonly Application[], pipeline: Pipeline, forCsv = false): XLSX.WorkSheet {
  const headers = IMPORT_FIELDS.map((f) => IMPORT_FIELD_LABELS[f]);
  const rows = applicationsToRows(apps, pipeline).map((row) =>
    forCsv ? Object.fromEntries(Object.entries(row).map(([k, v]) => [k, neutralizeFormula(v)])) : row,
  );
  const sheet = XLSX.utils.json_to_sheet(rows, { header: headers });
  sheet['!cols'] = IMPORT_FIELDS.map((f) => ({ wch: COLUMN_WIDTHS[f] ?? 16 }));
  return sheet;
}

export function buildWorkbook(apps: readonly Application[], pipeline: Pipeline, sheetName = t('Candidatures')): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheetFromApplications(apps, pipeline), sheetName);
  return workbook;
}

export function workbookToBlob(workbook: XLSX.WorkBook): Blob {
  const data = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function applicationsToCsv(apps: readonly Application[], pipeline: Pipeline): string {
  return `\uFEFF${XLSX.utils.sheet_to_csv(sheetFromApplications(apps, pipeline, true), { FS: ';' })}`;
}
