import { addDays, toLocalISODate } from '../shared/dates';
import { translate, type Language } from '../shared/i18n';
import { DEFAULT_COLUMNS, NO_ANSWER_ID, SUGGESTED_COLUMNS, type PipelineColumn } from '../shared/pipeline';
import { APPLICATION_DEFAULTS, BACKUP_VERSION, type Application, type ApplicationEvent, type Backup } from '../shared/schema';
import { ISLAND_COMPANIES, ISLAND_PARTS, ISLAND_STATUSES, type TrialKind } from '../shared/trials';
import { demoBackup } from './demo';

/** Toutes les étapes possibles, pour que chaque base montre chaque cas. */
const COLUMNS: readonly PipelineColumn[] = [
  ...DEFAULT_COLUMNS.slice(0, 4), ...SUGGESTED_COLUMNS.slice(0, 1), DEFAULT_COLUMNS[4], ...SUGGESTED_COLUMNS.slice(1, 2), ...DEFAULT_COLUMNS.slice(5), ...SUGGESTED_COLUMNS.slice(2),
].map((column, position) => ({ ...column, position }));

/** Un pipeline remanié : colonnes renommées, plusieurs par étape, et une ancienne, archivée, encore pleine. */
const CUSTOM: readonly PipelineColumn[] = ([
  ['Vu passer', 'amber', 'prospect'], ['Coup de cœur', 'rose', 'prospect'], ['Prêt à partir', 'lime', 'prospect'],
  ['Partie !', 'blue', 'sent'], ['Relancée une fois', 'sky', 'sent'], ['Relancée deux fois', 'indigo', 'sent'],
  ['Test en ligne', 'teal', 'responded'], ['Étude de cas', 'emerald', 'responded'], ['Appel RH', 'violet', 'interview'], ['Entretien technique', 'fuchsia', 'interview'], ['Dernier tour avec la direction générale', 'violet', 'interview'],
  ['Négociation', 'teal', 'offer'], ['Signé', 'emerald', 'accepted'], ['Non merci (eux)', 'rose', 'rejected'], ['Non, après entretien', 'orange', 'rejected'], ['Trou noir', 'zinc', 'ghosted'], ['Laissée de côté', 'zinc', 'withdrawn'], ['Ancienne corbeille', 'zinc', 'withdrawn'],
] as const).map(([label, tone, phase], position) => ({ id: `perso-${position + 1}`, label, description: '', tone, phase, position, archived: label === 'Ancienne corbeille' }));

const FIRST = [
  'Azur', 'Basalte', 'Boréal', 'Cèdre', 'Comète', 'Corail', 'Delta', 'Écume', 'Étoile', 'Fjord', 'Galène', 'Glacier', 'Granit', 'Hélice', 'Horizon', 'Indigo', 'Jade', 'Kayak', 'Lagune', 'Lichen',
  'Lumen', 'Marée', 'Mélèze', 'Mistral', 'Nacre', 'Nébula', 'Obsidienne', 'Onyx', 'Orage', 'Orme', 'Pampa', 'Pollen', 'Prisme', 'Quartz', 'Récif', 'Saphir', 'Sillage', 'Tilleul', 'Tundra', 'Zénith',
];
const SECOND = [
  'Labs', 'Conseil', 'Santé', 'Énergie', 'Mobilité', 'Finance', 'Studio', 'Robotique', 'Média', 'Cloud', 'Assurances', 'Logistique', 'Télécom', 'Bio', 'Design', 'Data', 'Sécurité', 'Aéro', 'Habitat', 'Sport',
  'Jeux', 'Édition', 'Voyages', 'Marine', 'Optique', 'Textile', 'Musique', 'Agro', 'Chimie', 'Ferroviaire', 'Systèmes', 'Réseaux', 'Ateliers', 'Institut', 'Mécanique', 'Numérique', 'Services', 'Groupe', 'Industrie', 'Collectif',
];
const POSITIONS = ['Data engineer', 'Data analyst', 'UX designer', 'Product manager', 'DevOps', 'QA engineer', 'Backend', 'Frontend', 'Consultant', 'Business analyst'];
/** Écrits comme dans de vraies annonces : la ville du jeu en fait des rues. */
const CITIES = [
  'Lyon', 'Lyon 3e', '69007 Lyon', 'Paris', 'Paris 15e', 'Paris 8e', '75013 Paris', 'Paris 2e', 'Paris (75009)', 'La Défense', 'Boulogne-Billancourt', 'Massy (91)', 'Nantes', 'Lille', 'Bordeaux', 'Grenoble', 'Rennes', 'Toulouse',
  'Marseille 2e', 'Montpellier', 'Strasbourg', 'Aix-en-Provence', 'Télétravail', '',
];
const SOURCES = ['LinkedIn', 'Welcome to the Jungle', 'Réseau', 'Salon étudiant'];

/** Noms difficiles à afficher : très longs, très courts, sans espace, accentués, ou dans une autre écriture. */
const HARD_NAMES = [
  'Société Interprofessionnelle de Développement des Technologies Marines et Fluviales', 'X', 'Anticonstitutionnellement Consulting', 'L’Œuf à la Coque & Fils', 'ÇÀÉÈÊËÎÏÔÙÛÜŸ', 'a.b.c. (groupe d.e.f.)',
  '株式会社さくら', 'Компания Север', 'شركة النور', 'Donaudampfschifffahrtsgesellschaft', '3,14 % d’Audace', 'WWWWWWWWWWWWWWWWWWWW', 'iiiiiiiiiiiiiiiiiiii', '<b>Balise</b>', 'Nom  avec   espaces', 'Tiret-Tiret-Tiret-Tiret-Tiret',
];

/** Un mot qui dit le secteur, et la rue qui les réunit. */
const SECTORS = [
  ['Logiciels', 'Numérique'], ['Télécom', 'Télécoms'], ['Banque', 'Finance'], ['Santé', 'Santé'], ['Énergie', 'Énergie'], ['Usine', 'Industrie'], ['Aérospatial', 'Espace'], ['Boutique', 'Commerce'], ['Restauration', 'Restauration'], ['Cinéma', 'Médias'],
  ['École', 'Éducation'], ['Préfecture', 'Service Public'], ['Chantier', 'Construction'], ['Logistique', 'Transports'],
] as const;
/** Entreprises par secteur : assez pour que chaque allure de bâtiment y soit. */
const PER_SECTOR = 12;
const SECTOR_COMPANIES = SECTORS.flatMap(([word, street], i) => Array.from({ length: PER_SECTOR }, (_, n) => ({ name: `${FIRST[(i * PER_SECTOR + n * 3) % FIRST.length]} ${word}`, street })));

/** Entreprises connues, une rue par secteur : chacune a son propre bâtiment. */
const KNOWN: readonly (readonly [street: string, names: string])[] = [
  ['Numérique', 'Google|Apple|Microsoft|Capgemini|OVHcloud|Mistral AI|Nvidia|Salesforce|Hugging Face|Datadog|STMicroelectronics|Docker'],
  ['Télécoms', 'Orange|SFR|Bouygues Telecom|Free|Nokia|Eutelsat'],
  ['Finance', 'BNP Paribas|Société Générale|Crédit Agricole|AXA|Banque de France|HSBC|Boursorama|KPMG|Caisse des Dépôts|La Banque Postale'],
  ['Santé', 'Sanofi|Doctolib|EssilorLuxottica|AP-HP|bioMérieux|Croix-Rouge Française'],
  ['Énergie', 'EDF|TotalEnergies|Engie|Veolia|Enedis|Orano|Schneider Electric'],
  ['Industrie', 'Michelin|Renault|Peugeot|Bosch|ArcelorMittal|SEB|Legrand|BMW|John Deere'],
  ['Espace', 'Airbus|ArianeGroup|Safran|Thales|Dassault Aviation|CNES|Naval Group'],
  ['Commerce', 'Ikea|Amazon|LVMH|Carrefour|Decathlon|Hermès|Leroy Merlin|Fnac|Sephora|Galeries Lafayette|Lego|Vinted'],
  ['Restauration', 'McDonald\'s|Danone|Bel|Ferrero|Coca-Cola|Heineken|Starbucks|Deliveroo|Pernod Ricard|Soufflet'],
  ['Médias', 'Disneyland Paris|Ubisoft|TF1|Netflix|Deezer|Radio France|Le Monde|Tour Eiffel|Musée du Louvre|Opéra de Paris|Paris Saint-Germain|Puy du Fou'],
  ['Éducation', 'Sorbonne Université|CNRS|École Polytechnique|OpenClassrooms|Efrei|CERN'],
  ['Service Public', 'Gouvernement Français|Assemblée Nationale|Ministère de l’Économie|Ville de Paris|Sénat|France Travail|Police Nationale|Météo-France|Pompiers|ONU'],
  ['Construction', 'Vinci|Bouygues Construction|Eiffage|Lafarge|Nexity|Action Logement'],
  ['Transports', 'SNCF|RATP|Air France|La Poste|DHL|CMA CGM|Alstom|Airbnb|Accor|BlaBlaCar|Transdev'],
];
const KNOWN_COMPANIES = KNOWN.flatMap(([street, names]) => names.split('|').map((name) => ({ name, street })));

/** Étapes franchies pour arriver dans une colonne. */
const PATHS: Readonly<Record<string, readonly string[]>> = {
  to_sort: [], idea: [], to_apply: [], applied: ['applied'], screening: ['applied', 'screening'], interview: ['applied', 'interview'], offer: ['applied', 'interview', 'offer'],
  accepted: ['applied', 'interview', 'offer', 'accepted'], rejected: ['applied', 'rejected'], withdrawn: ['applied', 'withdrawn'], [NO_ANSWER_ID]: ['applied', NO_ANSWER_ID],
};
type Mix = Readonly<Record<string, number>>;
const EVERYTHING: Mix = { to_sort: 8, idea: 3, to_apply: 6, applied: 26, screening: 5, interview: 6, offer: 1, accepted: 0.3, rejected: 28, withdrawn: 8, [NO_ANSWER_ID]: 9 };

interface Recipe {
  count: number;
  companies: number;
  mix: Mix;
  /** Envoi le plus ancien et le plus récent, en jours. */
  sent?: readonly [number, number];
  names?: readonly string[];
  /** Lieu de chaque entreprise, plutôt qu'une ville au hasard. */
  places?: readonly string[];
  /** Colonne imposée à certaines entreprises. */
  statuses?: Readonly<Record<string, string>>;
}

const RECIPES: Readonly<Record<Exclude<TrialKind, 'demo'>, Recipe>> = {
  empty: { count: 0, companies: 0, mix: EVERYTHING },
  medium: { count: 500, companies: 340, mix: EVERYTHING },
  large: { count: 2500, companies: 1500, mix: EVERYTHING },
  huge: { count: 5000, companies: 3200, mix: EVERYTHING },
  giant: { count: 25_000, companies: 10_000, mix: EVERYTHING },
  colossal: { count: 50_000, companies: 18_000, mix: EVERYTHING },
  silent: { count: 40, companies: 32, mix: { [NO_ANSWER_ID]: 8, applied: 1, rejected: 1 }, sent: [240, 60] },
  columns: { count: 120, companies: 90, mix: EVERYTHING },
  closed: { count: 80, companies: 70, mix: { rejected: 7, withdrawn: 3 } },
  interviews: { count: 24, companies: 20, mix: { interview: 6, offer: 3, accepted: 1 } },
  late: { count: 60, companies: 60, mix: { applied: 1 }, sent: [90, 25] },
  triage: { count: 150, companies: 120, mix: { to_sort: 1 } },
  crowded: { count: 90, companies: 2, mix: EVERYTHING },
  names: { count: HARD_NAMES.length, companies: HARD_NAMES.length, mix: EVERYTHING, names: HARD_NAMES },
  sectors: { count: SECTOR_COMPANIES.length, companies: SECTOR_COMPANIES.length, mix: { applied: 1 }, sent: [9, 1], names: SECTOR_COMPANIES.map((c) => c.name), places: SECTOR_COMPANIES.map((c) => c.street) },
  brands: { count: KNOWN_COMPANIES.length, companies: KNOWN_COMPANIES.length, mix: { applied: 1 }, sent: [9, 1], names: KNOWN_COMPANIES.map((c) => c.name), places: KNOWN_COMPANIES.map((c) => c.street) },
  island: { count: ISLAND_COMPANIES.length, companies: ISLAND_COMPANIES.length, mix: { applied: 1 }, sent: [9, 1], names: ISLAND_COMPANIES, statuses: Object.fromEntries(ISLAND_PARTS.plain.map((name, i) => [name, ISLAND_STATUSES[i]])) },
  complete: { count: 320, companies: 210, mix: { ...EVERYTHING, accepted: 3, offer: 4 } },
};

/** Toujours la même suite : une base d'essai se recharge à l'identique. */
function sequence(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function companyName(index: number): string {
  const turn = Math.floor(index / (FIRST.length * SECOND.length));
  const name = `${FIRST[index % FIRST.length]} ${SECOND[(index * 7 + Math.floor(index / FIRST.length)) % SECOND.length]}`;
  return turn === 0 ? name : `${name} ${turn + 1}`;
}

export function trialBackup(kind: TrialKind, now: Date, lang: Language): Backup {
  if (kind === 'demo') return demoBackup(now, lang);
  const { count, companies, mix, sent: [oldest, newest] = [240, 1], names, places, statuses } = RECIPES[kind];
  const rand = sequence(count + companies);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];
  const total = Object.values(mix).reduce((sum, weight) => sum + weight, 0);
  const statusAt = (): string => {
    let left = rand() * total;
    return Object.entries(mix).find(([, weight]) => (left -= weight) < 0)?.[0] ?? Object.keys(mix)[0];
  };
  const today = toLocalISODate(now);
  const stamp = (days: number, index: number) => new Date(now.getTime() - days * 86_400_000 - index * 100).toISOString();
  const columns = COLUMNS.map((column) => ({ ...column, label: translate(lang, column.label), description: translate(lang, column.description) }));
  const labels = new Map(columns.map(({ id, label }) => [id, label]));

  const applications: Application[] = [];
  const events: ApplicationEvent[] = [];
  for (let i = 0; i < count; i++) {
    const id = `essai-${i + 1}`;
    const status = statuses?.[names?.[i] ?? ''] ?? statusAt();
    const path = PATHS[status];
    const sent = Math.round(newest + rand() * (oldest - newest));
    const spread = path.length > 1 ? sent / path.length : 0;
    const daysAt = (step: number) => Math.max(0, Math.round(sent - spread * step));
    // Chaque entreprise a au moins une candidature ; le reste se répartit au hasard.
    const company = i < companies ? i : Math.floor(rand() * companies);
    applications.push({
      ...APPLICATION_DEFAULTS, id, status, company: names?.[company] ?? companyName(company), position: `${pick(POSITIONS)}${names ? '' : ` ${1 + Math.floor(i / 10)}`}`, location: places?.[company] ?? pick(CITIES), source: pick(SOURCES),
      url: `https://offre-${i + 1}.example`, interest: 1 + Math.floor(rand() * 9) / 2, appliedAt: path.length === 0 ? null : addDays(today, -sent),
      deadline: path.length === 0 && rand() < 0.3 ? addDays(today, Math.round(rand() * 30)) : null, createdAt: stamp(sent + 1, count - i), updatedAt: stamp(daysAt(Math.max(0, path.length - 1)), count - i),
    });
    path.forEach((to, step) => events.push({
      id: `${id}-${step}`, applicationId: id, type: 'status_change', date: addDays(today, -daysAt(step)), title: translate(lang, 'Statut : {0}', labels.get(to) ?? to),
      description: '', fromStatus: step === 0 ? 'to_apply' : path[step - 1], toStatus: to, createdAt: stamp(daysAt(step), count - i),
    }));
  }
  if (kind === 'columns') {
    const phases = new Map(COLUMNS.map(({ id, phase }) => [id, phase]));
    // Une colonne archivée ne garde aucune candidature.
    const swap = (id: string, seed: number) => {
      const choices = CUSTOM.filter(({ phase, archived }) => !archived && phase === phases.get(id));
      return choices[seed % choices.length].id;
    };
    applications.forEach((app, i) => { app.status = swap(app.status, i); });
    const seeds = new Map(applications.map(({ id }, i) => [id, i]));
    events.forEach((event) => {
      const seed = seeds.get(event.applicationId)!;
      if (event.fromStatus) event.fromStatus = swap(event.fromStatus, seed);
      if (event.toStatus) event.toStatus = swap(event.toStatus, seed);
    });
    columns.splice(0, columns.length, ...CUSTOM);
  }
  return { version: BACKUP_VERSION, exportedAt: now.toISOString(), applications, events, columns, settings: { followUpDays: 10, weeklyGoal: 5, weeklyTriageGoal: 15, language: lang } };
}
