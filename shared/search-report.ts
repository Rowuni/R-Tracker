/**
 * Relevé de démarches pour France Travail. Aucun format n'est imposé : la recherche se justifie
 * « par tout moyen », pièces à l'appui. Le document est lu par un conseiller : toujours en français,
 * et sans rien de personnel (notes, contacts, salaire, titres d'événements).
 */

import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { formatDateInput, isValidISODate } from './dates';
import type { Phase, Pipeline } from './pipeline';
import type { Application, ApplicationEvent, EventType } from './schema';
import { isSent } from './stats';

export interface ReportPeriod {
  from: string;
  to: string;
}

export interface ReportIdentity {
  name: string;
  identifier: string;
}

export interface ReportLine {
  date: string;
  action: string;
  company: string;
  position: string;
  url: string;
  source: string;
  location: string;
  outcome: string;
}

export interface ReportCounts {
  applications: number;
  followUps: number;
  exchanges: number;
  interviews: number;
}

export interface SearchReport {
  lines: ReportLine[];
  counts: ReportCounts;
  /** Envoyées, mais sans date de candidature : impossibles à placer dans la période. */
  undated: number;
  /** Datées dans la période, mais revenues en prospection : l'envoi n'est pas certain. */
  returned: number;
}

const SENT = { label: 'Candidature envoyée', count: 'applications' } as const;

/** Les autres types sont internes au suivi, ou trop libres pour être montrés. */
const ACTIONS: Partial<Record<EventType, { label: string; count: keyof ReportCounts }>> = {
  follow_up: { label: 'Relance', count: 'followUps' },
  email: { label: 'Échange par e-mail', count: 'exchanges' },
  call: { label: 'Échange téléphonique', count: 'exchanges' },
  interview: { label: 'Entretien', count: 'interviews' },
};

/** La phase, pas le nom de la colonne : il est choisi par l'utilisateur et peut être personnel. */
const OUTCOMES: Readonly<Record<Phase, string>> = {
  prospect: '',
  sent: 'En attente de réponse',
  responded: 'Réponse reçue',
  interview: 'Entretien',
  offer: 'Proposition reçue',
  accepted: 'Proposition acceptée',
  rejected: 'Refus',
  ghosted: 'Sans réponse',
  // Sert aussi à classer une candidature restée sans nouvelles : ne pas dire que le candidat l'a retirée.
  withdrawn: 'Candidature sans suite',
};

export function periodProblem({ from, to }: ReportPeriod): 'invalid' | 'reversed' | null {
  if (!isValidISODate(from) || !isValidISODate(to)) return 'invalid';
  return from > to ? 'reversed' : null;
}

export function buildSearchReport(
  applications: readonly Application[],
  events: readonly ApplicationEvent[],
  pipeline: Pipeline,
  period: ReportPeriod,
  /** AAAA-MM-JJTHH:mm : un entretien prévu ce soir n'a pas encore eu lieu. */
  now: string,
): SearchReport {
  const byId = new Map(applications.map((app) => [app.id, app]));
  const counts: ReportCounts = { applications: 0, followUps: 0, exchanges: 0, interviews: 0 };
  const lines: ReportLine[] = [];

  const isDone = (date: string) => {
    const day = date.slice(0, 10);
    return day >= period.from && day <= period.to && date <= now.slice(0, date.length);
  };
  const add = (app: Application, date: string, action: { label: string; count: keyof ReportCounts }) => {
    counts[action.count] += 1;
    lines.push({
      date: date.slice(0, 10),
      action: action.label,
      company: app.company,
      position: app.position,
      url: app.url,
      source: app.source,
      location: app.location,
      outcome: OUTCOMES[pipeline.phaseOf(app.status)],
    });
  };

  // Les candidatures d'abord : le tri est stable, elles restent devant à date égale.
  let returned = 0;
  for (const app of applications) {
    if (app.appliedAt === null || !isDone(app.appliedAt)) continue;
    if (pipeline.phaseOf(app.status) === 'prospect') returned += 1;
    else add(app, app.appliedAt, SENT);
  }
  for (const event of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    const app = byId.get(event.applicationId);
    const action = ACTIONS[event.type];
    if (app && action && isDone(event.date)) add(app, event.date, action);
  }

  return {
    lines: lines.sort((a, b) => a.date.localeCompare(b.date)),
    counts,
    undated: applications.filter((app) => app.appliedAt === null && isSent(app, pipeline)).length,
    returned,
  };
}

const frenchDate = (date: string) => formatDateInput(date, 'dmy');
const joined = (...parts: string[]) => parts.filter((part) => part !== '').join('\n');

/** Emojis avec leurs variantes, drapeaux et touches. La police du PDF n'a que ©, ®, ™ et ‼. */
const EMOJI = /(?![©®™‼])\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0e|\ufe0f|\u20e3/gu;

/** Sans les caractères que la police du PDF remplacerait par un carré vide. */
const printable = (text: string) => text.replace(EMOJI, '').replaceAll('\u202f', '\u00a0').replace(/ {2,}/g, ' ').trim();

function offerCell(line: ReportLine): TableCell {
  const company = printable(line.company);
  const position = printable(line.position) || (line.url ? 'Voir l’offre' : '');
  if (position === '') return { text: company, bold: true };
  return {
    stack: [
      { text: company, bold: true },
      line.url ? { text: position, link: line.url, decoration: 'underline' } : position,
    ],
  };
}

export function searchReportDocument(
  report: SearchReport,
  period: ReportPeriod,
  identity: ReportIdentity,
  today: string,
): TDocumentDefinitions {
  const { counts } = report;
  const name = printable(identity.name);
  const identifier = printable(identity.identifier);
  // Pas de « Entretiens : 0 » à côté d'une situation « Entretien » dont la date n'a pas été notée.
  const summary: [string, number][] = [
    ['Candidatures envoyées', counts.applications],
    ['Relances', counts.followUps],
    ['Échanges avec un employeur', counts.exchanges],
    ['Entretiens', counts.interviews],
  ];
  const header = ['Date', 'Démarche', 'Entreprise et poste', 'Moyen et lieu', 'Situation actuelle'];
  const content: Content[] = [
    { text: 'Relevé de démarches de recherche d’emploi', fontSize: 16, bold: true },
    { text: `Du ${frenchDate(period.from)} au ${frenchDate(period.to)}, établi le ${frenchDate(today)}`, fontSize: 11, margin: [0, 2, 0, 10] },
    ...(name ? [{ text: `Nom : ${name}` }] : []),
    ...(identifier ? [{ text: `Identifiant France Travail : ${identifier}` }] : []),
    { text: summary.filter(([, count]) => count > 0).map(([label, count]) => `${label} : ${count}`).join('   |   '), margin: [0, 10, 0, 10] },
    {
      table: {
        headerRows: 1,
        dontBreakRows: true,
        // Pas de « * » : un mot très long élargirait la colonne et pousserait les suivantes hors de la page.
        widths: [52, 95, 141, 105, 90],
        body: [
          header.map((text): TableCell => ({ text, bold: true, fillColor: '#eeeeee' })),
          ...report.lines.map((line): TableCell[] => [
            frenchDate(line.date), line.action, offerCell(line), joined(printable(line.source), printable(line.location)), line.outcome,
          ]),
        ],
      },
      layout: { hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => '#bbbbbb', paddingTop: () => 4, paddingBottom: () => 4 },
    },
  ];
  return {
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 48],
    info: { title: 'Relevé de démarches de recherche d’emploi' },
    language: 'fr',
    defaultStyle: { fontSize: 9 },
    content,
    footer: (page: number, pages: number): Content => ({ text: `${page} / ${pages}`, alignment: 'right', margin: [36, 12, 36, 0], fontSize: 7.5 }),
  };
}
