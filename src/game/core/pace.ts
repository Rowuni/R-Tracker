/** auto : le jeu s'adapte à l'ordinateur. sharp : toujours net. smooth : toujours léger. */
export const QUALITIES = ['auto', 'sharp', 'smooth'] as const;
export type Quality = (typeof QUALITIES)[number];

interface Load {
  /** Part des pixels de l'écran, en largeur comme en hauteur. */
  ratio: number;
  /** Les ombres se redessinent une image sur tant. */
  shadows: number;
}
/** Du plus beau au plus léger : les ombres d'abord, la netteté ensuite. */
const LOADS: readonly Load[] = [{ ratio: 1, shadows: 1 }, { ratio: 1, shadows: 2 }, { ratio: 0.9, shadows: 2 }, { ratio: 0.8, shadows: 2 }, { ratio: 0.75, shadows: 2 }];
const LIGHTEST = LOADS.length - 1;

/** Durée d'une mesure, et temps laissé à la ville pour s'installer, en millisecondes. */
const [SPAN, SETTLE] = [2000, 5000];
/** En moyenne, sous 40 images par seconde on allège ; au-dessus de 52, on peut remonter. */
const [SLOW, FAST] = [25, 19.2];
/** Part des images les plus longues que l'on oublie : un accroc n'est pas une lenteur. */
const HICCUPS = 0.1;
/** Mesures lentes avant d'alléger, et bonnes mesures avant de remonter ; chaque rechute double l'attente. */
const [DOWN, UP, UP_MAX] = [2, 4, 32];
/** Alléger au plus n'a presque rien changé : ce n'est pas la carte graphique. On n'y revient pas avant ce nombre de mesures. */
const [USEFUL, REST] = [0.9, 30];

/** Choisit la qualité de l'image d'après la durée des dernières images. */
export class Pace {
  private quality: Quality = 'auto';
  private level = 0;
  private times: number[] = [];
  private total = 0;
  private settling = SETTLE;
  private slow = 0;
  private good = 0;
  private patience = UP;
  /** Mesures depuis que l'on est remonté. */
  private since = Infinity;
  /** Durée d'une image avant d'alléger. */
  private start = 0;
  private rest = 0;

  get load(): Load {
    return LOADS[this.quality === 'auto' ? this.level : this.quality === 'sharp' ? 0 : LIGHTEST];
  }

  choose(quality: Quality): void {
    this.quality = quality;
  }

  /** Oublie la mesure en cours : une page est ouverte, ou la fenêtre est cachée. */
  skip(): void {
    this.times = [];
    this.total = 0;
  }

  /** Une image de plus, en millisecondes ; vrai si la qualité change. */
  add(ms: number): boolean {
    if (this.quality !== 'auto') return false;
    if (this.settling > 0) {
      this.settling -= ms;
      return false;
    }
    this.times.push(ms);
    this.total += ms;
    if (this.total < SPAN) return false;
    const kept = this.times.sort((a, b) => a - b).slice(0, Math.max(1, Math.floor(this.times.length * (1 - HICCUPS))));
    this.skip();
    const before = this.level;
    this.judge(kept.reduce((sum, time) => sum + time, 0) / kept.length);
    return this.level !== before;
  }

  private judge(mean: number): void {
    this.since++;
    if (this.rest > 0) {
      this.rest--;
      return;
    }
    this.slow = mean > SLOW ? this.slow + 1 : 0;
    this.good = mean < FAST ? this.good + 1 : 0;
    if (this.slow >= DOWN) this.lighten(mean);
    else if (this.good >= this.patience && this.level > 0) {
      this.level--;
      this.good = this.since = 0;
    }
  }

  private lighten(mean: number): void {
    this.slow = 0;
    if (this.level === 0) this.start = mean;
    if (this.since <= UP) this.patience = Math.min(UP_MAX, this.patience * 2);
    this.since = Infinity;
    if (this.level < LIGHTEST) this.level++;
    else if (mean > this.start * USEFUL) {
      this.level = 0;
      this.rest = REST;
    }
  }
}
