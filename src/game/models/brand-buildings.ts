import type { Brand } from '../brands';
import { random, seedOf } from '../core/model';
import { FORMS, LANDMARKS } from './brand-forms';
import { propAt, propHeight } from './brand-props';
import type { Building } from './building-parts';
import { dress } from './industry-buildings';
import type { Draft, Look } from './industry-parts';

/** Le bâtiment d'une entreprise connue : un monument, ou un siège à ses couleurs avec son objet sur le toit. */
export function brandBuilding({ id, look: brand }: Brand, { size, silent = false }: { size: number; silent?: boolean }): Building {
  const extra = size >= 4 ? 2 : size > 1 ? 1 : 0;
  const look: Look = { extra, tint: 0, rand: random(seedOf(id)) };
  if ('landmark' in brand) return dress(LANDMARKS[brand.landmark](look, brand.paint), `brand:${id}:${extra}`, silent);
  const { seat, model, height, ...shell } = FORMS[brand.form](look, brand);
  const draft: Draft = { ...shell, accent: brand.accent, height, model: [...model, ...propAt(brand.prop, brand, seat)] };
  // La pancarte de l'étape flotte à côté de l'objet, jamais devant.
  return dress(draft.board ? draft : { ...draft, height: seat[1] + propHeight(brand.prop) }, `brand:${id}:${extra}`, silent);
}
