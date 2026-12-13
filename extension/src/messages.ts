import type { Lang } from './offer';

/** Textes de la fenêtre de l'extension ; la langue suit celle de l'application (sinon celle du navigateur). */
const FR = {
  title: 'Ajouter à R-Tracker',
  loading: 'Lecture de l’annonce…',
  offlineTitle: 'R-Tracker n’est pas lancé',
  offlineText: 'Lancez l’application, puis réessayez. Si elle utilise un autre port, indiquez son adresse :',
  address: 'Adresse de R-Tracker',
  retry: 'Réessayer',
  unreadable: 'Cette page ne peut pas être lue : complétez la fiche à la main.',
  company: 'Entreprise',
  position: 'Poste',
  location: 'Lieu',
  url: 'Lien de l’annonce',
  notes: 'Notes',
  add: 'Ajouter à « {0} »',
  adding: 'Ajout…',
  companyRequired: 'Indiquez l’entreprise.',
  alreadyOffer: 'Cette offre est déjà suivie',
  alreadyCompany: 'Vous suivez déjà cette entreprise',
  open: 'Ouvrir',
  added: 'Offre ajoutée à « {0} »',
  addedText: 'Retrouvez-la dans R-Tracker pour la trier.',
  duplicate: 'Cette offre est déjà dans R-Tracker : rien n’a été ajouté.',
  openApp: 'Ouvrir R-Tracker',
  error: 'L’offre n’a pas pu être ajoutée : {0}',
  readFrom: 'Lu sur {0}',
  applied: 'J’ai postulé',
  alreadyApplied: 'J’ai déjà postulé',
  appliedDone: 'Candidature passée dans « {0} »',
  appliedError: 'La candidature n’a pas pu avancer : {0}',
  badgesTitle: 'Offres déjà suivies',
  badgesOff: 'Repérez d’un coup d’œil, sur LinkedIn, Indeed et Welcome to the Jungle, les offres que vous suivez déjà.',
  badgesOn: 'Les offres suivies sont signalées sur LinkedIn, Indeed et Welcome to the Jungle.',
  badgesEnable: 'Activer',
  badgesDisable: 'Désactiver',
  trackedBadge: 'Suivie · {0}',
  localOnly: 'Indiquez une adresse sur cet ordinateur, par exemple http://localhost:18742.',
};

type Messages = Record<keyof typeof FR, string>;

const EN: Messages = {
  title: 'Add to R-Tracker',
  loading: 'Reading the job offer…',
  offlineTitle: 'R-Tracker is not running',
  offlineText: 'Start the app, then try again. If it uses another port, enter its address:',
  address: 'R-Tracker address',
  retry: 'Try again',
  unreadable: 'This page cannot be read: fill in the details by hand.',
  company: 'Company',
  position: 'Position',
  location: 'Location',
  url: 'Offer link',
  notes: 'Notes',
  add: 'Add to “{0}”',
  adding: 'Adding…',
  companyRequired: 'Enter the company.',
  alreadyOffer: 'This offer is already tracked',
  alreadyCompany: 'You already track this company',
  open: 'Open',
  added: 'Offer added to “{0}”',
  addedText: 'Find it in R-Tracker to sort it.',
  duplicate: 'This offer is already in R-Tracker: nothing was added.',
  openApp: 'Open R-Tracker',
  error: 'The offer could not be added: {0}',
  readFrom: 'Read from {0}',
  applied: 'I applied',
  alreadyApplied: 'I already applied',
  appliedDone: 'Application moved to “{0}”',
  appliedError: 'The application could not move forward: {0}',
  badgesTitle: 'Offers already tracked',
  badgesOff: 'Spot at a glance, on LinkedIn, Indeed and Welcome to the Jungle, the offers you already track.',
  badgesOn: 'Tracked offers are flagged on LinkedIn, Indeed and Welcome to the Jungle.',
  badgesEnable: 'Turn on',
  badgesDisable: 'Turn off',
  trackedBadge: 'Tracked · {0}',
  localOnly: 'Enter an address on this computer, for example http://localhost:18742.',
};

export const MESSAGES: Record<Lang, Messages> = { fr: FR, en: EN };
export type MessageKey = keyof Messages;

/** Langue du navigateur, en attendant celle de l'application. */
export const browserLang = (): Lang => (navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en');

export function message(lang: Lang, key: MessageKey, ...args: string[]): string {
  return MESSAGES[lang][key].replace(/\{(\d+)\}/g, (m, i: string) => args[Number(i)] ?? m);
}
