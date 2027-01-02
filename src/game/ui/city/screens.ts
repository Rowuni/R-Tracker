import type { ScreenRect } from '../../core/shot';
import type { Engine } from '../../engine';
import type { CityState, Moves } from './moves';
import type { Tour } from './use-tour';

/** Ce que reçoit chaque page ou panneau de la pile. */
interface ScreenProps {
  city: CityState;
  moves: Moves;
  engine: Engine | null;
}

export interface PageProps extends ScreenProps {
  /** Où la page s'affiche dans le décor. */
  stage: ScreenRect | null;
}

export interface OverlayProps extends ScreenProps {
  engine: Engine;
  tour: Tour;
  onQuit: () => void;
}
