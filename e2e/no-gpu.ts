import type { Page } from '@playwright/test';

/**
 * Les machines de la CI n'ont pas de carte graphique : une seule image de la ville leur demande plus d'une seconde.
 * Le jeu y tourne donc en entier, sauf le remplissage des pixels. Ailleurs, tout est dessiné.
 */
export async function skipDrawing(page: Page): Promise<void> {
  if (!process.env.CI) return;
  await page.addInitScript(() => {
    const nothing = (): void => undefined;
    Object.assign(WebGL2RenderingContext.prototype, { drawArrays: nothing, drawElements: nothing, drawRangeElements: nothing, drawArraysInstanced: nothing, drawElementsInstanced: nothing });
  });
}
