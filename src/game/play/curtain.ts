/** Temps de fermeture, en millisecondes : le même que l'animation de la feuille de style. */
const CLOSING = 260;

interface Transition {
  at: number;
  run: (() => void) | null;
  ready: () => boolean;
  settle: () => void;
}

/** Le rideau noir, le temps de changer de décor. */
export class Curtain {
  readonly element = document.createElement('div');
  private transition: Transition | null = null;

  constructor() {
    this.element.className = 'game-veil';
  }

  get closed(): boolean {
    return this.transition !== null;
  }

  /** `run` change le décor, `ready` dit quand relever le rideau, `settle` pose le renard. */
  fade(run: () => void, ready: () => boolean = () => true, settle: () => void = () => undefined): void {
    if (this.transition) return;
    this.element.classList.add('is-closed');
    this.transition = { at: performance.now() + CLOSING, run, ready, settle };
  }

  step(now: number): void {
    const { transition } = this;
    if (!transition || now < transition.at) return;
    transition.run?.();
    transition.run = null;
    if (!transition.ready()) return;
    this.transition = null;
    transition.settle();
    this.element.classList.remove('is-closed');
  }
}
