import type { Lamps } from './lamps';
import type { Machinery } from './machinery';
import type { Parking } from './parking';
import type { Plaques } from './plaques';
import type { Site } from './site';
import type { Villagers } from './villagers';

/** Ceux qui bâtissent la ville ensemble. */
export interface Crew {
  site: Site;
  machinery: Machinery;
  lamps: Lamps;
  parking: Parking;
  villagers: Villagers;
  plaques: Plaques;
}
