import { describe, expect, it } from 'vitest';
import { cardPosition } from './tour-position';

const viewport = { width: 1440, height: 900 };
const card = { height: 240 };

describe('position de la bulle de la visite', () => {
  it('se centre quand il n’y a rien à montrer', () => {
    expect(cardPosition(null, card, viewport)).toEqual({ width: 352, top: 330, left: 544 });
  });

  it('se place à droite de la cible', () => {
    const box = { top: 100, left: 10, width: 200, height: 40, inBar: false };
    expect(cardPosition(box, card, viewport)).toEqual({ width: 352, left: 224, top: 100 });
  });

  it('se place sous une cible de la barre de titre, centrée sur elle, et non dans un coin', () => {
    const box = { top: 4, left: 512, width: 416, height: 28, inBar: true };
    expect(cardPosition(box, card, viewport)).toEqual({ width: 352, left: 544, top: 46 });
  });

  it('passe sous la cible puis au-dessus quand la droite manque de place', () => {
    const top = { top: 100, left: 900, width: 500, height: 40, inBar: false };
    expect(cardPosition(top, card, viewport)).toEqual({ width: 352, left: 900, top: 154 });
    const bottom = { ...top, top: 820 };
    expect(cardPosition(bottom, card, viewport)).toEqual({ width: 352, left: 900, top: 566 });
  });

  it('se place à gauche d’une cible haute, et dedans si demandé', () => {
    const tall = { top: 20, left: 700, width: 740, height: 860, inBar: false };
    expect(cardPosition(tall, card, viewport)).toEqual({ width: 352, left: 334, top: 20 });
    const full = { ...tall, left: 100, width: 1330 };
    expect(cardPosition(full, card, viewport, true)).toEqual({ width: 352, left: 1064, top: 34 });
    expect(cardPosition(full, card, viewport)).toEqual({ width: 352, left: 100, top: 648 });
  });

  it('reste dans une fenêtre étroite', () => {
    const narrow = { width: 320, height: 600 };
    expect(cardPosition(null, card, narrow)).toEqual({ width: 296, top: 180, left: 12 });
  });
});
