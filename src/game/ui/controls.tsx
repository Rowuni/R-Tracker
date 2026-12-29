import { Gamepad2, Keyboard, Menu, RotateCcw } from 'lucide-react';
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { DEFAULT_KEYS, KEY_ACTIONS, canBind, rebind, type KeyAction, type Keys } from '../core/keys';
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
const Pad = ({ children, color }: { children: ReactNode; color?: string }) => <kbd className="g-key !rounded-full" style={color ? { background: color } : undefined}>{children}</kbd>;

/** Le nom de chaque action, dans l'ordre où elles s'affichent. */
export const ACTION_LABELS: Readonly<Record<KeyAction, string>> = {
  forward: t('Avancer'), back: t('Reculer'), left: t('Aller à gauche'), right: t('Aller à droite'), run: t('Courir'), jump: t('Sauter'),
  interact: t('Agir'), sniff: t('Flairer une piste'), rocket: t('Tirer une fusée'), map: t('Plan'), new: t('Nouvelle candidature'), view: t('Changer de vue'), turn: t('Tourner la vue'),
};

const MOUSE: readonly [MousePart, string][] = [
  ['click', t('Se déplacer')],
  ['drag', t('Tourner la vue')],
  ['wheel', t('Rapprocher ou éloigner')],
];

const PAD: readonly [ReactNode, string][] = [
  [<Pad key="l">L</Pad>, t('Se déplacer, courir à fond')],
  [<Pad key="r">R</Pad>, t('Tourner la vue')],
  [<Pad key="a" color="#a9dc9a">A</Pad>, t('Agir, valider')],
  [<Pad key="b" color="#f2a59b">B</Pad>, t('Sauter, revenir')],
  [<Pad key="x" color="#a7c9f2">X</Pad>, t('Flairer une piste')],
  [<Pad key="y" color="#f5dc88">Y</Pad>, t('Plan')],
  [<><Key>LB</Key><Key>RB</Key></>, t('Quart de tour')],
  [<Pad key="r3">R3</Pad>, t('Changer de vue')],
  [<Key key="up">↑</Key>, t('Tirer une fusée')],
  [<Key key="s"><Menu className="size-3.5" /></Key>, t('Pause')],
];

const Row = ({ sign, children }: { sign: ReactNode; children: string }) => (
  <div className="contents"><dt className="flex justify-end gap-1">{sign}</dt><dd>{children}</dd></div>
);

const GRID = 'grid min-h-52 grid-cols-[auto_1fr] content-start items-center gap-x-3 gap-y-1.5 text-sm sm:grid-cols-[auto_1fr_auto_1fr]';

const TABS: readonly [Device, string, ReactNode][] = [
  ['keyboard', t('Clavier'), <Keyboard key="k" />],
  ['mouse', t('Souris'), <MouseIcon key="m" className="!h-5 !w-6" />],
  ['pad', t('Manette'), <Gamepad2 key="p" />],
];

const hasPad = (): boolean => typeof navigator.getGamepads === 'function' && navigator.getGamepads().some((pad) => pad?.connected);

interface ControlsProps {
  keys: Keys;
  onKeys: (keys: Keys) => void;
}

/** Les commandes, une manière de jouer à la fois. Celles du clavier se changent d'un clic. */
export function Controls({ keys, onKeys }: ControlsProps) {
  const [device, setDevice] = useState<Device>(() => (hasPad() ? 'pad' : 'keyboard'));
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
          {device === 'pad' && PAD.map(([sign, label]) => <Row key={label} sign={sign}>{label}</Row>)}
        </dl>
      )}
    </div>
  );
}

function Keymap({ keys, onKeys }: ControlsProps) {
  const [waiting, setWaiting] = useState<KeyAction | null>(null);
  const [note, setNote] = useState('');
  const heard = useEffectEvent((e: KeyboardEvent) => {
    if (!waiting) return;
    // Cette frappe choisit une touche : elle ne ferme pas le menu et n'active pas le bouton.
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.code === 'Escape') {
      setWaiting(null);
      setNote('');
      return;
    }
    if (!canBind(e.code)) {
      setNote(t('Cette touche est réservée, essayez-en une autre.'));
      return;
    }
    const next = rebind(keys, waiting, e.code);
    const swapped = KEY_ACTIONS.find((action) => action !== waiting && next[action] !== keys[action]);
    setNote(swapped ? t('{0} passe sur la touche {1}.', ACTION_LABELS[swapped], labelOf(next[swapped])) : '');
    setWaiting(null);
    onKeys(next);
  });
  useEffect(() => {
    if (!waiting) return undefined;
    const listen = (e: KeyboardEvent) => heard(e);
    window.addEventListener('keydown', listen, { capture: true });
    return () => window.removeEventListener('keydown', listen, { capture: true });
  }, [waiting]);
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
                  onClick={() => { setWaiting(on ? null : action); setNote(''); }}
                  onBlur={() => setWaiting(null)}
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
        {custom && <button type="button" className="g-btn g-btn-small" onClick={() => { onKeys(DEFAULT_KEYS); setNote(''); }}><RotateCcw /> {t('Touches d’origine')}</button>}
      </div>
    </>
  );
}
