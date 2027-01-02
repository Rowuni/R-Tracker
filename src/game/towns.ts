import { normalizeText } from '@shared/text';
import communes from './communes.txt?raw';
import departments from './departments.txt?raw';

/** Une commune, telle que les sites d'offres la demandent dans leur adresse. */
export interface Town {
  name: string;
  /** Code de l'Insee, différent du code postal. */
  code: string;
  /** Numéro et nom du département. */
  department: string;
  county: string;
  lat: number;
  lng: number;
}

const lines = (text: string) => text.trim().split('\n').map((line) => line.trim().split('|'));
/** « St-Étienne » et « Saint-Étienne » sont la même ville. */
const keyOf = (name: string) => normalizeText(name).replace(/\bst(e?)\b/g, 'saint$1');
const departmentOf = (code: string) => code.slice(0, code.startsWith('97') ? 3 : 2);

let towns: Map<string, Town[]> | null = null;
/** Les communes de plus de 2 000 habitants, de la plus grande à la plus petite : lues à la première recherche. */
function load(): Map<string, Town[]> {
  if (towns) return towns;
  towns = new Map();
  const counties = new Map(lines(departments).map(([code, name]) => [code, name]));
  for (const [name, code, lat, lng] of lines(communes)) {
    const [key, department] = [keyOf(name), departmentOf(code)];
    towns.set(key, [...(towns.get(key) ?? []), { name, code, department, county: counties.get(department) ?? '', lat: Number(lat), lng: Number(lng) }]);
  }
  return towns;
}

/** Commune écrite ici, même avec son département, son code postal ou son pays : « Lyon 3e », « Saint-Denis (93) », « 59000 Lille ». */
export function findTown(text: string): Town | null {
  const number = /\b(?:\d{2,3}|2[ab]|\d{5})\b/i.exec(text)?.[0].toUpperCase();
  const department = number?.length === 5 ? departmentOf(number) : number;
  for (const part of [text, ...text.split(/[,;(/]| et | ou /i)]) {
    const words = keyOf(part).split(' ');
    const name = words.filter((word) => !/^\d/.test(word)).join(' ');
    const found = load().get(name);
    if (found) return found.find((town) => town.department === department) ?? found[0];
  }
  return null;
}

const KM_PER_DEGREE = 111.2;
/** À vol d'oiseau, en kilomètres : assez juste à l'échelle d'une agglomération. */
const distance = (a: Town, b: Town) => KM_PER_DEGREE * Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180));

/** Grande ville la plus proche, parmi celles que le site connaît ; null au-delà de `reach` kilomètres. */
export function nearestTown<T>(town: Town, known: Readonly<Record<string, T>>, reach: number): T | null {
  const found = Object.entries(known).flatMap(([name, value]) => {
    const city = findTown(name);
    return city ? [{ value, away: distance(town, city) }] : [];
  }).sort((a, b) => a.away - b.away)[0];
  return found && found.away <= reach ? found.value : null;
}
