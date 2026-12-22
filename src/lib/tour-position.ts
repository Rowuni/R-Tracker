/** Placement de la bulle de la visite guidée par rapport à ce qu'elle montre. */

const CARD_WIDTH = 352;
const GAP = 14;
const MARGIN = 12;

export interface TargetBox {
  top: number;
  left: number;
  width: number;
  height: number;
  /** Dans la barre de titre de l'application de bureau. */
  inBar: boolean;
}

interface Size {
  width: number;
  height: number;
}

export interface CardPosition {
  width: number;
  top: number;
  left: number;
}

export function cardPosition(box: TargetBox | null, card: { height: number }, viewport: Size, inside = false): CardPosition {
  const { height } = card;
  const width = Math.min(CARD_WIDTH, viewport.width - 2 * MARGIN);
  if (!box) return { width, top: Math.max(MARGIN, (viewport.height - height) / 2), left: (viewport.width - width) / 2 };
  const clampTop = (top: number) => Math.min(Math.max(MARGIN, top), viewport.height - height - MARGIN);
  const clampLeft = (left: number) => Math.min(Math.max(MARGIN, left), viewport.width - width - MARGIN);
  const below = box.top + box.height + GAP;
  // À droite, la bulle d'une cible de la barre de titre finirait dans le coin de la fenêtre.
  if (box.inBar) return { width, left: clampLeft(box.left + (box.width - width) / 2), top: clampTop(below) };
  const right = box.left + box.width + GAP;
  if (right + width <= viewport.width - MARGIN) return { width, left: right, top: clampTop(box.top) };
  if (below + height <= viewport.height - MARGIN) return { width, left: clampLeft(box.left), top: below };
  if (box.top - GAP - height >= MARGIN) return { width, left: clampLeft(box.left), top: box.top - GAP - height };
  if (box.left - GAP - width >= MARGIN) return { width, left: box.left - GAP - width, top: clampTop(box.top) };
  if (inside) return { width, left: clampLeft(box.left + box.width - width - GAP), top: clampTop(box.top + GAP) };
  return { width, left: clampLeft(box.left), top: viewport.height - height - MARGIN };
}
