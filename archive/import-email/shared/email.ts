import { addDays, isoDate, toLocalISODate } from './dates';
import { translator, type Language } from './i18n';
import type { Phase } from './pipeline';
import type { Application, ManualEventType } from './schema';
import { MONTHS, monthIndex } from './months';
import { htmlToText } from './html';
import { foldText, normalizeText, phraseFinder } from './text';

/**
 * Lecture d'un e-mail reçu d'une entreprise (fichier .eml ou texte copié depuis la messagerie) :
 * à quelle candidature il se rapporte, ce qu'il annonce (refus, entretien, test, proposition) et la date
 * d'un éventuel rendez-vous. Tout se passe sur place : l'e-mail ne quitte pas l'ordinateur.
 */

export interface ParsedEmail {
  /** Nom de l'expéditeur (vide s'il n'est pas indiqué). */
  from: string;
  fromAddress: string;
  subject: string;
  /** Jour de réception (AAAA-MM-JJ), s'il est connu. */
  date: string | null;
  /** Texte du message, sans les messages précédents cités. */
  body: string;
}

const MAX_BODY = 5_000;

/* ------------------------------- Décodage ------------------------------- */

function decodeBytes(bytes: Uint8Array, charset = 'utf-8'): string {
  const label = charset.trim().toLowerCase().replace(/^"|"$/g, '') || 'utf-8';
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

function base64Bytes(text: string): Uint8Array {
  try {
    return Uint8Array.from(atob(text.replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  } catch {
    return new TextEncoder().encode(text);
  }
}

function quotedPrintableBytes(text: string): Uint8Array {
  const source = text.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  const encoder = new TextEncoder();
  for (let i = 0; i < source.length; i += 1) {
    const hex = source.slice(i + 1, i + 3);
    if (source[i] === '=' && /^[\da-f]{2}$/i.test(hex)) {
      bytes.push(parseInt(hex, 16));
      i += 2;
    } else {
      // ASCII, presque tout le texte : l'octet est le code du caractère, sans passer par l'encodeur.
      const code = source.charCodeAt(i);
      if (code < 0x80) bytes.push(code);
      else bytes.push(...encoder.encode(source[i]));
    }
  }
  return Uint8Array.from(bytes);
}

/** En-tête encodé selon la RFC 2047 : =?UTF-8?B?…?= ou =?UTF-8?Q?…?=. */
function decodeWords(value: string): string {
  return value
    .replace(/\?=\s+=\?/g, '?==?')
    .replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (_, charset: string, encoding: string, text: string) =>
      decodeBytes(encoding.toLowerCase() === 'b' ? base64Bytes(text) : quotedPrintableBytes(text.replace(/_/g, ' ')), charset),
    );
}

/* ------------------------------- En-têtes ------------------------------- */

type Headers = ReadonlyMap<string, string>;

function parseHeaderBlock(block: string): Headers {
  const headers = new Map<string, string>();
  const unfolded = block.replace(/\n[ \t]+/g, ' ');
  for (const line of unfolded.split('\n')) {
    const m = /^([\w-]+)\s*:\s*(.*)$/.exec(line);
    if (m && !headers.has(m[1]!.toLowerCase())) headers.set(m[1]!.toLowerCase(), m[2]!.trim());
  }
  return headers;
}

function contentType(headers: Headers): { type: string; params: Record<string, string> } {
  const [type = 'text/plain', ...rest] = (headers.get('content-type') ?? 'text/plain').split(';');
  const params: Record<string, string> = {};
  for (const part of rest) {
    const m = /^\s*([\w-]+)\s*=\s*"?([^";]*)"?/.exec(part);
    if (m) params[m[1]!.toLowerCase()] = m[2]!;
  }
  return { type: type.trim().toLowerCase(), params };
}

/** Un expéditeur tient en quelques dizaines de caractères : au-delà, l'en-tête est tronqué. */
const MAX_ADDRESS = 500;

function splitAddress(value: string): { name: string; address: string } {
  const decoded = decodeWords(value.slice(0, MAX_ADDRESS));
  const angle = /^(.*?)<([^>]+)>/.exec(decoded);
  const address = (angle?.[2] ?? /[\w.+-]+@[\w.-]+\.\w+/.exec(decoded)?.[0] ?? '').trim().toLowerCase();
  const name = (angle ? angle[1]! : decoded.includes('@') ? '' : decoded).trim().replace(/^"|"$/g, '').trim();
  return { name, address };
}

/* --------------------------------- Corps --------------------------------- */

interface Part {
  type: string;
  text: string;
}

/** Au-delà, un e-mail est tronqué : un message normal pèse bien moins, pièces jointes comprises. */
export const MAX_EMAIL_CHARS = 2_000_000;
/** Imbrication des parties (multipart dans multipart…) ; un vrai message en compte deux ou trois. */
const MAX_DEPTH = 6;

function parsePart(headers: Headers, body: string, depth = 0): Part[] {
  const { type, params } = contentType(headers);
  if (type.startsWith('multipart/') && params.boundary) {
    if (depth >= MAX_DEPTH) return [];
    const delimiter = `--${params.boundary}`;
    return body
      .split(delimiter)
      .slice(1)
      .filter((chunk) => !chunk.startsWith('--'))
      .flatMap((chunk) => {
        const content = chunk.replace(/^\n/, '');
        const split = content.indexOf('\n\n');
        if (split === -1) return [];
        return parsePart(parseHeaderBlock(content.slice(0, split)), content.slice(split + 2), depth + 1);
      });
  }
  if (!type.startsWith('text/')) return [];
  const encoding = (headers.get('content-transfer-encoding') ?? '').toLowerCase();
  let text = body;
  if (encoding === 'base64') text = decodeBytes(base64Bytes(body), params.charset);
  else if (encoding === 'quoted-printable') text = decodeBytes(quotedPrintableBytes(body), params.charset);
  return [{ type, text: type === 'text/html' ? htmlToText(text) : text }];
}

/** Lignes citées (« > ») et messages précédents (« Le … a écrit : », « On … wrote: ») retirés. */
const REPLY_MARKER = /^(?:le\s.+a\s+[ée]crit\s*:|on\s.+wrote\s*:|-{2,}\s*(?:original message|message d.origine)\s*-{2,}|_{5,})\s*$/im;

function cleanBody(text: string): string {
  const marker = REPLY_MARKER.exec(text);
  const head = marker ? text.slice(0, marker.index) : text;
  return head
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('>'))
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_BODY);
}

/* -------------------------------- Dates -------------------------------- */

const MONTH_NAMES = MONTHS.flat().sort((a, b) => b.length - a.length).join('|');


/** Mois compté à partir de 0 (comme Date) : celui que renvoie monthIndex. */
const isoDay = (year: number, month: number, day: number) => isoDate(year, month + 1, day);

interface DayValue {
  day: string;
  /** Jour déjà passé : l'e-mail en parle sans doute au passé (« votre candidature du 3 mars »). */
  past: boolean;
}

/** Jour indiqué sans année : le prochain à partir du jour de référence. */
function upcoming(reference: string, month: number, day: number, year?: number): DayValue | null {
  const dated = year === undefined ? null : isoDay(year, month, day);
  if (year !== undefined) return dated === null ? null : { day: dated, past: dated < reference };
  const refYear = Number(reference.slice(0, 4));
  const sameYear = isoDay(refYear, month, day);
  if (sameYear === null) return null;
  if (sameYear >= reference) return { day: sameYear, past: false };
  const next = isoDay(refYear + 1, month, day);
  return next === null ? null : { day: next, past: true };
}

const relative = (reference: string, days: number): DayValue => ({ day: addDays(reference, days), past: false });

interface DayMatch {
  index: number;
  end: number;
  day: string;
  past: boolean;
}

function findDay(text: string, reference: string): DayMatch | null {
  const patterns: [RegExp, (m: RegExpExecArray) => DayValue | null][] = [
    [new RegExp(String.raw`\b(\d{1,2})(?:er|st|nd|rd|th)?\s+(${MONTH_NAMES})\b\.?(?:\s+(\d{4}))?`, 'g'),
      (m) => upcoming(reference, monthIndex(m[2]!), Number(m[1]), m[3] ? Number(m[3]) : undefined)],
    [new RegExp(String.raw`\b(${MONTH_NAMES})\b\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4}))?`, 'g'),
      (m) => upcoming(reference, monthIndex(m[1]!), Number(m[2]), m[3] ? Number(m[3]) : undefined)],
    [/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g, (m) => upcoming(reference, Number(m[2]) - 1, Number(m[1]), m[3] ? Number(m[3]) : undefined)],
    [/\b(apres-demain|apres demain)\b/g, () => relative(reference, 2)],
    [/\b(demain|tomorrow)\b/g, () => relative(reference, 1)],
  ];
  const found: DayMatch[] = [];
  for (const [pattern, toDay] of patterns) {
    for (const m of text.matchAll(pattern)) {
      const value = toDay(m as RegExpExecArray);
      if (value !== null) found.push({ index: m.index, end: m.index + m[0].length, ...value });
    }
  }
  // Le rendez-vous est à venir : un jour déjà passé (date de candidature…) ne sert qu'à défaut d'autre.
  const ordered = found.sort((a, b) => Number(a.past) - Number(b.past) || a.index - b.index);
  return ordered[0] ?? null;
}

function findTime(window: string): string | null {
  for (const m of window.matchAll(/\b(\d{1,2})(\s*(?:h|:)\s*(\d{2})?)?\s*(am|pm)?(?!\d)/g)) {
    if (!m[2] && !m[4]) continue;
    let hour = Number(m[1]);
    const minutes = Number(m[3] ?? 0);
    if (m[4] === 'pm' && hour < 12) hour += 12;
    if (m[4] === 'am' && hour === 12) hour = 0;
    if (hour > 23 || minutes > 59) continue;
    return `${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }
  return null;
}

/** Premier rendez-vous évoqué dans le texte : « jeudi 12 novembre à 14h30 », « on March 3 at 2 pm », « demain à 11h ». */
export function findMeeting(text: string, reference: string): string | null {
  const folded = foldText(text);
  const day = findDay(folded, reference);
  if (!day) return null;
  const time = findTime(folded.slice(day.end, day.end + 40)) ?? findTime(folded.slice(Math.max(0, day.index - 20), day.index));
  return time ? `${day.day}T${time}` : day.day;
}

function parseDateHeader(value: string | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) return toLocalISODate(parsed);
  const m = new RegExp(String.raw`\b(\d{1,2})\s+(${MONTH_NAMES})\.?\s+(\d{4})`).exec(foldText(value));
  return m ? isoDay(Number(m[3]), monthIndex(m[2]!), Number(m[1])) : null;
}

/* ------------------------------- Lecture ------------------------------- */

/** En-têtes propres aux fichiers .eml (« Date » et « To » existent aussi dans un e-mail copié en français). */
const MIME_HEADER = /^(from|subject|received|return-path|message-id|mime-version|content-type|delivered-to|reply-to)\s*:/im;
const PASTED_HEADER = /^(de|from|objet|subject|date|a|à|to|cc|envoye|envoyé|sent|expediteur|expéditeur)\s*:\s*(.*)$/i;

function fromHeaders(headers: Headers, body: string): ParsedEmail {
  const { name, address } = splitAddress(headers.get('from') ?? '');
  return {
    from: name,
    fromAddress: address,
    subject: decodeWords(headers.get('subject') ?? '').trim(),
    date: parseDateHeader(headers.get('date')),
    body: cleanBody(body),
  };
}

function parsePasted(text: string): ParsedEmail {
  const lines = text.split('\n');
  let start = 0;
  while (start < lines.length && lines[start]!.trim() === '') start += 1;
  const headers = new Map<string, string>();
  let i = start;
  for (; i < lines.length; i += 1) {
    const m = PASTED_HEADER.exec(lines[i]!.trim());
    if (!m) break;
    const key = foldText(m[1]!);
    const name = key === 'de' || key === 'expediteur' ? 'from' : key === 'objet' ? 'subject' : key === 'envoye' || key === 'sent' ? 'date' : key;
    if (!headers.has(name)) headers.set(name, m[2]!);
  }
  return fromHeaders(headers, lines.slice(i).join('\n'));
}

export function parseEmail(raw: string): ParsedEmail {
  const text = raw.slice(0, MAX_EMAIL_CHARS).replace(/\r\n?/g, '\n');
  const split = text.indexOf('\n\n');
  const block = split === -1 ? text : text.slice(0, split);
  const looksLikeMime = MIME_HEADER.test(block) && block.split('\n').every((line) => /^([\w-]+\s*:|[ \t])/.test(line) || line === '');
  if (!looksLikeMime) return parsePasted(text);
  const headers = parseHeaderBlock(block);
  const parts = parsePart(headers, split === -1 ? '' : text.slice(split + 2));
  const part = parts.find((p) => p.type === 'text/plain') ?? parts[0];
  return fromHeaders(headers, part?.text ?? '');
}

/* ------------------------------- Analyse ------------------------------- */

export type EmailKind = 'rejection' | 'offer' | 'test' | 'interview' | 'other';

export interface EmailAnalysis {
  kind: EmailKind;
  /** Candidature la plus probable, ou null sans indice suffisant. */
  applicationId: string | null;
  /** Candidatures évoquées, de la plus probable à la moins probable. */
  candidates: string[];
  eventType: ManualEventType;
  /** AAAA-MM-JJ, ou AAAA-MM-JJTHH:mm pour un rendez-vous dont l'heure est connue. */
  date: string;
  title: string;
  description: string;
  /** Étape que l'e-mail fait atteindre, si l'on peut le dire. */
  phase: Phase | null;
}

/** Expressions repérées (sans accents ni ponctuation), de la plus décisive à la moins décisive. */
const KINDS: readonly [EmailKind, readonly string[]][] = [
  ['rejection', ['malheureusement', 'ne donnerons pas suite', 'pas donner suite', 'pas ete retenue', 'pas ete retenu', 'pas retenu', 'pas retenue',
    'autre candidat', 'autres candidats', 'regrettons', 'unfortunately', 'not to move forward', 'not moving forward', 'move forward with other',
    'other candidates', 'not been successful', 'will not be progressing', 'not be proceeding', 'poste a ete pourvu', 'position has been filled']],
  ['offer', ['pleased to offer', 'happy to offer', 'offer letter', 'proposition de stage', 'proposition d embauche', 'promesse d embauche',
    'plaisir de vous accueillir', 'offer you the', 'convention de stage']],
  ['test', ['test technique', 'etude de cas', 'case study', 'coding challenge', 'exercice technique', 'cas pratique', 'assessment', 'codingame',
    'hackerrank', 'take home', 'test en ligne', 'online test', 'technical test']],
  // « Votre candidature a été retenue » annonce le plus souvent l'étape suivante : un entretien.
  ['interview', ['entretien', 'interview', 'rencontrer', 'echange telephonique', 'visio', 'disponibilites', 'availability',
    'creneau', 'calendly', 'rendez vous', 'phone call', 'video call', 'appel telephonique', 'votre candidature a ete retenue']],
];

const PHASES_BY_KIND: Readonly<Record<EmailKind, Phase | null>> = {
  rejection: 'rejected', offer: 'offer', test: 'responded', interview: 'interview', other: null,
};

const DEFAULT_TITLES: Readonly<Record<EmailKind, string>> = {
  rejection: 'Refus', offer: 'Proposition reçue', test: 'Test ou étude de cas', interview: 'Entretien', other: 'E-mail reçu',
};

/** Messageries et outils de recrutement : leur domaine ne dit rien de l'entreprise. */
const GENERIC_DOMAINS = /(^|\.)(gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|proton|protonmail|orange|free|sfr|laposte|wanadoo|gmx|aol|greenhouse|lever|workday|myworkdayjobs|smartrecruiters|teamtailor|welcometothejungle|linkedin|indeed|jobteaser|hellowork|apec|recruitee|workable|jobvite|taleo|successfactors|flatchr|talentsoft)\./;

function classify(text: string): EmailKind {
  const contains = phraseFinder(text);
  return KINDS.find(([, phrases]) => phrases.some(contains))?.[0] ?? 'other';
}

const domainOf = (address: string) => address.split('@')[1]?.toLowerCase() ?? '';

/** « rh@careers.ondine-eau.fr » → « ondine eau » : le nom du domaine, sans extension ni sous-domaine. */
function domainName(domain: string): string {
  const parts = domain.split('.');
  const name = parts.length >= 3 && parts.at(-2)!.length <= 3 ? parts.at(-3) : parts.at(-2);
  return normalizeText(name ?? '');
}

type Finder = (phrase: string) => boolean;

function relevance(app: Application, email: ParsedEmail, inSubject: Finder, inBody: Finder): number {
  let score = 0;
  const domain = domainOf(email.fromAddress);
  if (domain !== '' && !GENERIC_DOMAINS.test(`.${domain}`)) {
    const company = normalizeText(app.company);
    const name = domainName(domain);
    if (app.contactEmail.toLowerCase() === email.fromAddress) score += 8;
    else if (domainOf(app.contactEmail) === domain) score += 6;
    if (name !== '' && (name === company || name.replace(/ /g, '') === company.replace(/ /g, ''))) score += 5;
    try {
      if (name !== '' && app.url && new URL(app.url).hostname.includes(name.replace(/ /g, '-'))) score += 3;
    } catch {
      // lien invalide : pas d'indice
    }
  }
  if (inSubject(app.company)) score += 4;
  else if (inBody(app.company)) score += 3;
  if (app.position && inSubject(app.position)) score += 1;
  return score;
}

const MIN_RELEVANCE = 3;

export function analyzeEmail(email: ParsedEmail, applications: readonly Application[], today: string, lang: Language = 'fr'): EmailAnalysis {
  const tr = translator(lang);
  const kind = classify(`${email.subject}\n${email.body}`);
  const inSubject = phraseFinder(email.subject);
  const inBody = phraseFinder(email.body);
  const ranked = applications
    .map((app) => ({ id: app.id, score: relevance(app, email, inSubject, inBody) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  const received = email.date ?? today;
  const meeting = kind === 'interview' ? findMeeting(`${email.subject}\n${email.body}`, received) : null;
  return {
    kind,
    applicationId: ranked[0] && ranked[0].score >= MIN_RELEVANCE ? ranked[0].id : null,
    candidates: ranked.map((r) => r.id),
    eventType: kind === 'interview' ? 'interview' : 'email',
    date: meeting ?? received,
    title: (email.subject || tr(DEFAULT_TITLES[kind])).slice(0, 200),
    description: email.body,
    phase: PHASES_BY_KIND[kind],
  };
}
