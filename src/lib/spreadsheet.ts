import * as XLSX from 'xlsx';
import { IMPORT_FIELDS } from '@shared/import/mapping';
import type { Application } from '@shared/schema';
import type { Pipeline } from '@shared/pipeline';


export interface ParsedTable {
  columns: string[];
  rows: Record<string, unknown>[];
  sheetNames: string[];
  sheetName: string | null;
  /** Le fichier JSON est une sauvegarde complète de l'application. */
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

/** Construit un tableau d'objets à partir d'une matrice (première ligne non vide = en-têtes). */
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

/** Remplace les nombres au format date par une chaîne AAAA-MM-JJ (sans problème de fuseau). */
function normalizeDateCells(sheet: XLSX.WorkSheet): void {
  for (const [address, cell] of Object.entries(sheet)) {
    if (address.startsWith('!')) continue;
    const c = cell as XLSX.CellObject;
    if (c.t !== 'n' || typeof c.v !== 'number' || typeof c.z !== 'string' || !XLSX.SSF.is_date(c.z)) continue;
    const parts = XLSX.SSF.parse_date_code(c.v);
    if (!parts || parts.y < 1900) continue;
    const iso = `${parts.y}-${String(parts.m).padStart(2, '0')}-${String(parts.d).padStart(2, '0')}`;
    sheet[address] = { t: 's', v: iso };
  }
}

function sheetToTable(workbook: XLSX.WorkBook, sheetName: string): Pick<ParsedTable, 'columns' | 'rows'> {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return { columns: [], rows: [] };
  normalizeDateCells(sheet);
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '', blankrows: false });
  return tableFromMatrix(matrix);
}

function fromWorkbook(workbook: XLSX.WorkBook, sheetName?: string): ParsedTable {
  const names = workbook.SheetNames;
  if (names.length === 0) throw new ParseError(t('Le classeur ne contient aucune feuille'));
  const chosen =
    sheetName && names.includes(sheetName)
      ? sheetName
      : (names.find((n) => sheetToTable(workbook, n).rows.length > 0) ?? names[0]);
  return { ...sheetToTable(workbook, chosen), sheetNames: names, sheetName: chosen, isBackup: false };
}

/** xlsx/ods = archive zip, xls = conteneur OLE ; les exports "xls" HTML/XML sont du texte. */
function looksLikeSpreadsheet(bytes: Uint8Array): boolean {
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const ole = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  const text = bytes.length > 0 && !bytes.subarray(0, 512).includes(0);
  return zip || ole || text;
}

/** Lit un classeur Excel / OpenDocument (xlsx, xls, ods). */
export function parseWorkbook(data: ArrayBuffer | Uint8Array, sheetName?: string): ParsedTable {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (!looksLikeSpreadsheet(bytes)) {
    throw new ParseError(t('Ce fichier ne ressemble pas à un classeur Excel ou OpenDocument'));
  }
  try {
    return fromWorkbook(XLSX.read(data, { type: 'array', cellNF: true, cellDates: false }), sheetName);
  } catch (error) {
    if (error instanceof ParseError) throw error;
    throw new ParseError(t('Impossible de lire ce classeur (format non pris en charge ou fichier corrompu)'));
  }
}

/** Lit du texte délimité : CSV (virgule / point-virgule) ou cellules copiées depuis un tableur (tabulations). */
export function parseDelimitedText(text: string): ParsedTable {
  if (text.trim() === '') throw new ParseError(t('Aucune donnée à importer'));
  const workbook = XLSX.read(text.replace(/^\uFEFF/, ''), { type: 'string', raw: true });
  return fromWorkbook(workbook);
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

/** Lit un JSON : tableau d'objets, objet { applications: [...] } ou sauvegarde complète. */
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

/** Lit un texte collé : réponse d'une IA (bloc de code ou JSON brut), ou cellules copiées depuis un tableur. */
export function parsePastedText(text: string): ParsedTable {
  const content = (CODE_BLOCK.exec(text)?.[1] ?? text).trim();
  return /^[[{]/.test(content) ? parseJsonText(content) : parseDelimitedText(content);
}

/** Décode un CSV en UTF-8, ou en Windows-1252 (export Excel français) si l'UTF-8 est invalide. */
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
  /** Contenu brut d'un classeur, conservé pour changer de feuille. */
  buffer: ArrayBuffer | null;
  table: ParsedTable;
}

export async function loadFile(file: File): Promise<LoadedSource> {
  const kind = fileKind(file.name);
  if (kind === null) throw new ParseError(t('Format non pris en charge (xlsx, xls, ods, csv ou json attendu)'));
  if (file.size > MAX_FILE_BYTES) throw new ParseError(t('Fichier trop volumineux (20 Mo maximum)'));
  const buffer = await file.arrayBuffer();
  if (kind === 'workbook') return { name: file.name, buffer, table: parseWorkbook(buffer) };
  const text = decodeText(buffer);
  const table = kind === 'json' ? parseJsonText(text) : parseDelimitedText(text);
  return { name: file.name, buffer: null, table };
}

/* ------------------------------- Export -------------------------------- */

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

/** Empêche Excel d'interpréter une cellule CSV comme une formule (=HYPERLINK…, +33…, @SUM…). */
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

/** CSV au format Excel français (point-virgule + BOM UTF-8), cellules « formule » neutralisées. */
export function applicationsToCsv(apps: readonly Application[], pipeline: Pipeline): string {
  return `\uFEFF${XLSX.utils.sheet_to_csv(sheetFromApplications(apps, pipeline, true), { FS: ';' })}`;
}
