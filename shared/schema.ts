import { z } from 'zod';
import { ISO_DATE_TIME_RE, isValidISODate } from './dates';
import { LANGUAGES, type Text } from './i18n';
import { PHASES, TONES } from './pipeline';
import { searchProfileSchema } from './profile';
import { MAX_SEARCHES, storedSearchSchema } from './searches';
import { WORK_MODES } from './work';

const text = (max: number) => z.string().trim().max(max, `${max} caractères maximum`);

const isoDate = z
  .string()
  .refine(isValidISODate, { message: 'Date invalide (format AAAA-MM-JJ)' });

const httpUrl = text(2000).refine((v) => v === '' || /^https?:\/\/\S+$/i.test(v), {
  message: 'Le lien doit commencer par http:// ou https://',
});

const columnId = z.string().regex(/^[a-z0-9_-]{1,60}$/, 'Statut invalide');

export const applicationFieldsSchema = z.object({
  company: z
    .string({ error: 'Le nom de l’entreprise est requis' })
    .trim()
    .max(200, '200 caractères maximum')
    .min(1, 'Le nom de l’entreprise est requis'),
  position: text(200),
  status: columnId,
  location: text(200),
  workMode: z.union([z.enum(WORK_MODES), z.literal('')]),
  url: httpUrl,
  source: text(100),
  contactName: text(200),
  contactEmail: text(200),
  salary: text(100),
  duration: text(100),
  startDate: isoDate.nullable(),
  appliedAt: isoDate.nullable(),
  deadline: isoDate.nullable(),
  nextActionAt: isoDate.nullable(),
  nextAction: text(300),
  interest: z.number().min(1).max(5).multipleOf(0.5),
  tags: z.array(text(40).min(1)).max(20),
  notes: text(10_000),
});

export type ApplicationData = z.infer<typeof applicationFieldsSchema>;

export const applicationPatchSchema = applicationFieldsSchema.partial();
export type ApplicationPatch = z.infer<typeof applicationPatchSchema>;

export const applicationCreateSchema = applicationFieldsSchema
  .partial()
  .extend({ company: applicationFieldsSchema.shape.company });
export type ApplicationCreateInput = z.infer<typeof applicationCreateSchema>;

/**
 * Saisie d'une fiche : l'e-mail du contact doit en être un. Les imports et les sauvegardes gardent
 * la règle large, pour qu'une ancienne donnée ne bloque pas une restauration.
 */
const typedEmail = text(200).refine((v) => v === '' || z.email().safeParse(v).success, { message: 'Adresse e-mail invalide' });
export const applicationCreateInputSchema = applicationCreateSchema.extend({ contactEmail: typedEmail.optional() });
export const applicationPatchInputSchema = applicationPatchSchema.extend({ contactEmail: typedEmail.optional() });

export const APPLICATION_DEFAULTS: Readonly<Omit<ApplicationData, 'company' | 'status'>> = {
  position: '',
  location: '',
  workMode: '',
  url: '',
  source: '',
  contactName: '',
  contactEmail: '',
  salary: '',
  duration: '',
  startDate: null,
  appliedAt: null,
  deadline: null,
  nextActionAt: null,
  nextAction: '',
  interest: 3,
  tags: [],
  notes: '',
};

/** Une clé `undefined` écraserait la valeur lors d'une fusion. */
export function withoutUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

export function withApplicationDefaults(input: ApplicationCreateInput, defaultStatus: string): ApplicationData {
  return { ...APPLICATION_DEFAULTS, status: defaultStatus, ...withoutUndefined(input), company: input.company };
}

export interface Application extends ApplicationData {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export const EVENT_TYPES = [
  'created',
  'status_change',
  'interview',
  'follow_up',
  'call',
  'email',
  'note',
  'other',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const MANUAL_EVENT_TYPES = [
  'interview',
  'follow_up',
  'call',
  'email',
  'note',
  'other',
] as const satisfies readonly EventType[];
export type ManualEventType = (typeof MANUAL_EVENT_TYPES)[number];

export const EVENT_TYPE_LABELS: Readonly<Record<EventType, string>> = {
  created: 'Création',
  status_change: 'Changement de statut',
  interview: 'Entretien',
  follow_up: 'Relance',
  call: 'Appel',
  email: 'E-mail',
  note: 'Note',
  other: 'Autre',
};

const eventDate = z
  .string()
  .regex(ISO_DATE_TIME_RE, 'Date invalide')
  .refine((v) => isValidISODate(v.slice(0, 10)), 'Date invalide');

export const eventInputSchema = z.object({
  type: z.enum(MANUAL_EVENT_TYPES),
  date: eventDate,
  title: text(200).default(''),
  description: text(5000).default(''),
});
export type EventInput = z.input<typeof eventInputSchema>;

export interface ApplicationEvent {
  id: string;
  applicationId: string;
  type: EventType;
  date: string;
  title: string;
  description: string;
  fromStatus: string | null;
  toStatus: string | null;
  createdAt: string;
}

export interface EventWithApplication extends ApplicationEvent {
  company: string;
  position: string;
}

/** Le jour de reprise n'est plus en pause. */
export const pauseSchema = z
  .object({ from: isoDate, resumeOn: isoDate })
  .refine((p) => p.from < p.resumeOn, { message: 'La reprise doit être après le début de la pause' });
export type Pause = z.infer<typeof pauseSchema>;

export const settingsSchema = z.object({
  followUpDays: z.number().int().min(1).max(90),
  /** Semaines sans nouvelles avant de proposer le classement « Sans réponse », 0 pour désactiver. */
  noAnswerWeeks: z.number().int().min(0).max(26),
  weeklyGoal: z.number().int().min(0).max(100),
  /** Offres à trier par semaine (sorties de « À trier »), 0 pour désactiver. */
  weeklyTriageGoal: z.number().int().min(0).max(500),
  /** Les pauses finies sont gardées : leurs jours ne comptent jamais comme du retard. */
  pauses: z.array(pauseSchema).max(100),
  language: z.enum(LANGUAGES),
});
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  followUpDays: 10,
  noAnswerWeeks: 4,
  weeklyGoal: 5,
  weeklyTriageGoal: 20,
  pauses: [],
  language: 'fr',
};

export const DEBRIEF_KINDS = ['interview', 'call'] as const;
export type DebriefKind = (typeof DEBRIEF_KINDS)[number];

const recordId = z.string().min(1).max(100);

/** Ce qu'on note juste après un entretien ou un appel. */
export const debriefInputSchema = z.object({
  kind: z.enum(DEBRIEF_KINDS),
  date: eventDate,
  /** Une question par ligne. */
  questions: text(5000).default(''),
  salary: text(100).default(''),
  feeling: z.number().int().min(1).max(5).nullable().default(null),
  notes: text(5000).default(''),
  /** Date de réponse annoncée : elle devient la prochaine action de la candidature. */
  answerBy: isoDate.nullable().default(null),
});
export type DebriefInput = z.input<typeof debriefInputSchema>;
export type DebriefData = z.output<typeof debriefInputSchema>;

export const debriefCreateSchema = debriefInputSchema.extend({ applicationId: recordId });

const storedDebriefSchema = debriefCreateSchema.extend({ id: recordId, createdAt: z.string().min(1) });
export type Debrief = z.output<typeof storedDebriefSchema>;

export interface DebriefWithApplication extends Debrief {
  company: string;
  position: string;
}

const contactFieldsSchema = z.object({
  name: text(200).min(1, 'Le nom du contact est requis'),
  role: text(200).default(''),
  company: text(200).default(''),
  email: text(200).default(''),
  phone: text(50).default(''),
  link: httpUrl.default(''),
  notes: text(5000).default(''),
  lastContactAt: isoDate.nullable().default(null),
  /** Jour où prendre des nouvelles. */
  nextContactAt: isoDate.nullable().default(null),
  applicationIds: z.array(recordId).max(200).default([]),
});
export const contactInputSchema = contactFieldsSchema.extend({ email: typedEmail.default('') });
export type ContactInput = z.input<typeof contactInputSchema>;
export type ContactData = z.output<typeof contactFieldsSchema>;

const storedContactSchema = contactFieldsSchema.extend({ id: recordId, createdAt: z.string().min(1) });
export type Contact = z.output<typeof storedContactSchema>;

export const answerInputSchema = z.object({
  label: text(80).min(1, 'Le titre de la réponse est requis'),
  text: text(3000).min(1, 'Le texte de la réponse est requis'),
});
export type AnswerInput = z.infer<typeof answerInputSchema>;

const storedAnswerSchema = answerInputSchema.extend({ id: recordId });
export type Answer = z.infer<typeof storedAnswerSchema>;

const columnFieldsSchema = z.object({
  label: text(40).min(1, 'Le nom de la colonne est requis'),
  description: text(200),
  tone: z.enum(TONES),
  phase: z.enum(PHASES),
});

export const columnCreateSchema = columnFieldsSchema.extend({
  description: columnFieldsSchema.shape.description.default(''),
  afterId: columnId.optional(),
});
export type ColumnCreateInput = z.input<typeof columnCreateSchema>;

export const columnPatchSchema = columnFieldsSchema.partial();
export type ColumnPatch = z.infer<typeof columnPatchSchema>;

export const columnOrderSchema = z.object({ ids: z.array(columnId).min(1).max(100) });

export const columnDeleteSchema = z.object({
  /** Colonne qui récupère les candidatures ; obligatoire si la colonne n'est pas vide. */
  moveTo: columnId.optional(),
});

const storedColumnSchema = columnFieldsSchema.extend({
  id: columnId,
  position: z.number().min(0),
  archived: z.boolean(),
});

export const bulkCreateSchema = z.object({
  applications: z.array(applicationCreateSchema).min(1).max(5000),
  skipDuplicates: z.boolean().default(true),
});

const idsSchema = z.array(z.string().min(1).max(100)).min(1).max(5000);

export const bulkDeleteSchema = z.object({ ids: idsSchema });

export const noAnswerSchema = z.object({ ids: idsSchema });

export const bulkUpdateSchema = z.object({
  ids: idsSchema,
  patch: applicationPatchSchema.pick({ status: true, interest: true }),
});

const storedApplicationSchema = applicationFieldsSchema.extend({
  /** Absente des sauvegardes antérieures à la date limite. */
  deadline: applicationFieldsSchema.shape.deadline.default(null),
  /** Absente des sauvegardes antérieures aux recherches multiples : la première recherche. */
  searchId: z.string().min(1).max(100).optional(),
  id: z.string().min(1).max(100),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

const storedEventSchema = z.object({
  id: z.string().min(1).max(100),
  applicationId: z.string().min(1).max(100),
  type: z.enum(EVENT_TYPES),
  date: eventDate,
  title: text(200),
  description: text(5000),
  fromStatus: columnId.nullable(),
  toStatus: columnId.nullable(),
  createdAt: z.string().min(1),
});

export const BACKUP_VERSION = 2;

export const backupSchema = z.object({
  version: z.union([z.literal(1), z.literal(BACKUP_VERSION)]),
  exportedAt: z.string(),
  applications: z.array(storedApplicationSchema),
  events: z.array(storedEventSchema),
  settings: settingsSchema.partial().optional(),
  columns: z.array(storedColumnSchema).max(200).optional(),
  profile: searchProfileSchema.optional(),
  searches: z.array(storedSearchSchema).min(1).max(MAX_SEARCHES).optional(),
  activeSearch: z.string().min(1).max(100).optional(),
  debriefs: z.array(storedDebriefSchema).optional(),
  contacts: z.array(storedContactSchema).optional(),
  answers: z.array(storedAnswerSchema).optional(),
});
export type Backup = z.infer<typeof backupSchema>;

export interface ApiErrorBody {
  message: string;
  text?: Text;
  details?: { path: string; message: string }[];
}

export type ApiResponse<T> =
  | { success: true; data: T }
  | { success: false; error: ApiErrorBody };

export interface BulkCreateResult {
  created: number;
  skipped: number;
}

export interface ApplicationWithEvents extends Application {
  events: ApplicationEvent[];
}

export interface AddEventResult {
  event: ApplicationEvent;
  application: Application;
}

export interface RestoreResult {
  applications: number;
  events: number;
}
