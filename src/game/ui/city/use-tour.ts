import { useState } from 'react';
import type { Engine } from '../../engine';
import type { Quest, QuestId } from '../../quests';
import type { Save } from '../../save';
import { STEPS } from '../tutorial';
import type { Layers } from './use-layers';
import type { ChangeSave } from './use-save';

/** Grappes offertes à la fin de la visite. */
const WELCOME = 5;

export interface Tour {
  /** Étape de la visite ; null : pas de visite en cours. */
  step: number | null;
  closeIntro: (visit: boolean) => void;
  closeOutro: () => void;
  next: (step: number) => void;
  quit: () => void;
}

/** La visite guidée, de l'accueil au mot de la fin. */
export function useTour(engine: Engine | null, { save, change, quests, layers }: { save: Pick<Save, 'met'>; change: ChangeSave; quests: readonly Quest[]; layers: Layers }): Tour {
  const [step, setStep] = useState<number | null>(null);
  /** Présentations faites : le premier objectif prend le relais. */
  const settle = (): { met: true; tracked: QuestId | null } => ({ met: true, tracked: quests.find((q) => q.target !== null)?.id ?? null });
  return {
    step,
    closeIntro: (visit) => {
      layers.close('intro');
      if (visit) setStep(0);
      else change(settle());
    },
    closeOutro: () => {
      layers.close('outro');
      // Les grappes ne se gagnent qu'une fois, même si l'on refait la visite.
      if (!save.met) engine?.celebrate('small');
      change(({ met, grapes }) => ({ ...settle(), ...(!met && { grapes: { ...grapes, total: grapes.total + WELCOME } }) }));
    },
    next: (step) => {
      if (step < STEPS.length) setStep(step);
      else {
        setStep(null);
        layers.push({ kind: 'outro' });
      }
    },
    quit: () => {
      setStep(null);
      change(settle());
    },
  };
}
