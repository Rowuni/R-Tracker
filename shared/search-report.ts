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
  /** Refusées ou abandonnées, sans date ni trace d'une mise à l'écart avant l'envoi : peut-être envoyées. */
  closedUndated: number;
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

const CLOSED: readonly Phase[] = ['rejected', 'withdrawn'];

/** Un refus sans date est souvent une offre écartée au tri : l'historique la montre passer de la prospection à la clôture. */
function countClosedUndated(applications: readonly Application[], events: readonly ApplicationEvent[], pipeline: Pipeline): number {
  const isClosed = (status: string) => CLOSED.includes(pipeline.phaseOf(status));
  const dismissed = new Set(
    events
      .filter((e) => e.type === 'status_change' && e.fromStatus !== null && e.toStatus !== null
        && pipeline.phaseOf(e.fromStatus) === 'prospect' && isClosed(e.toStatus))
      .map((e) => e.applicationId),
  );
  return applications.filter((app) => app.appliedAt === null && isClosed(app.status) && !dismissed.has(app.id)).length;
}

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
    closedUndated: countClosedUndated(applications, events, pipeline),
    returned,
  };
}

const frenchDate = (date: string) => formatDateInput(date, 'dmy');

export const REPORT_FONT_SIZE = 9;
const PAGE_WIDTH = 523;
const OFFER_WIDTH = 141;
const MEANS_WIDTH = 105;

export interface DrawnText {
  text: string;
  /** Largeur maximale, en points. */
  width: number;
  bold?: boolean;
  link?: string;
}

/** Dessine un texte que la police du PDF ne sait pas écrire. Fourni par l'interface : il faut un navigateur. */
export type DrawText = (drawn: DrawnText) => Content;

/** Emojis et leurs variantes, drapeaux, touches. Les flèches et les signes ©, ®, ™ et ‼ restent. */
const EMOJI = /(?![©®™‼\u2190-\u21ff\u2794-\u27be\u2b00-\u2b11])\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\ufe0f|\u200d)*|\p{Regional_Indicator}|\ufe0e|\ufe0f|\u20e3/gu;

const printable = (text: string) =>
  text.normalize('NFC').replace(EMOJI, '').replaceAll('\u202f', '\u00a0').replace(/ {2,}/g, ' ').trim();

/** Ce que Roboto, la police de pdfmake, sait écrire : latin, grec, cyrillique et ponctuation courante. */
const IN_FONT = /^[\n\x20-\x7e\u00a0-\u017f\u01a0\u01a1\u01af\u01b0\u0218-\u021b\u0386\u0388-\u038a\u038c\u038e-\u03a1\u03a3-\u03ce\u0400-\u0482\u048a-\u0513\u1ea0-\u1ef9\u2010\u2011\u2013-\u2015\u2018-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u203c\u20ac\u2116\u2122\u2212\u2248\u2260\u2264\u2265]*$/;

function textBlock(drawn: DrawnText, draw: DrawText): Content {
  const { text, bold, link } = drawn;
  if (!IN_FONT.test(text)) return draw(drawn);
  return link ? { text, link, bold, decoration: 'underline' } : { text, bold };
}

function offerCell(line: ReportLine, draw: DrawText): TableCell {
  const link = line.url || undefined;
  const position = printable(line.position) || (link ? 'Voir l’offre' : '');
  const company = textBlock({ text: printable(line.company), width: OFFER_WIDTH, bold: true }, draw);
  return { stack: position === '' ? [company] : [company, textBlock({ text: position, width: OFFER_WIDTH, link }, draw)] };
}

function meansCell(line: ReportLine, draw: DrawText): TableCell {
  const texts = [printable(line.source), printable(line.location)].filter((text) => text !== '');
  return { stack: texts.map((text) => textBlock({ text, width: MEANS_WIDTH }, draw)) };
}

export function searchReportDocument(
  report: SearchReport,
  period: ReportPeriod,
  identity: ReportIdentity,
  today: string,
  draw: DrawText,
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
    ...(name ? [textBlock({ text: `Nom : ${name}`, width: PAGE_WIDTH }, draw)] : []),
    ...(identifier ? [textBlock({ text: `Identifiant France Travail : ${identifier}`, width: PAGE_WIDTH }, draw)] : []),
    { text: summary.filter(([, count]) => count > 0).map(([label, count]) => `${label} : ${count}`).join('   |   '), margin: [0, 10, 0, 10] },
    {
      table: {
        headerRows: 1,
        dontBreakRows: true,
        // Pas de « * » : un mot très long élargirait la colonne et pousserait les suivantes hors de la page.
        widths: [52, 95, OFFER_WIDTH, MEANS_WIDTH, 90],
        body: [
          header.map((text): TableCell => ({ text, bold: true, fillColor: '#eeeeee' })),
          ...report.lines.map((line): TableCell[] => [
            frenchDate(line.date), line.action, offerCell(line, draw), meansCell(line, draw), line.outcome,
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
    defaultStyle: { fontSize: REPORT_FONT_SIZE },
    content,
    footer: (page: number, pages: number): Content => ({ text: `${page} / ${pages}`, alignment: 'right', margin: [36, 12, 36, 0], fontSize: 7.5 }),
  };
}
