import type { Application } from '@shared/schema';
import { normalizeText } from '@shared/text';
import { brandOf } from './brands';

/** Secteurs que la ville sait reconnaître. Sans certitude, l'entreprise garde un immeuble ordinaire. */
export const INDUSTRIES = [
  'tech', 'telecom', 'finance', 'health', 'energy', 'factory', 'aerospace', 'retail', 'food', 'media', 'education', 'public', 'construction', 'transport',
] as const;
export type Industry = (typeof INDUSTRIES)[number];

/** Débuts de mots, sans accent. Un `=` devant : le mot entier seulement. */
const WORDS: Readonly<Record<Industry, string>> = {
  tech: 'logiciel software saas cybersecurite cyber cloud informatique numerique =esn =ssii hebergeur intelligence+artificielle robotique =labs editeur+de+logiciels =it systemes+d+information semi+conducteurs =data+center datacenter',
  telecom: 'telecom operateur+mobile =5g fibre+optique =fibre satellite+de+communication antennes =fai reseaux+mobiles',
  finance: 'banque bank finance financier financiere assurance assureur mutuelle bourse trading asset+management gestion+d+actifs fintech credit fonds+d+investissement private+equity audit comptable comptabilite actuaire actuariat paiement patrimoine',
  health: 'sante health hopital clinique pharma pharmaceutique medical medecin biotech =bio biologie laboratoire+d+analyses soin soins medicament dentaire vaccin medtech =chu veterinaire',
  energy: 'energie energy electricite nucleaire petrole eolien solaire photovoltaique =gaz hydrogene renouvelable =smart+grid environnement traitement+des+eaux =eau dechets recyclage',
  factory: 'industrie industriel usine automobile automotive mecanique metallurgie siderurgie manufacture manufacturing chimie chimique textile plasturgie production+industrielle machines acier pneumatique equipementier',
  aerospace: 'aerospatial aerospace aeronautique aero spatial =espace aviation avion fusee satellite defense drone',
  retail: '=commerce =commerces retail e+commerce ecommerce distribution grande+distribution boutique magasin supermarche =mode =luxe cosmetique bijouterie vente+en+ligne sport+et+loisirs ameublement',
  food: 'restaurant restauration alimentaire agroalimentaire =agro boulangerie patisserie cuisine boisson brasserie traiteur food viticole =vin fromage chocolat agriculture agricole',
  media: 'media presse journal television radio cinema =film films audiovisuel =jeux jeu+video jeux+video gaming =game musique edition editions publicite communication evenementiel spectacle theatre musee culture streaming studio+de+jeux animation+3d',
  education: 'education universite ecole lycee college formation enseignement edtech recherche+scientifique institut academie laboratoire+de+recherche =campus =cnrs =inria =inserm',
  public: 'ministere mairie prefecture collectivite =metropole departement+de region+de secteur+public service+public administration+publique =etat douane tribunal ambassade =onu association+humanitaire',
  construction: 'construction batiment =btp immobilier architecte architecture genie+civil travaux+publics chantier promoteur urbanisme habitat =beton isolation charpente',
  transport: 'transport logistique ferroviaire =train maritime navire livraison entrepot supply+chain mobilite aeroport compagnie+aerienne metro tramway autoroute voyage voyages tourisme hotel hotellerie shipping marine',
};

const matcher = (words: string): RegExp => new RegExp(`(?:^| )(?:${words.split(' ').map((word) => {
  const text = word.replace(/^=/, '').replace(/\+/g, ' ');
  return word.startsWith('=') ? `${text}(?= |$)` : text;
}).join('|')})`, 'g');
const PATTERNS = new Map(INDUSTRIES.map((id) => [id, matcher(WORDS[id])]));

const known = new Map<string, Industry | null>();

/** Ce que chaque indice pèse : le nom, puis les étiquettes, puis l'intitulé du poste. */
const WEIGHTS = { name: 4, tags: 3, position: 1.5 } as const;

/** Secteur d'une entreprise, d'après son nom, ses étiquettes et ses postes ; null si rien n'est clair. */
export function industryOf(company: string, applications: readonly Pick<Application, 'tags' | 'position'>[]): Industry | null {
  const brand = brandOf(company);
  if (brand) return brand.industry;
  const name = normalizeText(company);
  const tags = [...new Set(applications.flatMap((a) => a.tags.map(normalizeText)))].sort().join(' | ');
  const positions = [...new Set(applications.map((a) => normalizeText(a.position)))].sort().join(' | ');
  const id = `${name}#${tags}#${positions}`;
  let industry = known.get(id);
  if (industry === undefined) {
    industry = guess(name, tags, positions);
    known.set(id, industry);
  }
  return industry;
}

function guess(name: string, tags: string, positions: string): Industry | null {
  const scores = INDUSTRIES.map((id): [Industry, number] => {
    const hits = (text: string) => Math.min(2, new Set(text.match(PATTERNS.get(id)!) ?? []).size);
    return [id, hits(name) * WEIGHTS.name + hits(tags) * WEIGHTS.tags + hits(positions) * WEIGHTS.position];
  });
  scores.sort((a, b) => b[1] - a[1]);
  const [[best, score], [, second]] = scores;
  // Deux secteurs à égalité : autant ne rien inventer.
  return score > 0 && score > second ? best : null;
}
