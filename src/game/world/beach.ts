import { hash, type Model } from '../core/model';
import { DRIFTWOOD, PICNIC, SANDCASTLE, SURFBOARDS, VOLLEY, deckchair } from '../models/beach';
import { ROWBOAT } from '../models/gardens';
import { PALM, beachParasol, cabin, towel } from '../models/nature';
import { PORT, SHORE_LINE, type Plan } from './layout';
import { FROND, LARGE, PROP } from './recipes';
import { SEASONAL_RECIPES } from './seasonal';
import type { Season } from '../season';
import type { Item, Recipe } from './sectors';

const [BLUE, ORANGE, RED, GREEN] = [0x4a8fbf, 0xf2a03d, 0xd9655b, 0x2f9e8f];
const COLORS = [BLUE, ORANGE, RED, GREEN];
const prop = (key: string, model: Model, extra: Partial<Recipe> = {}): Recipe => ({ key: `beach:${key}`, model, options: PROP, solid: true, reach: 3, ...extra });
const FINE = { voxel: 0.0625 };
const RECIPES = {
  cabins: COLORS.map((color, i): Recipe => ({ key: `cabin:${i}`, model: cabin(color), options: LARGE, solid: true })),
  parasols: COLORS.map((color, i): Recipe => ({ key: `beach-parasol:${i}`, model: beachParasol(color), options: PROP, solid: [0.3, 2] })),
  towels: COLORS.map((color, i): Recipe => ({ key: `towel:${i}`, model: towel(color), options: FINE, shadow: false })),
  chairs: COLORS.map((color, i) => prop(`chair:${i}`, deckchair(color), { options: FINE })),
  palm: { key: 'palm', model: PALM, options: FROND, solid: [0.55, 3] } satisfies Recipe,
  castle: prop('castle', SANDCASTLE, { options: FINE }), boards: prop('boards', SURFBOARDS), volley: prop('volley', VOLLEY, { options: FINE }), picnic: prop('picnic', PICNIC, { options: FINE }), wood: prop('wood', DRIFTWOOD, { options: FINE }), boat: prop('boat', ROWBOAT),
};

export const BEACH_RECIPES: readonly Recipe[] = Object.values(RECIPES).flat();

interface Sand {
  /** Hauteur du sable si tout ce rectangle est plat et au sec, sinon null. */
  level: (x: number, z: number, hx: number, hz: number) => number | null;
}

/** Longueur d'un coin de plage : un parasol, un filet de volley, une barque… */
const SPAN = 8;
/** Part des coins où il n'y a que du sable, et parfois un palmier. Hors saison, la plage se vide. */
const QUIET: Readonly<Record<Season, number>> = { summer: 0.4, spring: 0.6, autumn: 0.7, winter: 0.7 };
/** Plage de la place et abords de la maison, déjà aménagés : on commence de chaque côté. */
const TIDY = { from: -112, to: -28 } as const;

/** Chaque coin de sable tire son décor au sort, toujours le même. */
export function beachItems({ west, east }: Plan['town'], { level }: Sand, season: Season = 'summer'): Item[] {
  const items: Item[] = [];
  /** Pose l'objet sur la première bande de sable assez large, depuis `from` mètres du boulevard. */
  const put = (recipe: Recipe, x: number, from: number, [hx, hz]: readonly [number, number], yaw = 0, scale = 1): Item | null => {
    for (let step = 0; step < 12; step++) {
      const z = SHORE_LINE + from + step * 0.5;
      const y = level(x, z, hx, hz);
      if (y === null) continue;
      const item: Item = { recipe, x, z, y, yaw, scale };
      items.push(item);
      return item;
    }
    return null;
  };
  const shade = (x: number, color: number, from: number) => {
    // Personne ne bronze en hiver : un bonhomme de neige prend la place.
    if (season === 'winter') {
      put(color % 2 ? SEASONAL_RECIPES.foxman : SEASONAL_RECIPES.snowman, x, from, [0.8, 0.8], color);
      return;
    }
    const parasol = put(RECIPES.parasols[color], x, from, [1.6, 1.1]);
    if (parasol) items.push({ ...parasol, recipe: RECIPES.towels[color], x: x + 1.1 });
  };
  for (let slot = Math.ceil((west - 6) / SPAN); slot * SPAN < east + 6; slot++) {
    const x = slot * SPAN;
    if ((x > TIDY.from - SPAN && x < PORT.x + PORT.w / 2 + 5) || (x > TIDY.from && x < TIDY.to)) continue;
    const draw = (salt: number) => hash(slot, salt, 21);
    const [color, side] = [Math.floor(draw(1) * 4), draw(2) < 0.5 ? -1 : 1];
    const from = 2.5 + draw(3) * 2.5;
    // Une rangée de palmiers, irrégulière, le long du boulevard.
    if (draw(7) < 0.5) put(RECIPES.palm, x + 3.9 + (draw(8) - 0.5), 1.2, [0.5, 0.4], draw(9) * 6, 1.1 + draw(10) * 0.35);
    if (draw(11) < QUIET[season]) continue;
    switch (Math.floor(draw(4) * 9)) {
      case 0: shade(x - 2, color, from); shade(x + 2.2, (color + 1) % 4, from + 1); break;
      case 1: shade(x + side * 2, color, from); put(RECIPES.castle, x - side * 1.6, 5, [1, 0.8], draw(5)); break;
      case 2: for (const k of [-1, 0, 1]) put(RECIPES.cabins[(color + k + 4) % 4], x + k * 2.6, 1.5, [1.1, 0.6]); break;
      case 3: put(RECIPES.volley, x, 3.5, [3.4, 1.2]); break;
      case 4: put(RECIPES.boards, x + side, 1.8, [1.1, 0.4]); put(RECIPES.chairs[color], x - side * 2, from + 1, [0.6, 0.8]); put(RECIPES.chairs[color], x - side * 3.2, from + 1, [0.6, 0.8]); break;
      case 5: put(RECIPES.boat, x, 4.5, [1, 1], side * 1.1); put(RECIPES.wood, x + side * 2.8, 6, [0.9, 0.7], draw(5) * 3); break;
      case 6: put(RECIPES.chairs[color], x - 0.8, from, [0.6, 0.8], 0.1); put(RECIPES.chairs[(color + 2) % 4], x + 0.8, from, [0.6, 0.8], -0.1); put(RECIPES.picnic, x + 2.6, from, [0.8, 0.5]); break;
      case 7: shade(x, color, from); put(RECIPES.picnic, x - 1.8, from + 0.5, [0.8, 0.5]); break;
      default: put(RECIPES.wood, x, 5, [0.9, 0.7], draw(5) * 6); put(RECIPES.castle, x + side * 2.6, 6, [1, 0.8], draw(6));
    }
  }
  return items;
}
