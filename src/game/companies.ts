import type { Phase, Pipeline, Tone } from '@shared/pipeline';
import type { Application } from '@shared/schema';
import { normalizeText } from '@shared/text';
import { brandOf, type Brand } from './brands';
import { industryOf, type Industry } from './industries';
import { placeOfCompany, type Locality } from './places';

export interface Company {
  key: string;
  name: string;
  /** Ses candidatures en cours, un bureau chacune. */
  applications: readonly Application[];
  /** Celles qu'elle a refusées : l'accueil garde les dossiers. */
  rejected: readonly Application[];
  /** Celles que vous avez abandonnées, rangées au même endroit. */
  abandoned: readonly Application[];
  /** L'étape la plus avancée de ses candidatures : elle décide de la pancarte. */
  phase: Phase;
  tone: Tone;
  /** Colonne de cette étape dans le pipeline. */
  status: string;
  /** Plus aucune nouvelle des candidatures en cours : personne à l'accueil. Un ancien refus n'y change rien. */
  silent: boolean;
  /** Son secteur, s'il se devine : il donne sa forme au bâtiment. */
  industry: Industry | null;
  /** L'entreprise connue qui porte ce nom : elle a son propre bâtiment. */
  brand?: Brand | null;
  /** Son lieu : il donne son nom à la rue. */
  place: Locality;
}

const RANK: readonly Phase[] = ['accepted', 'offer', 'interview', 'responded', 'sent', 'prospect', 'ghosted', 'rejected', 'withdrawn'];

/** Plus rien en cours : que des refus et des abandons. */
export const isOver = ({ applications }: Company): boolean => applications.length === 0;

/** Une première candidature refusée ou abandonnée ouvre le pont vers l'autre île. */
export const hasClosedFile = (companies: readonly Company[]): boolean => companies.some(({ rejected, abandoned }) => rejected.length + abandoned.length > 0);

/** Une entreprise par bâtiment, les plus anciennes près du centre. `unanswered` : candidatures sans nouvelles depuis trop longtemps. `branded` : les entreprises connues ont leur propre bâtiment. */
export function groupCompanies(applications: readonly Application[], pipeline: Pipeline, unanswered: ReadonlySet<string> = new Set(), branded = false): Company[] {
  const groups = new Map<string, Application[]>();
  // Comparaison simple : ce sont des dates ISO, et il peut y en avoir des dizaines de milliers.
  const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  for (const app of [...applications].sort((a, b) => compare(a.createdAt, b.createdAt) || compare(a.id, b.id))) {
    const key = normalizeText(app.company) || app.company;
    const group = groups.get(key);
    if (group) group.push(app);
    else groups.set(key, [app]);
  }
  return [...groups].map(([key, apps]) => {
    const rank = (app: Application) => RANK.indexOf(pipeline.phaseOf(app.status));
    // À étape égale, la colonne la plus à droite dans le pipeline est la plus avancée.
    const sorted = [...apps].sort((a, b) => rank(a) - rank(b) || pipeline.rank(b.status) - pipeline.rank(a.status));
    const { status } = sorted[0];
    const inPhase = (phase: Phase) => sorted.filter((app) => pipeline.phaseOf(app.status) === phase);
    const [rejected, abandoned] = [inPhase('rejected'), inPhase('withdrawn')];
    const current = sorted.filter((app) => !rejected.includes(app) && !abandoned.includes(app));
    const silent = current.length > 0 && current.every((app) => pipeline.phaseOf(app.status) === 'ghosted' || unanswered.has(app.id));
    const brand = branded ? brandOf(apps[0].company) : null;
    return { key, name: apps[0].company, brand, applications: current, silent, rejected, abandoned, phase: pipeline.phaseOf(status), tone: pipeline.get(status).tone, status, industry: industryOf(apps[0].company, apps), place: placeOfCompany(apps) };
  });
}
