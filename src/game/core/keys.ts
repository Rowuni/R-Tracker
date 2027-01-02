/** Touches du clavier, par position : la même place sur un clavier français, belge ou anglais. */

export const KEY_ACTIONS = ['forward', 'back', 'left', 'right', 'run', 'jump', 'interact', 'sniff', 'scent', 'rocket', 'map', 'new', 'view', 'turn'] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number];
export type Keys = Readonly<Record<KeyAction, string>>;

export const DEFAULT_KEYS: Keys = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', run: 'ShiftLeft', jump: 'Space',
  interact: 'KeyE', sniff: 'KeyF', scent: 'KeyG', rocket: 'KeyX', map: 'KeyC', new: 'KeyN', view: 'KeyV', turn: 'KeyR',
};

/** Prises par le jeu ou par le système : elles ne se changent pas. */
const RESERVED = /^(?:Escape|Enter|Tab|Backquote|Arrow\w+|Control\w+|Alt\w+|Meta\w+|F\d+|CapsLock|ContextMenu|Unidentified|)$/;
export const canBind = (code: string): boolean => !RESERVED.test(code);

/** Donne une touche à une action ; si elle servait déjà, les deux actions échangent leurs touches. */
export function rebind(keys: Keys, action: KeyAction, code: string): Keys {
  if (!canBind(code)) return keys;
  const wanted = code === 'ShiftRight' ? 'ShiftLeft' : code;
  const other = KEY_ACTIONS.find((a) => a !== action && keys[a] === wanted);
  return { ...keys, [action]: wanted, ...(other && { [other]: keys[action] }) };
}

/** Touches de secours, quand celle d'une action nouvelle sert déjà à autre chose. */
const SPARE = ['KeyX', 'KeyB', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'KeyU', 'KeyI', 'KeyO', 'KeyP'];

/** Une partie enregistrée peut contenir deux fois la même touche, ou une touche interdite : on repart alors des touches d'origine. */
export function validKeys(keys: Partial<Keys> | undefined): Keys {
  const merged: Record<KeyAction, string> = { ...DEFAULT_KEYS, ...keys };
  // Une action ajoutée depuis la dernière partie ne doit pas effacer les choix déjà faits.
  if (keys) {
    const chosen = new Set(Object.values(keys));
    for (const action of KEY_ACTIONS) {
      if (keys[action] !== undefined || !chosen.has(merged[action])) continue;
      merged[action] = SPARE.find((code) => !KEY_ACTIONS.some((other) => merged[other] === code)) ?? merged[action];
    }
  }
  const codes = KEY_ACTIONS.map((action) => merged[action]);
  return new Set(codes).size === codes.length && codes.every(canBind) ? merged : DEFAULT_KEYS;
}

const AZERTY: Readonly<Record<string, string>> = { KeyQ: 'A', KeyW: 'Z', KeyA: 'Q', KeyZ: 'W', KeyM: ',', Semicolon: 'M', Comma: ';', Period: ':', Slash: '!', Backquote: '²' };

/** Ce qui est écrit sur la touche. `printed` : le clavier de l'ordinateur, quand le navigateur le connaît. */
export function keyLabel(code: string, printed: ReadonlyMap<string, string> | null, french: boolean): string {
  const known = printed?.get(code);
  if (known) return known.toUpperCase();
  if (french && Object.hasOwn(AZERTY, code)) return AZERTY[code];
  return code === 'Backquote' ? '`' : code.replace(/^(?:Key|Digit|Numpad)/, '');
}
