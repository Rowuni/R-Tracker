// Lecture d'un classeur, sans texte d'interface : elle tourne dans un Web Worker
// (spreadsheet.worker.ts), où une archive piégée ne fige pas la page.
import * as XLSX from 'xlsx';

/** Au-delà, la lecture s'arrête : un fichier très compressé ne remplit pas la mémoire. */
export const SHEET_ROWS = 20_000;

export type WorkbookResult =
  | { sheetNames: string[]; sheetName: string; matrix: unknown[][] }
  | { failure: 'empty' | 'unreadable' | 'too-large' };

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

/** Lecture coupée alors que les données allaient jusqu'au bout : la suite serait perdue sans le dire. */
export function isTruncated(sheet: XLSX.WorkSheet): boolean {
  if (sheet['!fullref'] === undefined) return false;
  return Object.entries(sheet).some(([address, cell]) =>
    !address.startsWith('!') && XLSX.utils.decode_cell(address).r >= SHEET_ROWS - 1 && String((cell as XLSX.CellObject).v ?? '').trim() !== '');
}

function matrixOf(workbook: XLSX.WorkBook, sheetName: string): unknown[][] {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return [];
  normalizeDateCells(sheet);
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '', blankrows: false });
}

const hasData = (matrix: unknown[][]): boolean => matrix.filter((row) => row.some((cell) => String(cell ?? '').trim() !== '')).length > 1;

export function readWorkbookMatrix(data: ArrayBuffer | Uint8Array, sheetName?: string): WorkbookResult {
  try {
    const workbook = XLSX.read(data, { type: 'array', cellNF: true, cellDates: false, sheetRows: SHEET_ROWS });
    const names = workbook.SheetNames;
    if (names.length === 0) return { failure: 'empty' };
    const chosen = sheetName && names.includes(sheetName)
      ? sheetName
      : (names.find((name) => hasData(matrixOf(workbook, name))) ?? names[0]);
    const sheet = workbook.Sheets[chosen];
    if (sheet && isTruncated(sheet)) return { failure: 'too-large' };
    return { sheetNames: names, sheetName: chosen, matrix: matrixOf(workbook, chosen) };
  } catch {
    return { failure: 'unreadable' };
  }
}
