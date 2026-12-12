import { describe, expect, it } from 'vitest';
import { PIPELINE, makeColumn } from '../../test/fixtures';
import { DEFAULT_COLUMNS, createPipeline } from '../pipeline';
import { parseDate, parseInterest, parseStatus, parseTags, parseUrl, parseWorkMode, toText } from './normalizers';

describe('parseStatus', () => {
  it.each([
    ['Postulée', 'applied'],
    ['candidature envoyée', 'applied'],
    ['En attente', 'applied'],
    ['Relancé', 'applied'],
    ['À trier', 'to_sort'],
    ['Premiers tests', 'screening'],
    ['Test technique en ligne', 'screening'],
    ['Entretien RH', 'interview'],
    ['2e entretien technique', 'interview'],
    ['Offre reçue', 'offer'],
    ['Accepté', 'accepted'],
    ['Refusé', 'rejected'],
    ['Rejetée', 'rejected'],
    ['Non retenu', 'rejected'],
    ['Abandonnée', 'withdrawn'],
    ['Sans suite', 'withdrawn'],
    ['À postuler', 'to_apply'],
    ['À postuler (LinkedIn)', 'to_apply'],
    ['à envoyer avant vendredi', 'to_apply'],
    ['Pas encore postulé', 'to_apply'],
    ['Postulé via LinkedIn', 'applied'],
    ['Entretien en préparation', 'interview'],
    ['idée', 'idea'],
    ['applied', 'applied'],
    ['interview', 'interview'],
  ])('« %s » → %s', (input, expected) => {
    expect(parseStatus(input, PIPELINE)).toBe(expected);
  });

  it('reconnaît d’abord le nom des colonnes personnalisées', () => {
    const pipeline = createPipeline([...DEFAULT_COLUMNS, makeColumn({ id: 'c-top', label: 'Offre intéressante', phase: 'prospect' })]);
    expect(parseStatus('offre interessante', pipeline)).toBe('c-top');
    expect(parseStatus('c-top', pipeline)).toBe('c-top');
  });

  it('se rabat sur la même phase quand la colonne d’origine a été supprimée', () => {
    const archived = DEFAULT_COLUMNS.map((c) => (['applied', 'screening'].includes(c.id) ? { ...c, archived: true } : c));
    const pipeline = createPipeline([...archived, makeColumn({ id: 'c-envoi', label: 'Partie', phase: 'sent' })]);
    expect(parseStatus('Envoyée', pipeline)).toBe('c-envoi');
    expect(parseStatus('Test technique', pipeline)).toBeNull();
  });

  it('retourne null pour une valeur vide ou inconnue', () => {
    expect(parseStatus('', PIPELINE)).toBeNull();
    expect(parseStatus(undefined, PIPELINE)).toBeNull();
    expect(parseStatus('???', PIPELINE)).toBeNull();
    expect(parseStatus('bof', PIPELINE)).toBeNull();
  });
});

describe('parseDate', () => {
  it.each([
    ['2026-11-03', '2026-11-03'],
    ['2026-11-03T14:30:00Z', '2026-11-03'],
    ['03/11/2026', '2026-11-03'],
    ['3/1/26', '2026-01-03'],
    ['03.11.2026', '2026-11-03'],
    ['2026/11/03', '2026-11-03'],
    ['12 novembre 2026', '2026-11-12'],
    ['1er mars 2026', '2026-03-01'],
    ['46000', '2025-12-09'],
  ])('« %s » → %s', (input, expected) => {
    expect(parseDate(input)).toEqual({ value: expected, invalid: false });
  });

  it('convertit les numéros de série Excel', () => {
    expect(parseDate(45658)).toEqual({ value: '2025-01-01', invalid: false });
  });

  it('accepte les objets Date', () => {
    expect(parseDate(new Date(2026, 4, 2))).toEqual({ value: '2026-05-02', invalid: false });
    expect(parseDate(new Date('invalid'))).toEqual({ value: null, invalid: true });
  });

  it('signale les valeurs illisibles et ignore les vides', () => {
    expect(parseDate('bientôt')).toEqual({ value: null, invalid: true });
    expect(parseDate('31/02/2026')).toEqual({ value: null, invalid: true });
    expect(parseDate(12)).toEqual({ value: null, invalid: true });
    expect(parseDate('')).toEqual({ value: null, invalid: false });
    expect(parseDate(null)).toEqual({ value: null, invalid: false });
  });
});

describe('parseInterest', () => {
  it.each([
    [4, 4],
    [8, 4],
    ['5', 5],
    ['3,6', 3.5],
    ['3,8', 4],
    [3.5, 3.5],
    [7, 3.5],
    ['★★★', 3],
    ['**', 2],
    ['8/10', 4],
    ['7/10', 3.5],
    ['1/3', 1.5],
    ['0,3', 1],
    ['Haute', 4],
    ['Très haute', 5],
    ['moyenne', 3],
    ['faible', 2],
  ])('%s → %s', (input, expected) => {
    expect(parseInterest(input)).toBe(expected);
  });

  it('retourne null si non interprétable', () => {
    expect(parseInterest('')).toBeNull();
    expect(parseInterest(0)).toBeNull();
    expect(parseInterest(42)).toBeNull();
    expect(parseInterest('7/5')).toBeNull();
    expect(parseInterest('peut-être')).toBeNull();
  });
});

describe('parseTags', () => {
  it('découpe, nettoie et dédoublonne', () => {
    expect(parseTags('Data, #IA; data | Cloud\nDevOps')).toEqual(['Data', 'IA', 'Cloud', 'DevOps']);
  });
  it('accepte un tableau', () => {
    expect(parseTags(['Back', ' Front ', ''])).toEqual(['Back', 'Front']);
  });
});

describe('parseWorkMode', () => {
  it.each([
    ['Hybride', 'hybrid'],
    ['Télétravail partiel', 'hybrid'],
    ['Full remote', 'remote'],
    ['100% télétravail', 'remote'],
    ['Présentiel', 'onsite'],
    ['Sur site', 'onsite'],
    ['', ''],
    ['?', ''],
  ])('« %s » → « %s »', (input, expected) => {
    expect(parseWorkMode(input)).toBe(expected);
  });
});

describe('parseUrl', () => {
  it('garde les liens http(s) et complète les domaines nus', () => {
    expect(parseUrl('https://jobs.example.com/1')).toEqual({ value: 'https://jobs.example.com/1', invalid: false });
    expect(parseUrl('www.example.fr/offre')).toEqual({ value: 'https://www.example.fr/offre', invalid: false });
  });
  it('rejette les schémas dangereux ou texte libre', () => {
    expect(parseUrl('javascript:alert(1)')).toEqual({ value: '', invalid: true });
    expect(parseUrl('voir le site')).toEqual({ value: '', invalid: true });
    expect(parseUrl('')).toEqual({ value: '', invalid: false });
  });
});

describe('toText', () => {
  it('convertit et tronque', () => {
    expect(toText('  abc  ', 10)).toBe('abc');
    expect(toText(12.5, 10)).toBe('12.5');
    expect(toText('abcdef', 3)).toBe('abc');
    expect(toText(['a', 'b'], 10)).toBe('a, b');
    expect(toText({ a: 1 }, 10)).toBe('');
    expect(toText(null, 10)).toBe('');
    expect(toText(new Date(2026, 0, 2), 20)).toBe('2026-01-02');
  });
});

describe('limites et colonnes détournées', () => {
  it('ignore une colonne d’origine qui a changé de signification', () => {
    const columns = [
      ...DEFAULT_COLUMNS.map((c) => (c.id === 'applied' ? { ...c, label: 'Dossier vu', phase: 'responded' as const } : c)),
      makeColumn({ id: 'c-sent', label: 'Parties', phase: 'sent', position: 20 }),
    ];
    expect(parseStatus('envoyée', createPipeline(columns))).toBe('c-sent');
  });

  it('accepte des éléments plus longs et plus nombreux pour le profil', () => {
    const long = 'Missions de support niveau 1 sans développement';
    expect(parseTags([long])[0]).toHaveLength(40);
    expect(parseTags([long], { items: 30, length: 80 })).toEqual([long]);
  });
});
