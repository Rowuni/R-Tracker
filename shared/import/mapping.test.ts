import { describe, expect, it } from 'vitest';
import { PIPELINE } from '../../test/fixtures';
import { IMPORT_FIELD_LABELS, IMPORT_FIELDS, detectMapping, isEmptyRow, mapRows } from './mapping';

describe('detectMapping', () => {
  it('reconnaît les en-têtes français courants', () => {
    const mapping = detectMapping([
      'Entreprise', 'Intitulé du poste', 'Statut', 'Ville', 'Date de candidature',
      'Date de relance', 'Lien', 'Commentaires', 'Colonne inutile',
    ]);
    expect(mapping).toEqual({
      Entreprise: 'company',
      'Intitulé du poste': 'position',
      Statut: 'status',
      Ville: 'location',
      'Date de candidature': 'appliedAt',
      'Date de relance': 'nextActionAt',
      Lien: 'url',
      Commentaires: 'notes',
      'Colonne inutile': null,
    });
  });

  it('reconnaît les en-têtes anglais et les clés JSON camelCase', () => {
    expect(detectMapping(['Company', 'Job title', 'appliedAt', 'contactEmail', 'Priority'])).toEqual({
      Company: 'company',
      'Job title': 'position',
      appliedAt: 'appliedAt',
      contactEmail: 'contactEmail',
      Priority: 'interest',
    });
  });

  it('relit les libellés de son propre export', () => {
    const labels = IMPORT_FIELDS.map((f) => IMPORT_FIELD_LABELS[f]);
    const mapping = detectMapping(labels);
    for (const field of IMPORT_FIELDS) expect(mapping[IMPORT_FIELD_LABELS[field]]).toBe(field);
  });

  it('reconnaît la date limite de candidature, distincte de la prochaine action', () => {
    expect(detectMapping(['Date limite', 'Relance le'])).toEqual({ 'Date limite': 'deadline', 'Relance le': 'nextActionAt' });
    expect(detectMapping(['Deadline'])).toEqual({ Deadline: 'deadline' });
  });

  it("n'associe qu'une colonne par champ, en privilégiant la correspondance exacte", () => {
    const mapping = detectMapping(['Date', 'Date de candidature', '']);
    expect(mapping['Date de candidature']).toBe('appliedAt');
    expect(mapping.Date).toBeNull();
    expect(mapping['']).toBeNull();
  });
});

describe('mapRows', () => {
  const mapping = {
    Entreprise: 'company',
    Poste: 'position',
    Statut: 'status',
    Date: 'appliedAt',
    Lien: 'url',
    Tags: 'tags',
    Notes: 'notes',
    Remarques: 'notes',
    Intérêt: 'interest',
    Mode: 'workMode',
  } as const;

  it('normalise une ligne complète', () => {
    const [row] = mapRows(
      [{
        Entreprise: ' Acme ', Poste: 'Data Engineer', Statut: 'Entretien', Date: '05/10/2026',
        Lien: 'acme.com/jobs/1', Tags: 'data; cloud', Notes: 'Super équipe', Remarques: 'Relancer Paul',
        Intérêt: '★★★★', Mode: 'Hybride',
      }],
      mapping,
      { pipeline: PIPELINE, defaultStatus: 'idea' },
    );
    expect(row.errors).toEqual([]);
    expect(row.warnings).toEqual([]);
    expect(row.duplicate).toBe(false);
    expect(row.data).toMatchObject({
      company: 'Acme',
      position: 'Data Engineer',
      status: 'interview',
      appliedAt: '2026-10-05',
      url: 'https://acme.com/jobs/1',
      tags: ['data', 'cloud'],
      notes: 'Super équipe\nRelancer Paul',
      interest: 4,
      workMode: 'hybrid',
    });
  });

  it('déduit le statut : Postulée si une date existe, sinon statut par défaut', () => {
    const rows = mapRows(
      [{ Entreprise: 'A', Date: '2026-09-01' }, { Entreprise: 'B' }],
      { Entreprise: 'company', Date: 'appliedAt' },
      { pipeline: PIPELINE, defaultStatus: 'to_apply' },
    );
    expect(rows.map((r) => r.data?.status)).toEqual(['applied', 'to_apply']);
  });

  it('avertit sans bloquer pour un statut, une date ou un lien illisible', () => {
    const [row] = mapRows(
      [{ Entreprise: 'A', Statut: 'mystère', Date: 'hier', Lien: 'voir mail' }],
      mapping,
      { pipeline: PIPELINE, defaultStatus: 'idea' },
    );
    expect(row.data).not.toBeNull();
    expect(row.data?.status).toBe('idea');
    expect(row.warnings).toHaveLength(3);
  });

  it("signale une erreur quand l'entreprise est absente", () => {
    const [row] = mapRows([{ Poste: 'Dev' }], mapping, { pipeline: PIPELINE, defaultStatus: 'idea' });
    expect(row.data).toBeNull();
    expect(row.errors).toEqual(['Entreprise : Le nom de l’entreprise est requis']);
  });

  it('détecte les doublons dans le fichier et avec les candidatures existantes', () => {
    const rows = mapRows(
      [
        { Entreprise: 'Acme', Poste: 'Dev' },
        { Entreprise: 'ACME', Poste: 'dev' },
        { Entreprise: 'Globex', Poste: 'Data' },
      ],
      mapping,
      { pipeline: PIPELINE, defaultStatus: 'idea', existing: [{ company: 'Globex', position: 'Data' }] },
    );
    expect(rows.map((r) => r.duplicate)).toEqual([false, true, true]);
  });

  it('garde le même poste proposé dans une autre ville', () => {
    const rows = mapRows(
      [
        { Entreprise: 'Acme', Poste: 'Dev', Ville: 'Lyon' },
        { Entreprise: 'Acme', Poste: 'Dev', Ville: 'Paris' },
        { Entreprise: 'Acme', Poste: 'Dev', Ville: 'Lyon (69)' },
      ],
      { Entreprise: 'company', Poste: 'position', Ville: 'location' },
      { pipeline: PIPELINE, defaultStatus: 'idea' },
    );
    expect(rows.map((r) => r.duplicate)).toEqual([false, false, true]);
  });

  it('sans lieu d’un côté, compare le lien de l’annonce', () => {
    const rows = mapRows(
      [
        { Entreprise: 'Acme', Poste: 'Dev', Lien: 'https://acme.example/jobs/1' },
        { Entreprise: 'Acme', Poste: 'Dev', Lien: 'https://acme.example/jobs/2' },
      ],
      { Entreprise: 'company', Poste: 'position', Lien: 'url' },
      { pipeline: PIPELINE, defaultStatus: 'idea', existing: [{ company: 'Acme', position: 'Dev', location: 'Lyon', url: 'https://acme.example/jobs/1' }] },
    );
    expect(rows.map((r) => r.duplicate)).toEqual([true, false]);
  });

  it('ne réimporte pas une annonce dont le lieu a été corrigé', () => {
    const url = 'https://acme.example/jobs/1';
    const rows = mapRows(
      [{ Entreprise: 'Acme', Poste: 'Dev', Ville: 'Lyon', Lien: url }],
      { Entreprise: 'company', Poste: 'position', Ville: 'location', Lien: 'url' },
      { pipeline: PIPELINE, defaultStatus: 'idea', existing: [{ company: 'Acme', position: 'Dev', location: 'Villeurbanne', url }] },
    );
    expect(rows.map((r) => r.duplicate)).toEqual([true]);
  });

  it('identifie les lignes vides', () => {
    expect(isEmptyRow({ Entreprise: '', Autre: 'x' }, { Entreprise: 'company', Autre: null })).toBe(true);
    expect(isEmptyRow({ Entreprise: 'A' }, { Entreprise: 'company' })).toBe(false);
  });
});
