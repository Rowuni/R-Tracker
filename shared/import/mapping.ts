import { translate } from '../i18n';
import { applicationCreateSchema, type ApplicationCreateInput, type ApplicationData } from '../schema';
import type { Pipeline } from '../pipeline';
import { duplicateKey, normalizeText } from '../text';
import { parseDate, parseInterest, parseStatus, parseTags, parseUrl, parseWorkMode, toText } from './normalizers';

export type ImportField = keyof ApplicationData;

export const IMPORT_FIELDS: readonly ImportField[] = [
  'company', 'position', 'status', 'location', 'workMode', 'url', 'source', 'contactName',
  'contactEmail', 'salary', 'duration', 'startDate', 'appliedAt', 'deadline', 'nextActionAt',
  'nextAction', 'interest', 'tags', 'notes',
];

/** Libellés utilisés pour l'export, le modèle d'import et l'écran de correspondance. */
export const IMPORT_FIELD_LABELS: Readonly<Record<ImportField, string>> = {
  company: 'Entreprise',
  position: 'Poste',
  status: 'Statut',
  location: 'Lieu',
  workMode: 'Mode de travail',
  url: 'Lien de l’offre',
  source: 'Source',
  contactName: 'Contact',
  contactEmail: 'Email du contact',
  salary: 'Rémunération',
  duration: 'Durée',
  startDate: 'Date de début',
  appliedAt: 'Date de candidature',
  deadline: 'Date limite de candidature',
  nextActionAt: 'Date prochaine action',
  nextAction: 'Prochaine action',
  interest: 'Intérêt (1-5)',
  tags: 'Tags',
  notes: 'Notes',
};

const SYNONYMS: Readonly<Record<ImportField, readonly string[]>> = {
  company: ['entreprise', 'societe', 'company', 'employeur', 'employer', 'organisation', 'organization',
    'structure', 'boite', 'firme', 'nom entreprise', 'nom de l entreprise', 'raison sociale'],
  position: ['poste', 'intitule', 'intitule du poste', 'titre', 'titre du poste', 'offre', 'position',
    'job', 'job title', 'role', 'mission', 'sujet', 'sujet de stage', 'title'],
  status: ['statut', 'status', 'etat', 'etape', 'avancement', 'reponse', 'state', 'stage status'],
  location: ['lieu', 'ville', 'localisation', 'location', 'city', 'adresse', 'pays', 'region', 'site'],
  workMode: ['teletravail', 'remote', 'mode de travail', 'work mode', 'presentiel', 'modalite', 'modalites'],
  url: ['lien', 'url', 'link', 'lien offre', 'lien de l offre', 'annonce', 'lien annonce', 'offer url'],
  source: ['source', 'plateforme', 'canal', 'via', 'origine', 'job board', 'site de candidature', 'provenance'],
  contactName: ['contact', 'recruteur', 'recruteuse', 'rh', 'interlocuteur', 'nom contact', 'contact name',
    'recruiter', 'responsable', 'tuteur', 'manager'],
  contactEmail: ['email', 'e mail', 'mail', 'courriel', 'contact email', 'email contact', 'adresse mail'],
  salary: ['salaire', 'gratification', 'remuneration', 'salary', 'pay', 'stipend', 'indemnite'],
  duration: ['duree', 'duration', 'duree du stage', 'length'],
  startDate: ['date de debut', 'date debut', 'debut', 'start', 'start date', 'demarrage', 'date de demarrage'],
  appliedAt: ['date de candidature', 'date candidature', 'date d envoi', 'date envoi', 'envoyee le',
    'postule le', 'date', 'applied', 'applied on', 'date applied', 'application date'],
  nextActionAt: ['date prochaine action', 'date de relance', 'date relance', 'relance le', 'relance',
    'rappel', 'follow up date', 'next action date', 'echeance'],
  deadline: ['date limite', 'deadline', 'date de cloture', 'cloture', 'closing date', 'valid through', 'apply by',
    'postuler avant', 'candidater avant', 'application deadline'],
  nextAction: ['prochaine action', 'prochaine etape', 'action', 'next step', 'next action', 'a faire', 'todo'],
  interest: ['interet', 'priorite', 'rating', 'interest', 'priority', 'motivation', 'notation', 'score'],
  tags: ['tags', 'tag', 'etiquettes', 'categorie', 'categories', 'domaine', 'secteur', 'labels', 'technos'],
  notes: ['notes', 'note', 'commentaire', 'commentaires', 'remarques', 'remarque', 'observations', 'comments',
    'description', 'details', 'infos'],
};

export type ColumnMapping = Readonly<Record<string, ImportField | null>>;

function synonymsFor(field: ImportField): string[] {
  const camelSplit = field.replace(/([A-Z])/g, ' $1');
  return [...SYNONYMS[field], IMPORT_FIELD_LABELS[field], translate('en', IMPORT_FIELD_LABELS[field]), field, camelSplit].map(normalizeText);
}

interface Candidate {
  column: string;
  field: ImportField;
  score: number;
  length: number;
}

function scoreHeader(header: string, synonym: string): number {
  if (header === synonym) return 3;
  return ` ${header} `.includes(` ${synonym} `) ? 2 : 0;
}

/** Associe automatiquement chaque colonne au champ le plus probable (au plus une colonne par champ). */
export function detectMapping(columns: readonly string[]): ColumnMapping {
  const candidates: Candidate[] = [];
  for (const column of columns) {
    const header = normalizeText(column);
    if (header === '') continue;
    for (const field of IMPORT_FIELDS) {
      for (const synonym of synonymsFor(field)) {
        const score = scoreHeader(header, synonym);
        if (score > 0) candidates.push({ column, field, score, length: synonym.length });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score || b.length - a.length);

  const mapping: Record<string, ImportField | null> = Object.fromEntries(columns.map((c) => [c, null]));
  const usedFields = new Set<ImportField>();
  for (const c of candidates) {
    if (usedFields.has(c.field) || mapping[c.column] !== null) continue;
    mapping[c.column] = c.field;
    usedFields.add(c.field);
  }
  return mapping;
}

export interface RowResult {
  /** Numéro de ligne (1 = première ligne de données). */
  rowNumber: number;
  data: ApplicationCreateInput | null;
  errors: string[];
  warnings: string[];
  duplicate: boolean;
}

export interface MapRowsOptions {
  pipeline: Pipeline;
  defaultStatus: string;
  existingKeys?: ReadonlySet<string>;
}

type RawRow = Readonly<Record<string, unknown>>;

/** Champs que plusieurs colonnes peuvent remplir, et ce qui sépare leurs valeurs. */
const SEPARATORS: Partial<Record<ImportField, string>> = { notes: '\n', tags: ', ' };

/** Regroupe les valeurs brutes par champ (plusieurs colonnes peuvent alimenter Notes / Tags). */
function collectValues(row: RawRow, mapping: ColumnMapping): Map<ImportField, unknown> {
  const values = new Map<ImportField, unknown>();
  for (const [column, field] of Object.entries(mapping)) {
    if (field === null) continue;
    const value = row[column];
    if (value === undefined || value === null || value === '') continue;
    const previous = values.get(field);
    if (previous === undefined) values.set(field, value);
    else if (SEPARATORS[field] !== undefined) values.set(field, `${toText(previous, 10_000)}${SEPARATORS[field]}${toText(value, 10_000)}`);
  }
  return values;
}

const DATE_FIELDS = ['startDate', 'appliedAt', 'deadline', 'nextActionAt'] as const;
const TEXT_LIMITS: readonly [ImportField, number][] = [
  ['company', 200], ['position', 200], ['location', 200], ['source', 100], ['contactName', 200],
  ['contactEmail', 200], ['salary', 100], ['duration', 100], ['nextAction', 300], ['notes', 10_000],
];

function buildRow(values: Map<ImportField, unknown>, options: MapRowsOptions, warnings: string[]): ApplicationCreateInput {
  const input: Record<string, unknown> = {};
  for (const [field, max] of TEXT_LIMITS) {
    if (values.has(field)) input[field] = toText(values.get(field), max);
  }
  for (const field of DATE_FIELDS) {
    if (!values.has(field)) continue;
    const parsed = parseDate(values.get(field));
    if (parsed.invalid) warnings.push(`${IMPORT_FIELD_LABELS[field]} illisible « ${toText(values.get(field), 40)} » (ignorée)`);
    input[field] = parsed.value;
  }
  if (values.has('url')) {
    const url = parseUrl(values.get('url'));
    if (url.invalid) warnings.push(`Lien invalide « ${toText(values.get('url'), 40)} » (ignoré)`);
    input.url = url.value;
  }
  if (values.has('workMode')) input.workMode = parseWorkMode(values.get('workMode'));
  if (values.has('tags')) input.tags = parseTags(values.get('tags'));
  if (values.has('interest')) {
    const interest = parseInterest(values.get('interest'));
    if (interest !== null) input.interest = interest;
  }

  const status = values.has('status') ? parseStatus(values.get('status'), options.pipeline) : null;
  const fallback = input.appliedAt ? options.pipeline.first('sent').id : options.defaultStatus;
  if (values.has('status') && status === null) {
    warnings.push(`Statut « ${toText(values.get('status'), 40)} » non reconnu → ${options.pipeline.get(fallback).label}`);
  }
  input.status = status ?? fallback;
  return input as ApplicationCreateInput;
}

/** Transforme les lignes brutes d'un fichier en candidatures validées, avec erreurs / avertissements / doublons. */
export function mapRows(rows: readonly RawRow[], mapping: ColumnMapping, options: MapRowsOptions): RowResult[] {
  const seen = new Set<string>(options.existingKeys ?? []);
  return rows.map((row, index) => {
    const warnings: string[] = [];
    const values = collectValues(row, mapping);
    const input = buildRow(values, options, warnings);
    const parsed = applicationCreateSchema.safeParse(input);
    if (!parsed.success) {
      const errors = parsed.error.issues.map((issue) => {
        const field = issue.path[0] as ImportField | undefined;
        return field && field in IMPORT_FIELD_LABELS ? `${IMPORT_FIELD_LABELS[field]} : ${issue.message}` : issue.message;
      });
      return { rowNumber: index + 1, data: null, errors, warnings, duplicate: false };
    }
    const key = duplicateKey(parsed.data.company, parsed.data.position ?? '');
    const duplicate = seen.has(key);
    seen.add(key);
    return { rowNumber: index + 1, data: parsed.data, errors: [], warnings, duplicate };
  });
}

/** Une ligne est considérée vide si aucune colonne associée ne contient de valeur. */
export function isEmptyRow(row: RawRow, mapping: ColumnMapping): boolean {
  return collectValues(row, mapping).size === 0;
}
