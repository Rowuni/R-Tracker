import { describe, expect, it } from 'vitest';
import type { RecapStep } from '@shared/recap';
import { RECAP_HEIGHT, recapSvg, svgDataUrl, type RecapTexts } from './recap-svg';

const TEXTS: RecapTexts = {
  title: 'Ma recherche', headline: '80 <envoyées> & 1 acceptée', footer: 'R-Tracker',
  stages: { sent: 'Envoyées', responded: 'Réponses', interviews: 'Entretiens', offers: 'Propositions', accepted: 'Acceptées' },
  exits: { silent: 'Sans réponse', refused: 'Refus', withdrawn: 'Abandonnées', ongoing: 'En attente' },
};

const STEPS: RecapStep[] = [
  { stage: 'sent', count: 80, exits: [{ exit: 'silent', count: 50 }, { exit: 'refused', count: 1 }, { exit: 'withdrawn', count: 1 }, { exit: 'ongoing', count: 1 }] },
  { stage: 'responded', count: 27, exits: [{ exit: 'refused', count: 18 }] },
  { stage: 'interviews', count: 9, exits: [{ exit: 'refused', count: 7 }] },
  { stage: 'offers', count: 2, exits: [{ exit: 'withdrawn', count: 1 }] },
  { stage: 'accepted', count: 1, exits: [] },
];

describe('image du bilan', () => {
  it('échappe les textes et tient dans l’image, même avec une foule de petites issues', () => {
    const svg = recapSvg(STEPS, TEXTS);
    expect(svg).toContain('80 &#60;envoyées&#62; &#38; 1 acceptée');
    const bottoms = [...svg.matchAll(/<text x="[\d.]+" y="([\d.]+)" font-size="16"/g)].map((m) => Number(m[1]));
    expect(bottoms.length).toBeGreaterThan(9);
    expect(Math.max(...bottoms)).toBeLessThan(RECAP_HEIGHT - 40);
    expect(svg).not.toMatch(/NaN|undefined/);
  });

  it('s’arrête à la dernière étape atteinte', () => {
    const svg = recapSvg([{ stage: 'sent', count: 3, exits: [{ exit: 'ongoing', count: 3 }] }, { stage: 'responded', count: 0, exits: [] }], TEXTS);
    expect(svg).toContain('En attente');
    expect(svg).not.toContain('Réponses');
    expect(svgDataUrl(svg)).toMatch(/^data:image\/svg\+xml;charset=utf-8,%3Csvg/);
  });

  it('occupe la hauteur disponible quand il y a peu d’issues', () => {
    const svg = recapSvg([{ stage: 'sent', count: 3, exits: [{ exit: 'ongoing', count: 3 }] }], TEXTS);
    const heights = [...svg.matchAll(/<rect x="[\d.]+" y="[\d.]+" width="14" height="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(Math.max(...heights)).toBe(400);
  });
});
