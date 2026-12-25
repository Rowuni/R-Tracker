import { daysBetween, timestampToLocalDate } from './dates';
import type { Text } from './i18n';
import type { Pipeline } from './pipeline';
import type { Application, ApplicationEvent } from './schema';
import { applicationOutcomes } from './stats';
import { duplicateKey, foldText, normalizeText } from './text';

/** « scam » : la page de conseils de France Travail est proposée. */
export interface CautionSignal {
  id: string;
  kind: 'history' | 'scam';
  text: Text;
}

const REPOST_DAYS = 21;
const SILENT_DAYS = 30;

/** Orange, Free et La Poste recrutent aussi : seules leurs adresses grand public comptent. */
const FREE_MAIL = /[\w.+-]+@(?:(?:gmail|googlemail|outlook|hotmail|live|yahoo|ymail|proton|protonmail|gmx)\.[a-z]{2,}|laposte\.net|orange\.fr|free\.fr)\b/;

interface Cue {
  id: string;
  key: string;
  pattern: RegExp;
  /** Le signe est déjà une négation (« sans entretien »). */
  negative?: boolean;
}

/** Signes listés par France Travail, cherchés dans un texte sans accents ni majuscules. */
const CUES: readonly Cue[] = [
  {
    id: 'money', key: 'L’annonce parle de frais à votre charge',
    pattern: /frais (?:de dossier|d.inscription)(?![^.\n]{0,40}(?:pris|offert|gratuit|rembours))|frais [^.\n]{0,30}a (?:votre charge|regler|payer|avancer)|(?:payer|avancer|regler|acheter) (?:votre|vos) (?:formation|materiel|equipement|dossier|frais)|(?:processing|registration|application) fees?|pay for your (?:training|equipment)/,
  },
  {
    id: 'bank', key: 'L’annonce demande vos coordonnées bancaires',
    pattern: /(?:envoy|fourni|transme|communiqu|joind|send|provide)[^.\n]{0,60}\b(?:rib|iban|coordonnees bancaires|bank (?:account )?details)\b/,
  },
  {
    id: 'messaging', key: 'Le contact se fait par messagerie privée',
    pattern: /(?:contact|ecri|postul|candidat|repond|apply|text us)[^.\n]{0,60}\b(?:sur|par|via|on|by|through) (?:whatsapp|telegram)\b|\b(?:whatsapp|telegram)\b[^.\n]{0,20}\+?\d{2}/,
  },
  {
    id: 'no-interview', negative: true, key: 'L’embauche est annoncée sans entretien',
    pattern: /(?:sans|aucun) entretien|(?:no|without(?: an?)?) interview/,
  },
  {
    id: 'pressure', key: 'L’annonce pousse à répondre tout de suite',
    pattern: /reponse immediate|repond(?:ez|re) (?:vite|immediatement|aujourd.hui)|places? limitees?|respond immediately|act (?:now|fast)/,
  },
  {
    id: 'easy-money', key: 'L’annonce promet un gain facile',
    pattern: /argent facile|gagnez (?:jusqu|facilement)|revenus? (?:illimites?|garantis?)|earn up to|easy money/,
  },
];

const NEGATION = /\b(?:aucune?s?|pas|sans|jamais|no|not|never|without)\b[^.\n]{0,25}$/;

function mentions(text: string, { pattern, negative }: Cue): boolean {
  for (const match of text.matchAll(new RegExp(pattern, 'g'))) {
    if (negative || !NEGATION.test(text.slice(0, match.index))) return true;
  }
  return false;
}

function scamSignals(app: Application): CautionSignal[] {
  const text = foldText([app.position, app.salary, app.notes].join('\n'));
  const signals = CUES.filter((cue) => mentions(text, cue)).map(({ id, key }): CautionSignal => ({ id, kind: 'scam', text: { key, args: [] } }));
  if (FREE_MAIL.test(foldText(`${app.contactEmail}\n${app.notes}`))) {
    signals.push({ id: 'free-mail', kind: 'scam', text: { key: 'L’adresse de contact est une messagerie personnelle', args: [] } });
  }
  return signals;
}

function historySignals(
  app: Application, applications: readonly Application[], events: readonly ApplicationEvent[], today: string, pipeline: Pipeline,
): CautionSignal[] {
  const company = normalizeText(app.company);
  const others = applications.filter((a) => a.id !== app.id && normalizeText(a.company) === company);
  const signals: CautionSignal[] = [];

  const offer = duplicateKey(app.company, app.position);
  const earlier = app.position === '' ? [] : others.filter((a) => duplicateKey(a.company, a.position) === offer);
  const oldest = Math.max(0, ...earlier.map((a) => daysBetween(timestampToLocalDate(a.createdAt), timestampToLocalDate(app.createdAt))));
  if (oldest >= REPOST_DAYS) signals.push({ id: 'reposted', kind: 'history', text: { key: 'Même poste déjà vu {0} jours plus tôt', args: [oldest] } });

  const outcomes = applicationOutcomes(others, events, pipeline);
  const silent = outcomes.filter((o) => {
    const { appliedAt, status } = o.application;
    return pipeline.phaseOf(status) === 'ghosted' || (appliedAt !== null && daysBetween(appliedAt, today) >= SILENT_DAYS);
  });
  if (silent.length > 0 && outcomes.every((o) => !o.responded)) {
    signals.push({ id: 'silent', kind: 'history', text: { key: 'Cette entreprise ne vous a pas répondu les fois précédentes ({0})', args: [silent.length] } });
  }
  return signals;
}

/** Des points à vérifier, jamais un verdict : une offre sérieuse peut en cumuler. */
export function cautionSignals(
  app: Application, applications: readonly Application[], events: readonly ApplicationEvent[], today: string, pipeline: Pipeline,
): CautionSignal[] {
  return [...historySignals(app, applications, events, today, pipeline), ...scamSignals(app)];
}
