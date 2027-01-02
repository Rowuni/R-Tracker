import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input, type Command } from './input';
import { DEFAULT_KEYS } from './keys';
import { PAD_BUTTONS, brandOf, buttonLabel, buttonTint } from './pad';

describe('marque de la manette', () => {
  it.each([
    ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'xbox'],
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'playstation'],
    ['054c-09cc-Wireless Controller', 'playstation'],
    ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'nintendo'],
    ['Manette inconnue', 'xbox'],
  ])('%s', (id, brand) => expect(brandOf(id)).toBe(brand));

  it('nomme un bouton comme il est imprimé, à la même place', () => {
    expect(buttonLabel('xbox', PAD_BUTTONS.interact)).toBe('A');
    expect(buttonLabel('playstation', PAD_BUTTONS.interact)).toBe('✕');
    expect(buttonLabel('nintendo', PAD_BUTTONS.interact)).toBe('B');
    for (const brand of ['xbox', 'playstation', 'nintendo'] as const) for (const button of Object.values(PAD_BUTTONS)) expect(buttonLabel(brand, button)).not.toBe('');
    expect(buttonTint('xbox', 0)).toBeDefined();
    expect(buttonTint('nintendo', 0)).toBeUndefined();
  });
});

describe('manette branchée', () => {
  let pad = { id: 'Xbox', connected: true, axes: [0, 0, 0, 0], buttons: [] as { pressed: boolean }[] };
  const commands: Command[] = [];
  const used: string[] = [];
  let input: Input;
  const press = (...pressed: number[]) => {
    pad.buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) }));
    return input.read();
  };

  beforeEach(() => {
    commands.length = used.length = 0;
    pad = { ...pad, axes: [0, 0, 0, 0] };
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('navigator', { getGamepads: () => [null, pad] });
    input = new Input(new EventTarget() as HTMLElement, DEFAULT_KEYS, (command) => commands.push(command), vi.fn(), vi.fn(), (id) => used.push(id));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('fait chaque action une fois par appui, et sait quand le bouton est tenu', () => {
    press(PAD_BUTTONS.jump);
    press(PAD_BUTTONS.jump);
    expect(commands).toEqual(['jump']);
    expect(input.holds('jump')).toBe(true);
    expect(input.holds('sniff')).toBe(false);
    press();
    expect(input.holds('jump')).toBe(false);
    press(PAD_BUTTONS.new);
    expect(commands).toEqual(['jump', 'new']);
  });

  it('ne compte rien comme tenu pendant qu’une fenêtre est ouverte', () => {
    press(PAD_BUTTONS.jump);
    input.enabled = false;
    press(PAD_BUTTONS.jump);
    expect(input.holds('jump')).toBe(false);
  });

  it('ne se signale que si l’on s’en sert : ni au repos, ni pour un stick qui dérive', () => {
    press();
    pad.axes = [0.12, 0.2, 0, 0];
    press();
    expect(used).toEqual([]);
    pad.axes = [0, -0.9, 0, 0];
    expect(press()).toMatchObject({ y: 0.9 });
    expect(used).toEqual(['Xbox']);
    pad.axes = [0, 0, 0, 0];
    press(PAD_BUTTONS.map);
    expect(used).toEqual(['Xbox', 'Xbox']);
  });
});
