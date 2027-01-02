/** Bases d'essai de la console du jeu : des candidatures inventées, gardées en mémoire. */
export const TRIAL_KINDS = ['empty', 'demo', 'medium', 'large', 'huge', 'giant', 'colossal', 'silent', 'columns', 'closed', 'interviews', 'late', 'triage', 'crowded', 'names', 'sectors', 'brands', 'island', 'complete'] as const;
export type TrialKind = (typeof TRIAL_KINDS)[number];

/** Entreprises de l'île d'essai, dans l'ordre de leurs terrains : une par bâtiment différent. */
const ISLAND = {
  sectors: 'Cèdre Logiciels|Azur Logiciels|Basalte Logiciels|Cèdre Télécom|Boréal Télécom|Corail Télécom|Hélice Banque|Comète Banque|Étoile Banque|Delta Santé|Galène Santé|Écume Santé|Galène Énergie|Fjord Énergie|Étoile Énergie|Granit Usine|Galène Usine|Hélice Usine|Kayak Aérospatial|Horizon Aérospatial|Granit Aérospatial|Lumen Boutique|Indigo Boutique|Horizon Boutique|Jade Restauration|Kayak Restauration|Lagune Restauration|Lagune Cinéma|Mélèze Cinéma|Nacre Cinéma|Marée École|Onyx École|Lumen École|Mélèze Préfecture|Obsidienne Préfecture|Nacre Préfecture|Nébula Chantier|Nacre Chantier|Onyx Chantier|Onyx Logistique|Obsidienne Logistique|Pampa Logistique',
  // Pignon, boutique, brique, puis atelier, bureaux et tour ; les deux dernières montrent les étapes qui manquent.
  plain: 'Boréal Associés|Azur Associés|Fjord Associés|Hélice Associés|Cèdre Associés|Horizon Associés|Kayak Associés|Delta Associés',
  forms: 'SAP|Oracle|HSBC|La Banque Postale|Carrefour|Sopra Steria|Docker|STMicroelectronics|Meta|Mistral AI|Caisse des Dépôts|Microsoft|IBM|Hugging Face',
  landmarks: 'Gouvernement Français|Assemblée Nationale|Banque de France|DGFiP|Ville de Paris|Musée du Louvre|Tour Eiffel|SNCF|RATP|Airbus|ArianeGroup|EDF|Société Générale|Ikea|McDonald\'s|LVMH|Apple|Amazon|Google|Disney|Paris Saint-Germain|Opéra de Paris|Michelin|BNP Paribas',
} as const;
export const ISLAND_PARTS = { sectors: ISLAND.sectors.split('|'), plain: ISLAND.plain.split('|'), forms: ISLAND.forms.split('|'), landmarks: ISLAND.landmarks.split('|') } as const;
export const ISLAND_COMPANIES: readonly string[] = Object.values(ISLAND_PARTS).flat();
/** Étape de chaque immeuble ordinaire : toutes les pancartes sont là. Les autres entreprises attendent une réponse. */
export const ISLAND_STATUSES = ['to_apply', 'screening', 'interview', 'offer', 'accepted', 'rejected', 'no_answer', 'withdrawn'] as const;

/** En-tête des requêtes adressées à la base d'essai, et non à la vraie. */
export const TRIAL_HEADER = 'x-r-tracker-trial';

export interface Trial {
  id: string;
  kind: TrialKind;
  applications: number;
}
