import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Company } from '../companies';
import type { IconId } from '../core/bitmap';
import type { Quality } from '../core/pace';
import type { CoatId, HatId, ScarfId } from '../models/characters';
import type { ServiceId } from '../models/services';
import type { OfferKind } from '../offers';
import type { Quest, Target } from '../quests';
import { HAT_RULES, WARES, type Scent, type TimeMode, type WareId } from '../save';
import type { SeasonMode } from '../season';
import type { StopId } from '../world/buses';
import type { Action, PanelId, Place } from '../world/zone';

/** Nom propre : le même dans toutes les langues. */
export const TOWN = 'R-Tracker City';

export const SERVICE_NAMES: Readonly<Record<ServiceId, string>> = {
  home: t('Chez moi'),
  center: t('Centre d’emploi'),
  hall: t('Mairie'),
  post: t('La Poste'),
  cafe: t('Café des Entretiens'),
  workshop: t('Atelier'),
};

export const SERVICE_HINTS: Readonly<Record<ServiceId, string>> = {
  home: t('Pipeline, liste des candidatures, garde-robe'),
  center: t('Recherche à la main ou par une IA, offres à trier et à envoyer'),
  hall: t('Niveau, succès et statistiques'),
  post: t('Relances à envoyer'),
  cafe: t('S’entraîner aux questions d’entretien'),
  workshop: t('Paramètres de R-Tracker'),
};
export const PORT_NAME = t('Port');
export const PORT_HINT = t('Importer, exporter, sauvegarder');
export const MARKET_NAME = t('Marché de Châtaigne');
export const MARKET_HINT = t('Des tenues et des fusées contre vos raisins');
export const FAR_NAME = t('Île des Dossiers classés');

export const FAR_HINT = t('Entreprises sans candidature en cours, camp au bord de l’eau');
export const STOPS: Readonly<Record<StopId, { name: string; hint: string; icon: IconId }>> = {
  hall: { name: t('Grand-place'), hint: t('Mairie, café et Poste'), icon: 'hall' },
  center: { name: SERVICE_NAMES.center, hint: SERVICE_HINTS.center, icon: 'center' },
  beach: { name: t('Plage'), hint: t('Du sable, des parasols, et votre maison'), icon: 'beach' },
  pier: { name: t('Jetée'), hint: t('Grande roue, glaces et voiliers'), icon: 'wheel' },
  port: { name: PORT_NAME, hint: PORT_HINT, icon: 'port' },
  far: { name: FAR_NAME, hint: FAR_HINT, icon: 'folder' },
};

export const FAR_CLOSED = t('Ouvre à la première candidature refusée ou abandonnée');

export const PANEL_NAMES: Readonly<Record<PanelId, string>> = {
  pipeline: t('Pipeline'),
  list: t('Candidatures'),
  dashboard: t('Tableau de bord'),
  wardrobe: t('Garde-robe'),
  browser: t('Navigateur'),
  triage: t('Offres à trier'),
  ready: t('Prêtes à envoyer'),
  assistant: t('Recherche IA'),
  new: t('Nouvelle candidature'),
  shop: t('Marché aux raisins'),
  stats: t('Statistiques'),
  trophies: t('Succès'),
  post: t('Guichet des relances'),
  import: t('Importer / Exporter'),
  export: t('Exporter'),
  backup: t('Sauvegardes'),
  settings: t('Paramètres'),
  about: t('À propos'),
  training: t('Entraînement'),
};

export const OFFER_TITLES: Readonly<Record<OfferKind, string>> = {
  poster: t('Une affiche au panneau'),
  scroll: t('Un papier emporté par le vent'),
  bottle: t('Une bouteille à la mer'),
  star: t('Une étoile filante'),
};
const OFFER_PROMPTS: Readonly<Record<OfferKind, string>> = {
  poster: t('Lire l’affiche'),
  scroll: t('Dérouler le papier'),
  bottle: t('Ouvrir la bouteille'),
  star: t('Ramasser l’étoile'),
};

export const placeIcon = (place: Place): IconId => ('service' in place ? place.service : 'folder');

export const placeName = (place: Place, companies: readonly Company[]): string =>
  'service' in place ? SERVICE_NAMES[place.service] : companies.find((c) => c.key === place.company)?.name ?? '';

export function targetName(target: Target, companies: readonly Company[]): string {
  if (!('spot' in target)) return placeName(target, companies);
  return { port: PORT_NAME, far: FAR_NAME, market: MARKET_NAME }[target.spot];
}

export function promptFor(action: Action, companies: readonly Company[], titleOf: (id: string) => string, labelOf: (status: string) => string): string {
  switch (action.type) {
    case 'enter': {
      const { place } = action;
      const company = 'company' in place ? companies.find((c) => c.key === place.company) : undefined;
      return company ? t('Entrer chez {0} ({1})', company.name, labelOf(company.status)) : t('Entrer, {0}', placeName(place, companies));
    }
    case 'leave': return t('Sortir');
    case 'panel': return PANEL_NAMES[action.panel];
    case 'talk': return t('Parler');
    case 'reception': return t('Parler à l’accueil');
    case 'application': return t('Ouvrir le dossier {0}', titleOf(action.id));
    case 'plot': case 'bridge': return t('Lire la pancarte');
    case 'duckling': return t('Recueillir le caneton');
    case 'offer': return OFFER_PROMPTS[action.kind];
    case 'sleep': return t('Faire une sieste');
    case 'bus': return t('Prendre le bus');
    case 'drive': return action.bike ? t('Enfourcher le vélo') : t('Prendre le volant');
    case 'garage': return action.riding ? (action.stored ? t('Échanger avec celui du garage') : t('Ranger au garage')) : action.stored ? t('Sortir du garage') : t('Garage vide');
  }
}

export function questTitle(quest: Quest): string {
  switch (quest.id) {
    case 'first': return t('Trouver une première offre');
    case 'follow-up': return quest.count === 1 ? t('Relancer {0}', quest.company) : t('Relancer {0} et {1}', quest.company, pluralize(quest.count - 1, 'autre'));
    case 'apply': return t('Postuler chez {0}', quest.company);
    case 'triage': return t('Trier {0}', pluralize(quest.count, 'offre'));
    case 'interview': return t('Préparer l’entretien chez {0}', quest.company);
    case 'week': return t('{0} candidatures sur {1} cette semaine', quest.count, quest.goal);
    case 'ducklings': return t('{0} canetons retrouvés sur {1}', quest.count, quest.goal);
  }
}

export const HAT_NAMES: Readonly<Record<HatId, string>> = {
  none: t('Rien du tout'),
  mandarin: t('Mandarine'),
  cap: t('Casquette'),
  flower: t('Couronne de fleurs'),
  beanie: t('Bonnet'),
  helmet: t('Casque de chantier'),
  pirate: t('Tricorne'),
  topHat: t('Haut-de-forme'),
  crown: t('Couronne'),
  propeller: t('Casquette à hélice'),
};

export const COAT_NAMES: Readonly<Record<CoatId, string>> = { fox: t('Renard roux'), silver: t('Renard argenté'), arctic: t('Renard polaire'), sakura: t('Renard cerisier') };
export const SCARF_NAMES: Readonly<Record<ScarfId, string>> = { none: t('Rien au cou'), teal: t('Écharpe verte'), france: t('Écharpe tricolore'), red: t('Écharpe rouge'), blue: t('Écharpe bleue'), violet: t('Écharpe violette'), white: t('Écharpe blanche'), gold: t('Écharpe dorée') };

/** Articles qui servent en jeu, et à quoi. */
const TOOLS: Readonly<Partial<Record<WareId, { name: string; hint: string }>>> = {
  rocket: { name: t('Trois fusées'), hint: t('À tirer dehors, quand vous voulez') },
  nose: { name: t('Nez fin'), hint: t('Grappes, canetons et offres s’affichent sur le petit plan') },
  boots: { name: t('Bottes de course'), hint: t('Vous courez un tiers plus vite') },
  'hat-propeller': { name: t('Casquette à hélice'), hint: t('Pour voler tout autour de l’île') },
};
export function wareText(id: WareId): { name: string; hint: string } {
  const tool = TOOLS[id];
  if (tool) return tool;
  return id.startsWith('coat-')
    ? { name: COAT_NAMES[id.slice('coat-'.length) as CoatId], hint: t('Un nouveau pelage') }
    : { name: SCARF_NAMES[id.slice('scarf-'.length) as ScarfId], hint: t('À nouer autour du cou') };
}

export function hatRule(id: HatId): string {
  const rule = HAT_RULES[id];
  if ('level' in rule) return t('Niveau {0}', rule.level);
  if ('grapes' in rule) return t('{0} grappes ramassées', rule.grapes);
  if ('gift' in rule) return t('Un cadeau, à l’étang');
  if ('ware' in rule) return t('{0} grappes au marché', WARES.find((ware) => ware.id === rule.ware)?.price ?? 0);
  return t('Les {0} canetons retrouvés', rule.ducklings);
}

export const QUALITY_LABELS: Readonly<Record<Quality, string>> = {
  auto: t('Automatique'),
  sharp: t('Qualité'),
  smooth: t('Performance'),
};

export const SEASON_LABELS: Readonly<Record<SeasonMode, string>> = {
  date: t('Selon la date'),
  winter: t('Hiver'),
  spring: t('Printemps'),
  summer: t('Été'),
  autumn: t('Automne'),
};

/** Ce que le flair peut chercher ; `lost` : quand il n'y en a plus. */
export const SCENTS: Readonly<Record<Scent, { name: string; icon: IconId; lost: string }>> = {
  all: { name: t('Tout'), icon: 'paw', lost: t('Rien à flairer pour l’instant') },
  triage: { name: t('Offres'), icon: 'triage', lost: t('Aucune offre cachée en ville. Cherchez-en au centre d’emploi !') },
  grapes: { name: t('Raisins'), icon: 'grapes', lost: t('Vous avez trouvé tous les raisins du jour. D’autres mûriront demain !') },
  duckling: { name: t('Canetons'), icon: 'duckling', lost: t('Les cinq canetons sont déjà avec vous') },
};

export const TIME_LABELS: Readonly<Record<TimeMode, string>> = {
  cycle: t('Le temps passe'),
  real: t('Comme dehors'),
  day: t('Plein jour'),
  sunset: t('Coucher de soleil'),
  night: t('Nuit'),
};
