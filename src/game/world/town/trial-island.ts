import { Actor } from '../../core/actor';
import type { Point } from '../../core/nav';
import { INDUSTRIES } from '../../industries';
import { CARS } from '../../models/cars';
import { SPECIES as EVERYONE, critter } from '../../models/characters';
import { exhibitItems, labelOf } from '../exhibits';
import { plazaItems } from '../hub/plaza';
import { KERB, PLAZA } from '../layout';
import { RAISED, SIDEWALK } from '../surfaces';
import type { Crew } from './crew';
import { raiseServices } from './services';

/** L'île d'essai : chaque chose y a son nom de code. */
export function buildLab(crew: Crew): void {
  const { site, parking, villagers, lamps } = crew;
  const { lab } = site.layout;
  if (!lab) return;
  const { plaza, field, avenue } = lab;
  const name = (text: string, x: number, z: number) => site.sectors.plan({ recipe: labelOf(text), x, z });
  const { items, bikes } = plazaItems();
  const near = ({ x, z }: Point) => Math.max(Math.abs(x), Math.abs(z)) < PLAZA;
  parking.settleIn({ items: items.filter(near).map((item) => ({ ...item, x: item.x + plaza.x })), bikes: bikes.filter(near).map((bike) => ({ ...bike, x: bike.x + plaza.x })) });
  raiseServices(crew, lab.services, 'lab');
  for (const item of exhibitItems(lab)) site.sectors.plan(item);
  const west = field.x - field.w / 2;
  const people = [...EVERYONE.map((species) => ({ species, industry: null })), ...INDUSTRIES.map((industry) => ({ species: 'cat' as const, industry }))];
  people.forEach(({ species, industry }, i) => {
    const actor = new Actor(site.kit, critter(species, industry), industry ? `${species}:${industry}` : species, i);
    const x = west + i * 5;
    actor.root.position.set(x, 0, 25);
    villagers.keep(actor);
    name(industry ?? species, x, 26.4);
  });
  CARS.forEach((_, kind) => {
    const x = west + kind * 5;
    parking.park({ x, z: 32, yaw: 0, kind });
    name(`car:${kind}`, x, 35.4);
  });
  lamps.light(Array.from({ length: Math.floor(avenue.w / 29) }, (_, i) => ({ x: avenue.x - avenue.w / 2 + 14.5 + i * 29, z: (i % 2 ? 1 : -1) * (KERB - 0.6), y: RAISED[SIDEWALK] })));
}
