import { afterEach, describe, expect, it } from 'vitest';
import { addTourApplication, closeTutorial, openTutorial, tourApplicationIds } from './dialogs';

afterEach(closeTutorial);

describe('candidatures créées pendant la visite', () => {
  it('ne retient que celles créées pendant que la visite est ouverte', () => {
    addTourApplication('avant');
    openTutorial();
    addTourApplication('essai');
    expect(tourApplicationIds()).toEqual(['essai']);
  });

  it('repart de zéro à chaque visite, sans oublier si elle est déjà ouverte', () => {
    openTutorial();
    addTourApplication('premiere');
    openTutorial();
    expect(tourApplicationIds()).toEqual(['premiere']);
    closeTutorial();
    openTutorial();
    expect(tourApplicationIds()).toEqual([]);
  });
});
