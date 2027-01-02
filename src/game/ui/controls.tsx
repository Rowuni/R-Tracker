import { Gamepad2, Keyboard, RotateCcw } from 'lucide-react';
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { DEFAULT_KEYS, KEY_ACTIONS, canBind, rebind, type KeyAction, type Keys } from '../core/keys';
import { buttonLabel, buttonTint, PAD_BUTTONS, brandOf, type PadBrand } from '../core/pad';
import { PadSign, useDevice } from './device';
import { labelOf } from './keys';

type Device = 'keyboard' | 'mouse' | 'pad';
type MousePart = 'click' | 'drag' | 'wheel';

/** Souris dessinée, la partie à utiliser en orange. */
function MouseIcon({ part, className }: { part?: MousePart; className?: string }) {
  const ink = 'var(--g-ink)';
  return (
    <svg viewBox="0 0 30 26" className={cn('h-7 w-8', className)} aria-hidden fill="none" stroke={ink} strokeWidth="2">
      <path d="M7 3h16v20H7z" fill="#fff" />
      {part === 'click' && <path d="M7 3h8v8H7z" fill="var(--g-orange)" />}
      <path d="M7 11h16M15 3v8" />
      <path d="M13.5 5h3v4h-3z" fill={part === 'wheel' ? 'var(--g-orange)' : '#fff'} />
      {part === 'drag' && <path d="M4.5 14 1.5 17l3 3M25.5 14l3 3-3 3" stroke="var(--g-teal)" strokeWidth="2.5" />}
      {part === 'wheel' && <path d="M1.5 7 4 4l2.5 3M1.5 17 4 20l2.5-3" stroke="var(--g-teal)" strokeWidth="2.5" />}
    </svg>
  );
}

const Key = ({ children }: { children: ReactNode }) => <kbd className="g-key">{children}</kbd>;

const ACTION_LABELS: Readonly<Record<KeyAction, string>> = {
  forward: t('Avancer'), back: t('Reculer'), left: t('Aller à gauche'), right: t('Aller à droite'), run: t('Courir, turbo en voiture'), jump: t('Sauter'),
  interact: t('Agir'), sniff: t('Flairer une piste'), scent: t('Choisir quoi flairer, ou tenir pour la roue'), rocket: t('Tirer une fusée'), map: t('Plan'), new: t('Nouvelle candidature'), view: t('Changer de vue'), turn: t('Tourner la vue'),
};

const MOUSE: readonly [MousePart, string][] = [
  ['click', t('Se déplacer')],
  ['drag', t('Tourner la vue')],
  ['wheel', t('Rapprocher ou éloigner')],
];

/** Les boutons, avec les noms de cette marque de manette. */
function padRows(brand: PadBrand): [ReactNode, string][] {
  const sign = (button: number) => <PadSign key={button} label={buttonLabel(brand, button)} tint={buttonTint(brand, button)} />;
  return [
    [<PadSign key="l" label="L" />, t('Se déplacer, courir à fond')],
    [<PadSign key="r" label="R" />, t('Tourner la vue')],
    [sign(PAD_BUTTONS.interact), t('Agir, valider')],
    [sign(PAD_BUTTONS.jump), t('Sauter, turbo, revenir')],
    [sign(PAD_BUTTONS.sniff), t('Flairer une piste')],
    [sign(PAD_BUTTONS.scent), t('Choisir quoi flairer, ou tenir pour la roue')],
    [sign(PAD_BUTTONS.map), t('Plan')],
    [<>{sign(4)}{sign(5)}</>, t('Quart de tour')],
    [sign(PAD_BUTTONS.view), t('Changer de vue')],
    [sign(PAD_BUTTONS.rocket), t('Tirer une fusée')],
    [sign(PAD_BUTTONS.new), t('Nouvelle candidature')],
    [sign(PAD_BUTTONS.menu), t('Pause')],
  ];
}

const Row = ({ sign, children }: { sign: ReactNode; children: string }) => (
  <div className="contents"><dt className="flex justify-end gap-1">{sign}</dt><dd>{children}</dd></div>
);

const GRID = 'grid min-h-52 grid-cols-[auto_1fr] content-start items-center gap-x-3 gap-y-1.5 text-sm sm:grid-cols-[auto_1fr_auto_1fr]';

const TABS: readonly [Device, string, ReactNode][] = [
  ['keyboard', t('Clavier'), <Keyboard key="k" />],
  ['mouse', t('Souris'), <MouseIcon key="m" className="!h-5 !w-6" />],
  ['pad', t('Manette'), <Gamepad2 key="p" />],
];

/** Marque de la manette branchée, même si l'on joue au clavier. */
const pluggedIn = (): PadBrand => brandOf((typeof navigator.getGamepads === 'function' && navigator.getGamepads().find((pad) => pad?.connected)?.id) || '');

interface ControlsProps {
  keys: Keys;
  onKeys: (keys: Keys) => void;
}

/** Les commandes, une manière de jouer à la fois. Celles du clavier se changent d'un clic. */
export function Controls({ keys, onKeys }: ControlsProps) {
  const inHand = useDevice();
  const [device, setDevice] = useState<Device>(() => (inHand === 'keyboard' ? 'keyboard' : 'pad'));
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label={t('Commandes')}>
        {TABS.map(([id, label, icon]) => (
          <button key={id} type="button" aria-pressed={device === id} onClick={() => setDevice(id)} className={cn('g-btn g-btn-small', device === id && 'g-btn-main')}>{icon} {label}</button>
        ))}
      </div>
      {device === 'keyboard' ? <Keymap keys={keys} onKeys={onKeys} /> : (
        <dl className={GRID}>
          {device === 'mouse' && MOUSE.map(([part, label]) => <Row key={part} sign={<MouseIcon part={part} />}>{label}</Row>)}
          {device === 'pad' && padRows(inHand === 'keyboard' ? pluggedIn() : inHand).map(([sign, label]) => <Row key={label} sign={sign}>{label}</Row>)}
        </dl>
      )}
    </div>
  );
}

/** L'action qui attend sa nouvelle touche, et ce que le dernier choix a changé. */
function useRebinding({ keys, onKeys }: ControlsProps) {
  const [waiting, setWaiting] = useState<KeyAction | null>(null);
  const [note, setNote] = useState('');
  const ask = (action: KeyAction | null, note = '') => {
    setWaiting(action);
    setNote(note);
  };
  const heard = useEffectEvent((e: KeyboardEvent) => {
    if (!waiting) return;
    // Cette frappe choisit une touche : elle ne ferme pas le menu et n'active pas le bouton.
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.code === 'Escape') ask(null);
    else if (!canBind(e.code)) setNote(t('Cette touche est réservée, essayez-en une autre.'));
    else {
      const next = rebind(keys, waiting, e.code);
      const swapped = KEY_ACTIONS.find((action) => action !== waiting && next[action] !== keys[action]);
      ask(null, swapped && t('{0} passe sur la touche {1}.', ACTION_LABELS[swapped], labelOf(next[swapped])));
      onKeys(next);
    }
  });
  useEffect(() => {
    if (!waiting) return undefined;
    const listen = (e: KeyboardEvent) => heard(e);
    window.addEventListener('keydown', listen, { capture: true });
    return () => window.removeEventListener('keydown', listen, { capture: true });
  }, [waiting]);
  return { waiting, note, ask, forget: () => setWaiting(null) };
}

function Keymap({ keys, onKeys }: ControlsProps) {
  const { waiting, note, ask, forget } = useRebinding({ keys, onKeys });
  const custom = KEY_ACTIONS.some((action) => keys[action] !== DEFAULT_KEYS[action]);
  return (
    <>
      <dl className={GRID}>
        {KEY_ACTIONS.map((action) => {
          const label = ACTION_LABELS[action];
          const on = waiting === action;
          return (
            <Row
              key={action}
              sign={(
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={t('Changer la touche de l’action {0} ({1})', label, labelOf(keys[action]))}
                  onClick={() => ask(on ? null : action)}
                  onBlur={forget}
                  className={cn('g-key cursor-pointer hover:bg-(--g-soft)', on && 'animate-pulse !bg-(--g-orange)')}
                >
                  {on ? '…' : labelOf(keys[action])}
                </button>
              )}
            >
              {label}
            </Row>
          );
        })}
        <Row sign={<Key>{t('Échap')}</Key>}>{t('Pause')}</Row>
        <Row sign={<Key>{labelOf('Backquote')}</Key>}>{t('Console')}</Row>
      </dl>
      <div className="mt-3 flex min-h-9 flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm text-(--g-dim)">{waiting ? t('Appuyez sur la nouvelle touche, ou sur Échap pour annuler.') : note || t('Cliquez sur une touche pour la changer.')}</p>
        {custom && <button type="button" className="g-btn g-btn-small" onClick={() => { onKeys(DEFAULT_KEYS); ask(null); }}><RotateCcw /> {t('Touches d’origine')}</button>}
      </div>
    </>
  );
}
