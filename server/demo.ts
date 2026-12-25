import { addDays, toLocalISODate } from '../shared/dates';
import { translate, type Language } from '../shared/i18n';
import { DEFAULT_COLUMNS, SUGGESTED_COLUMNS, type PipelineColumn } from '../shared/pipeline';
import { DEFAULT_PROFILE, type SearchProfile } from '../shared/profile';
import { APPLICATION_DEFAULTS, BACKUP_VERSION, type Application, type ApplicationEvent, type Backup, type Contact, type Debrief } from '../shared/schema';
import { DEMO_EN } from './demo-en';

const CASE_STUDY: PipelineColumn = {
  id: 'c-demo-case', label: 'Étude de cas', description: 'Exercice à rendre à l’entreprise', tone: 'orange', phase: 'responded', position: 0, archived: false,
};

const OFFER_COLUMN = SUGGESTED_COLUMNS.find((c) => c.id === 'offer') as PipelineColumn;

const COLUMNS: readonly PipelineColumn[] = [
  ...DEFAULT_COLUMNS.slice(0, 4), CASE_STUDY, DEFAULT_COLUMNS[4], OFFER_COLUMN, ...DEFAULT_COLUMNS.slice(5),
].map((column, position) => ({ ...column, position }));

const TRIAGED: Readonly<Record<string, number>> = { Verdanta: 3, 'Boréal Labs': 2, 'Quartz Finance': 1, 'Mirabelle Santé': 0, 'Sextant Logistique': 1 };

const PROFILE: SearchProfile = {
  ...DEFAULT_PROFILE,
  background: 'Master 2 informatique, un stage de 4 mois en développement web',
  roles: ['Data engineer', 'Développeur backend'],
  city: 'Lyon',
  transports: ['bike', 'transit'],
  maxTravelMinutes: 45,
  workModes: ['hybrid', 'remote'],
  startDate: 'Mars',
  duration: '6 mois',
  sectors: ['Énergie', 'Santé'],
  languages: ['Français', 'Anglais'],
  weights: { ...DEFAULT_PROFILE.weights, sectors: 1 },
};

interface Offer extends Partial<Omit<Application, 'id' | 'createdAt' | 'updatedAt' | 'appliedAt' | 'deadline'>> {
  company: string;
  position: string;
  status: string;
  /** Envoyée il y a N jours. */
  sent?: number;
  /** Autres étapes franchies : [colonne, il y a N jours]. */
  path?: [string, number][];
  /** Date limite de candidature dans N jours. */
  due?: number;
}

const OFFERS: readonly Offer[] = [
  { company: 'Solène Énergie', position: 'Stage Data engineer', status: 'to_sort', interest: 4.5, location: 'Lyon', workMode: 'hybrid', salary: '1 300 €/mois', duration: '6 mois', source: 'Recherche IA', tags: ['Python', 'Airflow'], notes: 'Pipelines de données de production solaire, équipe de six personnes.\n\nPoints forts : métier et secteur recherchés, deux jours de télétravail.\nÀ vérifier : date de début annoncée en février.' },
  { company: 'Clinéo', position: 'Stage Développement backend', status: 'to_sort', due: 12, interest: 4, location: 'Grenoble', workMode: 'hybrid', source: 'Recherche IA', tags: ['Python', 'Santé'], notes: 'API de suivi de patients, encadrement par deux développeurs.' },
  { company: 'Atelier Numa', position: 'Stage Développement web', status: 'to_sort', interest: 2.5, location: 'Paris', workMode: 'onsite', source: 'Recherche IA', notes: 'Sites vitrines, peu de données.' },
  { company: 'Fluvio Transport', position: 'Stage Data analyst', status: 'to_sort', interest: 3, location: 'Lyon', workMode: 'onsite', source: 'Recherche IA', tags: ['SQL'], notes: 'Débutants acceptés. Places limitées : écrivez-nous sur WhatsApp et joignez votre RIB à votre CV.' },
  { company: 'Verdanta', position: 'Candidature spontanée', status: 'idea', interest: 4, location: 'Annecy', source: 'Salon étudiant', notes: 'Rencontrés au forum de l’école, équipe data en création.' },
  { company: 'Boréal Labs', position: 'Stage Recherche appliquée', status: 'idea', interest: 3.5, location: 'Grenoble', tags: ['Recherche'] },
  { company: 'Quartz Finance', position: 'Stage Data engineer', status: 'to_apply', due: 4, interest: 4, location: 'Lyon', workMode: 'hybrid', salary: '1 500 €/mois', source: 'LinkedIn', tags: ['SQL', 'Cloud'] },
  { company: 'Mirabelle Santé', position: 'Stage Ingénierie logicielle', status: 'to_apply', interest: 4.5, location: 'Télétravail', workMode: 'remote', source: 'Welcome to the Jungle' },
  { company: 'Octave Musique', position: 'Stage Backend', status: 'applied', sent: 16, interest: 4, location: 'Lyon', workMode: 'hybrid', source: 'Welcome to the Jungle', tags: ['Python'] },
  { company: 'Hélio Mobilité', position: 'Stage Data engineer', status: 'applied', sent: 33, interest: 3.5, location: 'Villeurbanne', source: 'LinkedIn', contactName: 'Service recrutement' },
  { company: 'Carmin Studio', position: 'Stage Développement', status: 'applied', sent: 5, interest: 3, location: 'Lyon', source: 'Site de l’entreprise' },
  { company: 'Pivoine Assurances', position: 'Stage Data', status: 'applied', sent: 2, interest: 3, location: 'Lyon', workMode: 'onsite', source: 'LinkedIn' },
  { company: 'Nimbus Cloud', position: 'Stage Plateforme', status: CASE_STUDY.id, sent: 20, interest: 4, location: 'Télétravail', workMode: 'remote', source: 'Réseau', path: [[CASE_STUDY.id, 8]], tags: ['Cloud'] },
  { company: 'Talweg', position: 'Stage Données géographiques', status: CASE_STUDY.id, sent: 25, interest: 4.5, location: 'Grenoble', source: 'Site de l’entreprise', path: [[CASE_STUDY.id, 4]] },
  { company: 'Ondine Eau', position: 'Stage Data engineer', status: 'interview', sent: 30, interest: 5, location: 'Lyon', workMode: 'hybrid', salary: '1 400 €/mois', source: 'Réseau', path: [['interview', 6]], tags: ['Python', 'SQL'] },
  { company: 'Grenat Robotique', position: 'Stage Logiciel embarqué', status: 'interview', sent: 34, interest: 3.5, location: 'Saint-Étienne', source: 'LinkedIn', path: [[CASE_STUDY.id, 22], ['interview', 9]] },
  { company: 'Ligne Claire', position: 'Stage Développement backend', status: 'offer', sent: 48, interest: 4, location: 'Lyon', workMode: 'hybrid', salary: '1 250 €/mois', source: 'Welcome to the Jungle', path: [['interview', 30], ['offer', 3]] },
  { company: 'Basalte Conseil', position: 'Stage Consultant data', status: 'rejected', sent: 40, interest: 2.5, location: 'Lyon', source: 'LinkedIn', path: [['rejected', 27]] },
  { company: 'Iris Média', position: 'Stage Data', status: 'rejected', sent: 52, interest: 3, location: 'Paris', source: 'LinkedIn', path: [['interview', 41], ['rejected', 33]] },
  { company: 'Garance Textile', position: 'Stage Data', status: 'rejected', sent: 60, interest: 2.5, location: 'Roubaix', source: 'LinkedIn', path: [['rejected', 51]] },
  { company: 'Opaline Énergie', position: 'Stage Data analyst', status: 'rejected', sent: 57, interest: 3, location: 'Lyon', source: 'Site de l’entreprise', path: [['rejected', 42]] },
  { company: 'Cobalt Industrie', position: 'Stage Développement', status: 'rejected', sent: 55, interest: 3, location: 'Saint-Étienne', source: 'LinkedIn', path: [['rejected', 47]] },
  { company: 'Sextant Logistique', position: 'Stage BI', status: 'rejected', interest: 2, location: 'Marseille', source: 'Recherche IA', notes: 'Écartée au tri : trop loin.' },
];

interface DemoDebrief extends Pick<Debrief, 'kind' | 'questions' | 'salary' | 'feeling' | 'notes'> {
  company: string;
  daysAgo: number;
}

const DEBRIEFS: readonly DemoDebrief[] = [
  {
    company: 'Grenat Robotique', daysAgo: 9, kind: 'interview', feeling: 3, salary: '1 200 €/mois',
    questions: 'Présentez-vous en deux minutes.\nPourquoi notre entreprise ?\nRacontez un problème difficile que vous avez résolu.',
    notes: 'Équipe de huit, beaucoup de C++. Préparer un exemple de projet embarqué.',
  },
  {
    company: 'Iris Média', daysAgo: 41, kind: 'interview', feeling: 2, salary: '',
    questions: 'Pourquoi notre entreprise ?\nComment vérifiez-vous la qualité d’un jeu de données ?\nOù vous voyez-vous dans trois ans ?',
    notes: 'Trop vague sur mes projets : donner des chiffres la prochaine fois.',
  },
];

interface DemoContact extends Pick<Contact, 'name' | 'role' | 'company' | 'email' | 'notes'> {
  linkedTo: string[];
  last: number;
  next: number | null;
}

const CONTACTS: readonly DemoContact[] = [
  { name: 'Lina Morel', role: 'Data engineer', company: 'Ondine Eau', email: 'lina.morel@ondine-eau.example', notes: 'Rencontrée au forum de l’école.', linkedTo: ['Ondine Eau'], last: 30, next: null },
  { name: 'Hugo Ferrand', role: 'Chargé de recrutement', company: 'Verdanta', email: 'hugo.ferrand@verdanta.example', notes: 'L’équipe data se crée au printemps.', linkedTo: ['Verdanta'], last: 45, next: 0 },
  { name: 'Inès Caron', role: 'Consultante', company: 'Cabinet Aster', email: 'ines.caron@aster.example', notes: 'Suit deux de mes candidatures.', linkedTo: ['Nimbus Cloud', 'Ligne Claire'], last: 12, next: 9 },
];

const ANSWERS: readonly { label: string; text: string }[] = [
  { label: 'Disponibilité', text: 'Disponible à partir de mars, pour un stage de six mois à temps plein.' },
  { label: 'Présentation', text: 'En master 2 informatique, je cherche un stage de fin d’études en data engineering. J’ai déjà passé quatre mois en développement web, et j’aime rendre des données fiables et faciles à utiliser.' },
  { label: 'Portfolio', text: 'https://portfolio.example' },
];

function slug(company: string): string {
  return company.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z]+/g, '-');
}

function demoTranslator(lang: Language): (text: string) => string {
  return lang === 'fr' ? (text) => text : (text) => DEMO_EN[text] ?? translate(lang, text);
}

function localizeOffer(offer: Offer, tr: (text: string) => string): Offer {
  const localized: Offer = { ...offer, position: tr(offer.position) };
  for (const key of ['location', 'salary', 'duration', 'source', 'contactName', 'notes'] as const) {
    const value = offer[key];
    if (value) localized[key] = tr(value);
  }
  if (offer.tags) localized.tags = offer.tags.map(tr);
  return localized;
}

export function demoBackup(now: Date, lang: Language = 'fr'): Backup {
  const tr = demoTranslator(lang);
  const columns = COLUMNS.map((c) => ({ ...c, label: tr(c.label), description: tr(c.description) }));
  const offers = OFFERS.map((offer) => localizeOffer(offer, tr));
  const today = toLocalISODate(now);
  const ago = (days: number) => addDays(today, -days);
  const stamp = (days: number, index: number) => new Date(now.getTime() - days * 86_400_000 - index * 60_000).toISOString();

  const applications = offers.map(({ sent, path = [], due, ...offer }, i): Application => ({
    ...APPLICATION_DEFAULTS,
    url: `https://${slug(offer.company)}.example/offres/${i + 1}`,
    deadline: due === undefined ? null : addDays(today, due),
    ...offer,
    id: `demo-${i + 1}`,
    appliedAt: sent === undefined ? null : ago(sent),
    createdAt: stamp((sent ?? 1) + 1, i),
    updatedAt: stamp(path.at(-1)?.[1] ?? sent ?? 1, i),
  }));
  const planned = applications.map((a) =>
    a.company === 'Talweg' ? { ...a, nextActionAt: addDays(today, 1), nextAction: tr('Rendre l’étude de cas') } : a,
  );

  const steps = OFFERS.flatMap(({ sent, path = [] }, i) => {
    const all: [string, number][] = sent === undefined ? [] : [['applied', sent], ...path];
    return all.map(([to, days], step): ApplicationEvent => ({
      id: `demo-${i + 1}-${step}`, applicationId: `demo-${i + 1}`, type: 'status_change', date: ago(days), title: `${translate(lang, 'Statut : {0}', columns.find((c) => c.id === to)?.label)}`,
      description: '', fromStatus: step === 0 ? 'to_apply' : all[step - 1][0], toStatus: to, createdAt: stamp(days, i),
    }));
  });
  const idOf = (company: string) => planned.find((a) => a.company === company)?.id ?? '';
  const triaged = Object.entries(TRIAGED).map(([company, days], i): ApplicationEvent => {
    const app = planned.find((a) => a.company === company) as Application;
    const label = (id: string) => columns.find((c) => c.id === id)?.label;
    return {
      id: `demo-t${i + 1}`, applicationId: app.id, type: 'status_change', date: ago(days), title: `${label('to_sort')} → ${label(app.status)}`,
      description: '', fromStatus: 'to_sort', toStatus: app.status, createdAt: stamp(days, i),
    };
  });
  const interview = (id: string, company: string, inDays: number, time: string, title: string): ApplicationEvent => ({
    id, applicationId: idOf(company), type: 'interview', date: `${addDays(today, inDays)}T${time}`, title: tr(title), description: '',
    fromStatus: null, toStatus: null, createdAt: stamp(2, 0),
  });

  return {
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    applications: planned,
    events: [...steps, ...triaged, interview('demo-i1', 'Ondine Eau', 2, '14:00', 'Entretien technique'), interview('demo-i2', 'Grenat Robotique', 5, '10:30', 'Rencontre avec l’équipe')],
    columns,
    profile: {
      ...PROFILE,
      background: tr(PROFILE.background),
      roles: PROFILE.roles.map(tr),
      startDate: tr(PROFILE.startDate),
      duration: tr(PROFILE.duration),
      sectors: PROFILE.sectors.map(tr),
      languages: PROFILE.languages.map(tr),
    },
    debriefs: DEBRIEFS.map(({ company, daysAgo, ...debrief }, i): Debrief => ({
      ...debrief, id: `demo-d${i + 1}`, applicationId: idOf(company), date: ago(daysAgo), answerBy: null, createdAt: stamp(daysAgo, i),
      salary: debrief.salary && tr(debrief.salary), questions: tr(debrief.questions), notes: tr(debrief.notes),
    })),
    contacts: CONTACTS.map(({ linkedTo, last, next, ...contact }, i): Contact => ({
      ...contact, id: `demo-p${i + 1}`, role: tr(contact.role), notes: tr(contact.notes), phone: '', link: '',
      lastContactAt: ago(last), nextContactAt: next === null ? null : addDays(today, next), applicationIds: linkedTo.map(idOf), createdAt: stamp(last, i),
    })),
    answers: ANSWERS.map(({ label, text }, i) => ({ id: `demo-a${i + 1}`, label: tr(label), text: tr(text) })),
    settings: { followUpDays: 10, weeklyGoal: 5, weeklyTriageGoal: 15, language: lang },
  };
}
