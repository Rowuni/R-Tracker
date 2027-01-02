import { isTypingTarget } from '@/hooks/use-hotkeys';
import { KEY_ACTIONS, type KeyAction, type Keys } from './keys';
import { PAD_BUTTONS, PAD_TWINS } from './pad';

export type Command = 'interact' | 'jump' | 'map' | 'menu' | 'view' | 'turn' | 'sniff' | 'scent' | 'wheel' | 'rocket' | 'new' | 'console';

type Move = 'forward' | 'back' | 'left' | 'right';
const MOVES: Readonly<Record<Move, readonly [number, number]>> = { forward: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] };
/** Touches fixes, en plus de celles que l'on choisit. */
const FIXED: Readonly<Record<string, KeyAction | 'menu' | 'console'>> = {
  ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'interact', Escape: 'menu', Backquote: 'console',
};
const isMove = (action: string): action is Move => action in MOVES;
const BUTTONS: ReadonlyMap<number, Command> = new Map([
  ...Object.entries(PAD_BUTTONS).map(([action, button]) => [button, action as Command] as const),
  ...Object.entries(PAD_TWINS).map(([button, action]) => [Number(button), action] as const),
]);

/** Ce que fait la manette quand une fenêtre est ouverte. */
export type PadKey = 'confirm' | 'back' | 'previous' | 'next';
const PAD_KEYS: Readonly<Record<number, PadKey>> = { 0: 'confirm', 1: 'back', 9: 'back', 12: 'previous', 14: 'previous', 13: 'next', 15: 'next' };

/** Touche du flair tenue plus longtemps, en millisecondes : elle ouvre la roue au lieu de passer au choix suivant. */
const HOLD = 260;
const DEAD_ZONE = 0.18;
/** Stick assez poussé pour dire que l'on joue à la manette : au repos, un vieux stick dérive. */
const USED = 0.35;

/** Clavier, souris et manette, ramenés à une direction et à quelques commandes. */
export class Input {
  enabled = true;
  yaw = 0;
  pitch = 0;
  zoom = 0;
  lastLook = -Infinity;
  private keys: ReadonlyMap<string, KeyAction | 'menu' | 'console'>;
  /** Touches enfoncées, et ce qu'elles font. */
  private readonly held = new Map<string, KeyAction>();
  private readonly pressed = new Set<number>();
  private readonly element: HTMLElement;
  private readonly onCommand: (command: Command) => void;
  private readonly onTap: (x: number, y: number) => void;
  private readonly onPad: (key: PadKey) => void;
  private readonly onPadUsed: (id: string) => void;
  private holding: ReturnType<typeof setTimeout> | null = null;
  private drag: { id: number; x: number; y: number; moved: number; time: number } | null = null;
  private bound: Keys | null = null;
  private readonly abort = new AbortController();

  constructor(element: HTMLElement, keys: Keys, onCommand: (command: Command) => void, onTap: (x: number, y: number) => void, onPad: (key: PadKey) => void, onPadUsed: (id: string) => void) {
    this.keys = new Map();
    this.bind(keys);
    this.onPad = onPad;
    this.onPadUsed = onPadUsed;
    this.element = element;
    this.onCommand = onCommand;
    this.onTap = onTap;
    const { signal } = this.abort;
    window.addEventListener('keydown', this.keyDown, { signal });
    window.addEventListener('keyup', (e) => {
      if (this.held.get(e.code) === 'scent') this.letGo();
      this.held.delete(e.code);
    }, { signal });
    window.addEventListener('blur', () => this.release(), { signal });
    element.addEventListener('pointerdown', this.pointerDown, { signal });
    element.addEventListener('pointermove', this.pointerMove, { signal });
    element.addEventListener('pointerup', this.pointerUp, { signal });
    element.addEventListener('pointercancel', () => { this.drag = null; }, { signal });
    element.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.zoom += Math.sign(e.deltaY) * 0.9;
    }, { passive: false, signal });
    element.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  }

  bind(keys: Keys): void {
    // Mêmes touches : on ne relâche pas celles que l'on tient.
    if (keys === this.bound) return;
    this.bound = keys;
    this.keys = new Map([...Object.entries(FIXED), ...KEY_ACTIONS.map((action) => [keys[action], action] as const)]);
    this.held?.clear();
  }

  /** Vrai tant que la touche ou le bouton de cette action est enfoncé. */
  /** Turbo : la touche pour courir, ou le bouton de saut de la manette, qui ne sert à rien d'autre au volant. */
  get boosting(): boolean {
    return this.enabled && ([...this.held.values()].includes('run') || this.pressed.has(PAD_BUTTONS.jump));
  }

  holds(action: Exclude<Command, 'menu' | 'console' | 'wheel'>): boolean {
    return this.enabled && ([...this.held.values()].includes(action) || this.pressed.has(PAD_BUTTONS[action]));
  }

  private readonly keyDown = (e: KeyboardEvent): void => {
    // Déjà servie : la touche Échap qui ferme une fenêtre ne doit pas ouvrir le menu.
    if (e.defaultPrevented || !this.enabled || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
    // Les deux touches Majuscule se valent.
    const action = this.keys.get(e.code) ?? (e.code === 'ShiftRight' ? this.keys.get('ShiftLeft') : undefined);
    if (action === undefined) return;
    // Entrée sur un bouton du jeu reste un clic sur ce bouton.
    if (e.code === 'Enter' && e.target instanceof HTMLButtonElement) return;
    e.preventDefault();
    if (action !== 'menu' && action !== 'console') this.held.set(e.code, action);
    if (!isMove(action) && action !== 'run' && !e.repeat) this.press(action);
  };

  /** Une commande, tout de suite ; pour le flair, il faut savoir si l'on tient la touche. */
  private press(command: Command): void {
    if (command !== 'scent') {
      this.onCommand(command);
      return;
    }
    this.forget();
    this.holding = setTimeout(() => {
      this.holding = null;
      if (this.enabled) this.onCommand('wheel');
    }, HOLD);
  }

  /** Touche du flair relâchée avant l'ouverture de la roue. */
  private letGo(): void {
    if (!this.holding) return;
    this.forget();
    if (this.enabled) this.onCommand('scent');
  }

  private forget(): void {
    if (this.holding) clearTimeout(this.holding);
    this.holding = null;
  }

  private readonly pointerDown = (e: PointerEvent): void => {
    if (!this.enabled) return;
    this.element.setPointerCapture(e.pointerId);
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, time: performance.now() };
  };

  private readonly pointerMove = (e: PointerEvent): void => {
    const { drag } = this;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.moved < 6) return;
    this.yaw -= dx * 0.0052;
    this.pitch += dy * 0.004;
    this.lastLook = performance.now();
  };

  private readonly pointerUp = (e: PointerEvent): void => {
    const { drag } = this;
    this.drag = null;
    if (drag && drag.moved < 6 && performance.now() - drag.time < 400) this.onTap(e.clientX, e.clientY);
  };

  /** Direction voulue (x à droite, y vers l'avant), et course. */
  read(): { x: number; y: number; run: boolean } {
    let x = 0;
    let y = 0;
    let run = false;
    const pad = typeof navigator.getGamepads === 'function' ? navigator.getGamepads().find((p) => p !== null && p.connected) : null;
    if (pad?.axes.some((axis) => Math.abs(axis) > USED)) this.onPadUsed(pad.id);
    pad?.buttons.forEach((button, i) => {
      const fresh = button.pressed && !this.pressed.has(i);
      if (button.pressed) this.pressed.add(i);
      else if (this.pressed.delete(i) && BUTTONS.get(i) === 'scent') this.letGo();
      if (!fresh) return;
      this.onPadUsed(pad.id);
      const command = BUTTONS.get(i);
      if (!this.enabled && PAD_KEYS[i]) this.onPad(PAD_KEYS[i]);
      else if (this.enabled && command) this.press(command);
    });
    if (!this.enabled) {
      this.held.clear();
      return { x, y, run };
    }
    for (const action of this.held.values()) {
      if (isMove(action)) {
        x += MOVES[action][0];
        y += MOVES[action][1];
      } else if (action === 'run') run = true;
    }
    if (pad) {
      const [lx = 0, ly = 0, rx = 0, ry = 0] = pad.axes;
      if (Math.hypot(lx, ly) > DEAD_ZONE) {
        x += lx;
        y -= ly;
        run ||= Math.hypot(lx, ly) > 0.92;
      }
      if (Math.hypot(rx, ry) > DEAD_ZONE) {
        this.yaw -= rx * 0.045;
        this.pitch += ry * 0.03;
        this.lastLook = performance.now();
      }
    }
    const length = Math.hypot(x, y);
    return length > 1 ? { x: x / length, y: y / length, run } : { x, y, run };
  }

  get dragging(): boolean {
    return this.drag !== null;
  }

  release(): void {
    this.forget();
    this.held.clear();
  }

  dispose(): void {
    this.forget();
    this.abort.abort();
  }
}
