import type { Application } from '@shared/schema';
import { normalizeText } from '@shared/text';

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

/** Quelques grands noms : leur secteur ne se lit pas dans leur nom. */
const NAMES: Readonly<Record<Industry, string>> = {
  tech: 'google|microsoft|amazon web services|aws|apple|meta|ibm|oracle|sap|salesforce|dassault systemes|capgemini|sopra steria|atos|eviden|accenture|cgi|ovh|ovhcloud|doctolib tech|mistral ai|hugging face|datadog|dataiku|criteo|alten|altran|nvidia|intel|stmicroelectronics|soitec|adobe|cisco|worldline|murex|talan|devoteam|inetum',
  telecom: 'orange|sfr|bouygues telecom|free|iliad|nokia|ericsson|altice|altice france|sfr business|eutelsat|huawei|tdf|colt',
  finance: 'bnp|bnp paribas|societe generale|credit agricole|credit mutuel|lcl|bpce|natixis|caisse d epargne|banque populaire|la banque postale|axa|allianz|generali|maif|macif|maaf|matmut|groupama|cnp assurances|covea|amundi|lazard|rothschild|jp morgan|goldman sachs|morgan stanley|hsbc|ing|boursorama|boursobank|qonto|lydia|swile|alan|ledger|euronext|deloitte|kpmg|pwc|ey|mazars|forvis mazars|klesia|ag2r la mondiale|malakoff humanis|younited|pennylane|spendesk',
  health: 'sanofi|servier|pierre fabre|ipsen|biomerieux|ap hp|aphp|doctolib|essilor|essilorluxottica|novartis|pfizer|roche|astrazeneca|gsk|guerbet|ge healthcare|siemens healthineers|owkin|elsan|ramsay sante|institut curie|gustave roussy|institut pasteur',
  energy: 'edf|engie|totalenergies|total|enedis|rte|orano|framatome|veolia|suez|schneider electric|grtgaz|grdf|vestas|voltalia|neoen|cea|ekwateur|air liquide|technip energies',
  factory: 'renault|stellantis|peugeot|citroen|michelin|valeo|forvia|faurecia|plastic omnium|bosch|siemens|abb|legrand|saint gobain|arcelormittal|arkema|solvay|seb|groupe seb|toyota|bmw|mercedes|volkswagen|tesla|nexans|vallourec|somfy|imerys|essity|ariston',
  aerospace: 'airbus|safran|thales|dassault aviation|arianegroup|ariane group|cnes|onera|mbda|naval group|thales alenia space|liebherr aerospace|daher|latecoere|boeing|nexter|knds|esa|exotrail|parrot|ratier figeac',
  retail: 'carrefour|auchan|leclerc|e leclerc|intermarche|les mousquetaires|casino|monoprix|decathlon|fnac|fnac darty|darty|boulanger|leroy merlin|adeo|ikea|lvmh|kering|hermes|chanel|dior|l oreal|loreal|sephora|cdiscount|veepee|vinted|amazon|zalando|zara|kiabi|galeries lafayette|printemps|back market|manomano|cartier|clarins|louis vuitton',
  food: 'danone|lactalis|nestle|bonduelle|bel|groupe bel|pernod ricard|sodexo|elior|compass|mcdonald s|mcdonalds|burger king|coca cola|heineken|kronenbourg|mars|ferrero|andros|fleury michon|soufflet|invivo|bigard|savencia|deliveroo|uber eats|too good to go|hellofresh',
  media: 'tf1|m6|france televisions|radio france|canal|canal+|ubisoft|gameloft|dontnod|quantic dream|asobo|asobo studio|deezer|spotify|netflix|publicis|havas|jcdecaux|le monde|le figaro|hachette|editis|gallimard|believe|arte|afp|vivendi|pathe|ankama|voodoo|blablacar studio|lagardere|dailymotion|ina',
  education: 'openclassrooms|cnrs|inria|inserm|inrae|cned|sorbonne|sorbonne universite|polytechnique|ecole polytechnique|hec|essec|efrei|epita|epitech|esilv|centralesupelec|insa|universite paris saclay|le wagon|galileo global education',
  public: 'dgfip|insee|urssaf|cnaf|cnam|france travail|pole emploi|anssi|dinum|ministere des armees|gendarmerie|police nationale|la croix rouge|croix rouge francaise|caisse des depots|banque de france|dgse|dgsi|ugap|ign|meteo france',
  construction: 'vinci|bouygues|bouygues construction|eiffage|spie|spie batignolles|colas|nexity|lafarge|holcim|icade|gecina|unibail|kaufman broad|leon grosse|nge|egis|setec|artelia|arcadis|jll|cbre|foncia',
  transport: 'sncf|ratp|transdev|keolis|air france|air france klm|adp|groupe adp|alstom|geodis|dhl|fedex|ups|chronopost|la poste|colissimo|kuehne nagel|cma cgm|db schenker|xpo|uber|blablacar|accor|booking|booking com|airbnb|corsair|transavia|easyjet|bollore logistics|heppner|club med',
};

const matcher = (words: string): RegExp => new RegExp(`(?:^| )(?:${words.split(' ').map((word) => {
  const text = word.replace(/^=/, '').replace(/\+/g, ' ');
  return word.startsWith('=') ? `${text}(?= |$)` : text;
}).join('|')})`, 'g');
const PATTERNS = new Map(INDUSTRIES.map((id) => [id, matcher(WORDS[id])]));
const FAMOUS = new Map(INDUSTRIES.flatMap((id) => NAMES[id].split('|').map((name) => [name, id] as const)));

const known = new Map<string, Industry | null>();

/** Ce que chaque indice pèse : le nom, puis les étiquettes, puis l'intitulé du poste. */
const WEIGHTS = { name: 4, tags: 3, position: 1.5 } as const;

/** Secteur d'une entreprise, d'après son nom, ses étiquettes et ses postes ; null si rien n'est clair. */
export function industryOf(company: string, applications: readonly Pick<Application, 'tags' | 'position'>[]): Industry | null {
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
  const famous = FAMOUS.get(name) ?? FAMOUS.get(name.replace(/^(?:groupe|group) | (?:france|group|groupe|sa|sas)$/g, ''));
  if (famous) return famous;
  const scores = INDUSTRIES.map((id): [Industry, number] => {
    const hits = (text: string) => Math.min(2, new Set(text.match(PATTERNS.get(id)!) ?? []).size);
    return [id, hits(name) * WEIGHTS.name + hits(tags) * WEIGHTS.tags + hits(positions) * WEIGHTS.position];
  });
  scores.sort((a, b) => b[1] - a[1]);
  const [[best, score], [, second]] = scores;
  // Deux secteurs à égalité : autant ne rien inventer.
  return score > 0 && score > second ? best : null;
}
