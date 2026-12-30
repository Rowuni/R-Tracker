import * as XLSX from 'xlsx';
import { describe, expect, it, vi } from 'vitest';
import { detectMapping, mapRows } from '@shared/import/mapping';
import { PIPELINE, makeApp } from '../../test/fixtures';
import {
  PARSE_TIMEOUT_MS,
  ParseError,
  applicationsToCsv,
  buildWorkbook,
  fileKind,
  loadFile,
  neutralizeFormula,
  parseDelimitedText,
  parseJsonText,
  parsePastedText,
  parseWorkbook,
  readWorkbook,
  type WorkerLike,
  tableFromMatrix,
} from './spreadsheet';
import { decodeText } from './text-decode';

function workbookBuffer(rows: unknown[][], extraSheet?: string): Uint8Array {
  const wb = XLSX.utils.book_new();
  if (extraSheet) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([]), extraSheet);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Suivi');
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as Uint8Array;
}

describe('tableFromMatrix', () => {
  it('ignore les lignes vides en tête, nomme les colonnes vides et dédoublonne', () => {
    const table = tableFromMatrix([
      ['', ''],
      ['Entreprise', '', 'Entreprise'],
      ['  Acme ', 'x', 'y'],
      ['', '', ''],
    ]);
    expect(table.columns).toEqual(['Entreprise', 'Colonne 2', 'Entreprise (2)']);
    expect(table.rows).toEqual([{ Entreprise: 'Acme', 'Colonne 2': 'x', 'Entreprise (2)': 'y' }]);
  });

  it('retourne un tableau vide sans données', () => {
    expect(tableFromMatrix([[''], []])).toEqual({ columns: [], rows: [] });
  });
});

describe('parseWorkbook', () => {
  it('lit un xlsx en convertissant les cellules date sans décalage de fuseau', () => {
    const buffer = workbookBuffer(
      [
        ['Entreprise', 'Date de candidature', 'Intérêt'],
        ['Acme', new Date(2026, 10, 3), 4],
      ],
      'Vide',
    );
    const table = parseWorkbook(buffer);
    expect(table.sheetNames).toEqual(['Vide', 'Suivi']);
    expect(table.sheetName).toBe('Suivi');
    expect(table.rows[0]).toEqual({ Entreprise: 'Acme', 'Date de candidature': '2026-11-03', Intérêt: 4 });
  });

  it('permet de choisir la feuille', () => {
    const table = parseWorkbook(workbookBuffer([['A'], ['1']], 'Vide'), 'Vide');
    expect(table.sheetName).toBe('Vide');
    expect(table.rows).toEqual([]);
  });

  it('lève une ParseError sur un fichier illisible', () => {
    expect(() => parseWorkbook(new Uint8Array([0, 1, 2, 3]))).toThrow(ParseError);
  });
});

describe('parseDelimitedText', () => {
  it('lit un CSV français au point-virgule sans interpréter les dates', () => {
    const table = parseDelimitedText('﻿Entreprise;Date;Notes\nAcme;03/11/2026;"a; b"\n');
    expect(table.columns).toEqual(['Entreprise', 'Date', 'Notes']);
    expect(table.rows[0]).toEqual({ Entreprise: 'Acme', Date: '03/11/2026', Notes: 'a; b' });
  });

  it('lit des cellules collées depuis un tableur (tabulations)', () => {
    const table = parseDelimitedText('Entreprise\tPoste\nAcme\tDev\nGlobex\tData');
    expect(table.rows).toHaveLength(2);
    expect(table.rows[1]).toEqual({ Entreprise: 'Globex', Poste: 'Data' });
  });

  it('refuse un texte vide', () => {
    expect(() => parseDelimitedText('   ')).toThrow(ParseError);
  });
});

describe('parseJsonText', () => {
  it('accepte un tableau ou un objet contenant une liste', () => {
    expect(parseJsonText('[{"company":"A","tags":["x"]},{"position":"B"}]').columns).toEqual(['company', 'tags', 'position']);
    expect(parseJsonText('{"items":[{"company":"A"}]}').rows).toHaveLength(1);
  });

  it('reconnaît une sauvegarde complète', () => {
    const table = parseJsonText('{"version":1,"applications":[{"company":"A"}],"events":[]}');
    expect(table.isBackup).toBe(true);
    expect(table.rows).toHaveLength(1);
  });

  it('signale un JSON invalide ou sans liste', () => {
    expect(() => parseJsonText('{oops')).toThrow(/JSON invalide/);
    expect(() => parseJsonText('{"a":1}')).toThrow(/Aucune liste/);
  });
});

describe('export', () => {
  const apps = [
    makeApp({ company: 'Acme', position: 'Dev', status: 'offer', workMode: 'remote', tags: ['a', 'b'], appliedAt: '2026-10-01' }),
  ];

  it("produit un xlsx qui se réimporte à l'identique (aller-retour)", () => {
    const buffer = XLSX.write(buildWorkbook(apps, PIPELINE), { bookType: 'xlsx', type: 'array' }) as Uint8Array;
    const table = parseWorkbook(buffer);
    const [row] = mapRows(table.rows, detectMapping(table.columns), { pipeline: PIPELINE, defaultStatus: 'idea' });
    expect(row.errors).toEqual([]);
    expect(row.data).toMatchObject({
      company: 'Acme', position: 'Dev', status: 'offer', workMode: 'remote', tags: ['a', 'b'], appliedAt: '2026-10-01',
    });
  });

  it('produit un CSV point-virgule avec BOM', () => {
    const csv = applicationsToCsv(apps, PIPELINE);
    expect(csv.startsWith('﻿Entreprise;Poste;Statut')).toBe(true);
    expect(csv).toContain('Acme;Dev;Offre reçue');
  });

  it('neutralise les cellules interprétables comme formules dans le CSV', () => {
    const risky = makeApp({ company: '=HYPERLINK("http://x","clic")', position: '@SUM(1)', contactName: '+33 6 12', notes: 'ok' });
    const csv = applicationsToCsv([risky], PIPELINE);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"",""clic"")"`);
    expect(csv).toContain("'@SUM(1)");
    expect(csv).toContain("'+33 6 12");
    expect(neutralizeFormula('Acme')).toBe('Acme');
    expect(neutralizeFormula(4)).toBe(4);
  });
});

describe('loadFile', () => {
  it('charge un classeur, un CSV et un JSON selon l’extension', async () => {
    const xlsx = await loadFile(new File([workbookBuffer([['Entreprise'], ['Acme']]) as BlobPart], 'suivi.xlsx'));
    expect(xlsx.buffer).not.toBeNull();
    expect(xlsx.table.rows).toEqual([{ Entreprise: 'Acme' }]);

    const csv = await loadFile(new File(['Entreprise;Poste\nAcme;Dev'], 'suivi.csv'));
    expect(csv.buffer).toBeNull();
    expect(csv.table.rows).toEqual([{ Entreprise: 'Acme', Poste: 'Dev' }]);

    const json = await loadFile(new File(['[{"company":"Acme"}]'], 'suivi.json'));
    expect(json.table.columns).toEqual(['company']);
  });

  it('refuse les formats inconnus', async () => {
    await expect(loadFile(new File(['x'], 'image.png'))).rejects.toThrow(/Format non pris en charge/);
  });
});

describe('utilitaires', () => {
  it('détecte le type de fichier', () => {
    expect(fileKind('suivi.XLSX')).toBe('workbook');
    expect(fileKind('export.csv')).toBe('csv');
    expect(fileKind('data.json')).toBe('json');
    expect(fileKind('photo.png')).toBeNull();
  });

  it('décode l’UTF-8 et retombe sur Windows-1252', () => {
    expect(decodeText(new TextEncoder().encode('Société').buffer as ArrayBuffer)).toBe('Société');
    expect(decodeText(new Uint8Array([0x53, 0x6f, 0x63, 0x69, 0xe9, 0x74, 0xe9]).buffer)).toBe('Société');
  });
});

describe('parsePastedText', () => {
  it('extrait le JSON d’une réponse d’IA, entourée ou non de texte', () => {
    const json = '[{"company":"Acme","position":"Stage"}]';
    for (const text of [json, `Voici les offres :\n\n\`\`\`json\n${json}\n\`\`\`\nBonne chance !`]) {
      expect(parsePastedText(text).rows).toEqual([{ company: 'Acme', position: 'Stage' }]);
    }
  });

  it('lit toujours les cellules copiées depuis un tableur', () => {
    expect(parsePastedText('Entreprise\tPoste\nAcme\tStage').rows).toEqual([{ Entreprise: 'Acme', Poste: 'Stage' }]);
  });
});

describe('limites de lecture', () => {
  const rows = (count: number) => [['Entreprise'], ...Array.from({ length: count }, (_, i) => [`Société ${i}`])];

  it('refuse une feuille dont la fin ne serait pas lue, plutôt que de la tronquer', () => {
    expect(() => parseWorkbook(workbookBuffer(rows(25_000)))).toThrow('Feuille trop grande');
  });

  it('accepte une feuille aux dimensions déclarées énormes mais presque vide', () => {
    const wb = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet(rows(2));
    sheet['!ref'] = 'A1:A900000';
    XLSX.utils.book_append_sheet(wb, sheet, 'Suivi');
    const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as Uint8Array;
    expect(parseWorkbook(buffer).rows).toHaveLength(2);
  });

  const buffer = () => new Uint8Array(workbookBuffer(rows(1))).buffer;
  const fakeWorker = (answer?: unknown) => {
    const worker = {
      onmessage: null as WorkerLike['onmessage'],
      onerror: null as WorkerLike['onerror'],
      terminate: vi.fn(),
      postMessage: vi.fn(() => {
        if (answer !== undefined) queueMicrotask(() => worker.onmessage?.call(worker as never, { data: answer } as MessageEvent));
      }),
    };
    return worker;
  };

  it('lit le classeur dans un Web Worker, arrêté ensuite', async () => {
    const worker = fakeWorker({ sheetNames: ['Suivi'], sheetName: 'Suivi', matrix: [['Entreprise'], ['Acme']] });
    await expect(readWorkbook(buffer(), undefined, () => worker)).resolves.toMatchObject({ rows: [{ Entreprise: 'Acme' }] });
    expect(worker.terminate).toHaveBeenCalled();
  });

  it('abandonne une lecture qui n’en finit pas', async () => {
    vi.useFakeTimers();
    try {
      const worker = fakeWorker();
      const pending = expect(readWorkbook(buffer(), undefined, () => worker)).rejects.toThrow('Impossible de lire');
      await vi.advanceTimersByTimeAsync(PARSE_TIMEOUT_MS);
      await pending;
      expect(worker.terminate).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('sans Web Worker, lit sur place et signale un fichier qui n’est pas un classeur', async () => {
    await expect(readWorkbook(buffer(), undefined, () => null)).resolves.toMatchObject({ sheetName: 'Suivi' });
    await expect(readWorkbook(new Uint8Array([0, 1, 2]).buffer)).rejects.toThrow('ne ressemble pas');
  });
});
