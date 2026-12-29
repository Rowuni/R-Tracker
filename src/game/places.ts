import type { Application } from '@shared/schema';
import { normalizeText } from '@shared/text';
import { t } from '@/lib/i18n';

/** Où se trouve une entreprise : une rue par lieu, et les rues d'une même ville côte à côte. */
export interface Locality {
  key: string;
  /** Ce qui s'écrit sur la plaque, après « Rue ». */
  label: string;
  city: string;
}

/** Villes à arrondissements, et le début de leurs codes postaux. */
const DISTRICTS: Readonly<Record<string, { code: string; count: number }>> = {
  paris: { code: '750', count: 20 },
  lyon: { code: '6900', count: 9 },
  marseille: { code: '130', count: 16 },
};
/** Départements d'Île-de-France : ces communes restent près de Paris. */
const AROUND_PARIS = /^(?:75|77|78|91|92|93|94|95)/;
const SUBURBS = new Set([
  'puteaux', 'courbevoie', 'nanterre', 'la defense', 'paris la defense', 'levallois perret', 'neuilly sur seine', 'boulogne billancourt', 'issy les moulineaux', 'montrouge', 'malakoff', 'saint denis', 'saint ouen',
  'saint ouen sur seine', 'aubervilliers', 'pantin', 'montreuil', 'villejuif', 'ivry sur seine', 'massy', 'palaiseau', 'saclay', 'gif sur yvette', 'orsay', 'evry', 'evry courcouronnes', 'velizy', 'velizy villacoublay', 'versailles',
  'guyancourt', 'saint quentin en yvelines', 'rueil malmaison', 'suresnes', 'clichy', 'asnieres sur seine', 'colombes', 'gennevilliers', 'meudon', 'clamart', 'creteil', 'vincennes', 'cergy', 'poissy', 'roissy en france',
]);
/** Ce qui entoure le nom d'une ville sans la nommer. */
const NOISE = /^(?:france|ile de france|idf|auvergne rhone alpes|occitanie|bretagne|nouvelle aquitaine|hauts de france|grand est|pays de la loire|provence alpes cote d azur|paca|normandie|centre val de loire|bourgogne franche comte|corse|hybride|hybrid|sur site|on site|onsite|presentiel|cdi|cdd|stage|alternance|et peripherie|region parisienne)$/;
const REMOTE = /\b(?:teletravail|remote|a distance|distanciel)\b/;

const REMOTELY: Locality = { key: 'teletravail', label: t('du Télétravail'), city: 'teletravail' };
const NOWHERE: Locality = { key: '', label: t('Sans Nom'), city: '' };

const capital = (text: string): string => (text === text.toLowerCase() || text === text.toUpperCase() ? text.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase()) : text);
const nth = (n: number): string => (n === 1 ? '1er' : `${n}e`);

const known = new Map<string, Locality>();

/** Comprend « Paris 15e », « 75015 Paris », « Paris (75) », « Lyon, France » ou « Télétravail ». */
export function localityOf(location: string, remote = false): Locality {
  const id = `${remote}:${location}`;
  let locality = known.get(id);
  if (!locality) {
    locality = read(location, remote);
    known.set(id, locality);
  }
  return locality;
}

function read(location: string, remote: boolean): Locality {
  const plain = normalizeText(location);
  const code = /\b(\d{5})\b/.exec(location)?.[1] ?? null;
  // Plusieurs villes : la première compte.
  const parts = location.split(/[,;/|()\n]|\s[-–]\s|\s(?:ou|et|or)\s/i).map((part) => part.replace(/\b\d{5}\b/g, ' ').replace(/\s+/g, ' ').trim()).filter((part) => /\p{L}/u.test(part));
  const useful = parts.filter((part) => {
    const name = normalizeText(part);
    return !NOISE.test(name) && !REMOTE.test(name) && !/^\d+\s?(?:e|er|eme)?(?: arrondissement)?$/.test(name);
  });
  if (useful.length === 0) {
    if (remote || REMOTE.test(plain)) return REMOTELY;
    return parts.length > 0 && normalizeText(parts[0]) !== '' && !REMOTE.test(normalizeText(parts[0])) ? named(parts[0], code) : NOWHERE;
  }
  return named(useful[0], code, plain);
}

function named(part: string, code: string | null, whole = normalizeText(part)): Locality {
  const words = normalizeText(part).replace(/\bcedex\b.*$/, '').trim();
  const city = Object.keys(DISTRICTS).find((name) => words === name || new RegExp(`^${name} (?:\\d|cedex|arrondissement)`).test(words));
  if (city) {
    const { code: prefix, count } = DISTRICTS[city];
    const written = /\b(\d{1,2})\s?(?:e|er|eme|ème)?\b/.exec(whole.replace(/\b\d{5}\b/g, ' '))?.[1];
    // 75016 et 75116 désignent le même arrondissement.
    const postal = code?.startsWith(prefix) || (city === 'paris' && code?.startsWith('751')) ? code.slice(-2) : undefined;
    const district = Number(postal ?? written ?? 0);
    const name = capital(city);
    return district >= 1 && district <= count ? { key: `${city} ${district}`, label: `${name} ${nth(district)}`, city } : { key: city, label: name, city };
  }
  const label = capital(part.replace(/\bcedex\b.*$/i, '').trim());
  return { key: words, label, city: SUBURBS.has(words) || (code !== null && AROUND_PARIS.test(code)) ? 'paris' : words };
}

/** Lieu d'une entreprise : celui de sa plus ancienne candidature qui en donne un. Il ne change donc pas d'une étape à l'autre. */
export function placeOfCompany(applications: readonly Pick<Application, 'location' | 'workMode'>[]): Locality {
  for (const { location, workMode } of applications) {
    const locality = localityOf(location, workMode === 'remote');
    if (locality.key !== '') return locality;
  }
  return NOWHERE;
}
