import { CONTACT_EMAIL, REPOSITORY_URL } from '@/lib/project';

export interface BugReport {
  /** Ce que le joueur a écrit. */
  what: string;
  version: string;
  system: string;
  /** Mesures du jeu, sans rien du suivi : ni entreprise, ni poste. */
  details: string;
}

/** Au-delà, certains navigateurs et logiciels de messagerie coupent l'adresse. */
const MAX_TEXT = 1500;

export const reportText = ({ what, version, system, details }: BugReport): string => [what.trim(), '', `R-Tracker ${version}, R-Tracker City`, system, details].join('\n').trim();

/** Formulaire de bug du dépôt, déjà rempli : les noms sont ceux de `.github/ISSUE_TEMPLATE/bug_report.yml`. */
export function issueUrl({ what, version, system, details }: BugReport): string {
  const fields = { template: 'bug_report.yml', title: 'Jeu : ', what: what.trim().slice(0, MAX_TEXT), version, system, logs: details };
  return `${REPOSITORY_URL}/issues/new?${new URLSearchParams(fields).toString()}`;
}

/** Message prêt à partir : aucun compte n'est nécessaire. */
export const mailUrl = (report: BugReport): string =>
  `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`R-Tracker ${report.version} : bug dans le jeu`)}&body=${encodeURIComponent(reportText({ ...report, what: report.what.slice(0, MAX_TEXT) }))}`;

/** « Windows, Chrome 142 » : assez pour reproduire, sans l'empreinte complète du navigateur. */
export function systemName(agent: string): string {
  const os = /Windows/.test(agent) ? 'Windows' : /Mac OS/.test(agent) ? 'macOS' : /Linux/.test(agent) ? 'Linux' : '';
  const browser = /(Electron|Edg|Firefox|Chrome)\/(\d+)/.exec(agent.replace(/.*(?=Electron\/|Edg\/)/, ''));
  return [os, browser && `${browser[1].replace('Edg', 'Edge')} ${browser[2]}`].filter(Boolean).join(', ');
}
