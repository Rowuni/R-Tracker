import { ChevronDown, ChevronUp, Footprints, Menu, Plus, X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { toLocalISODateTime } from '@shared/dates';
import type { Progress } from '@shared/progress';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { LOCALE, t } from '@/lib/i18n';
import type { IconId } from '../core/bitmap';
import { kmh, type Turbo } from '../core/drive';
import type { Keys } from '../core/keys';
import type { Quest, QuestId } from '../quests';
import type { Scent } from '../save';
import { KeySign, signOf, useDevice } from './device';
import type { Choice, Dialogue } from './dialogues';
import { labelOf } from './keys';
import { PixelIcon } from './pixels';
import { questTitle, SCENTS } from './texts';

interface StatusProps {
  progress: Progress | null;
  purse: number;
}

/** Niveau, XP et raisins ; les XP gagnés s'envolent au-dessus. */
export function Status({ progress, purse }: StatusProps) {
  const [gains, setGains] = useState<{ id: number; text: string }[]>([]);
  const before = useRef<number | null>(null);
  const xp = progress?.xp;
  useEffect(() => {
    if (xp === undefined) return undefined;
    const previous = before.current;
    before.current = xp;
    if (previous === null || xp <= previous) return undefined;
    const id = performance.now();
    setGains((list) => [...list, { id, text: t('+{0} XP', xp - previous) }]);
    const timer = setTimeout(() => setGains((list) => list.filter((g) => g.id !== id)), 2400);
    return () => clearTimeout(timer);
  }, [xp]);
  return (
    <div className="g-card pointer-events-auto relative flex items-center gap-3 py-2 pr-4 pl-2.5">
      <span className="grid size-11 shrink-0 place-items-center border-3 border-(--g-ink) bg-(--g-orange) font-display text-xl font-extrabold" title={progress ? t('Niveau {0}', progress.level) : undefined}>{progress?.level ?? 1}</span>
      <div className="min-w-32">
        <p className="flex items-baseline justify-between gap-4 text-xs font-semibold tabular-nums">
          <span>{t('{0} XP', formatNumber(xp ?? 0))}</span>
          <span className="inline-flex items-center gap-1 self-center" title={t('Grappes en poche')}><PixelIcon id="grapes" className="size-4.5" /> {purse}</span>
        </p>
        <div className="mt-1 h-3 overflow-hidden border-2 border-(--g-ink) bg-white">
          <div className="h-full bg-(--g-teal) transition-[width] duration-700" style={{ width: `${progress ? (progress.levelXp / progress.levelSize) * 100 : 0}%` }} />
        </div>
      </div>
      {gains.map((g) => <span key={g.id} className="g-float absolute top-1 left-full ml-3 font-display text-2xl font-extrabold whitespace-nowrap text-white [text-shadow:0_2px_0_#2b3347,0_0_4px_#2b3347]">{g.text}</span>)}
    </div>
  );
}

const WEEKDAY = new Intl.DateTimeFormat(LOCALE, { weekday: 'short' });
const DAY = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' });
const TIME = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });

/** « Lun. », « Mon. » : trois lettres, une majuscule et un point, dans toutes les langues. */
function shortWeekday(date: Date): string {
  const name = WEEKDAY.format(date).replace('.', '').slice(0, 3);
  return `${name[0].toUpperCase()}${name.slice(1)}.`;
}

export function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // À la minute suivante, pour ne pas afficher l'heure en retard.
    const timer = setTimeout(() => setNow(new Date()), 60_050 - (now.getTime() % 60_000));
    return () => clearTimeout(timer);
  }, [now]);
  return (
    <time dateTime={toLocalISODateTime(now)} className="g-card pointer-events-auto flex flex-col justify-center px-3 py-1.5 leading-tight whitespace-nowrap tabular-nums">
      <span className="text-xs font-semibold text-(--g-dim)">{shortWeekday(now)} {DAY.format(now)}</span>
      <span className="font-display text-lg font-bold">{TIME.format(now)}</span>
    </time>
  );
}

interface QuestListProps {
  quests: readonly Quest[];
  tracked: QuestId | null;
  onTrack: (id: QuestId | null) => void;
  /** Lieu choisi sur le plan, suivi à la place d'un objectif. */
  destination: string | null;
  onForget: () => void;
}

const ROW = 'flex w-full items-center gap-2 px-2 py-1.5 text-left';

/** Objectifs : en suivre un trace une ligne jaune au sol ; le toucher encore l'efface. */
export function QuestList({ quests, tracked, onTrack, destination, onForget }: QuestListProps) {
  const [open, setOpen] = useState(() => window.innerHeight > 600);
  const shown = quests.slice(0, 4);
  const followed = quests.find((q) => q.id === tracked);
  if (followed && !shown.includes(followed)) shown.push(followed);
  if (quests.length === 0 && destination === null) return null;
  return (
    <section aria-label={t('Objectifs')} className="g-card pointer-events-auto w-68 overflow-hidden max-sm:w-56">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between px-3 py-1.5 font-display text-sm font-bold">
        {t('Objectifs')} {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
      </button>
      <ul className="border-t-3 border-(--g-line) p-1 text-[13px] leading-snug empty:hidden">
        {destination !== null && (
          <li>
            <button type="button" aria-pressed title={t('Ne plus suivre')} onClick={onForget} className={cn(ROW, 'bg-[#ffe08a] font-semibold')}>
              <Footprints className="size-4 shrink-0" /><span className="min-w-0 flex-1 wrap-anywhere">{t('En route vers {0}', destination)}</span><X className="size-3.5 shrink-0" />
            </button>
          </li>
        )}
        {shown.filter((quest) => open || quest === followed).map((quest) => {
          const on = quest === followed && destination === null;
          return (
            <li key={quest.id} className={cn(!on && 'max-sm:[&:nth-child(n+3)]:hidden')}>
              {quest.target
                ? (
                  <button type="button" aria-pressed={on} title={on ? t('Ne plus suivre') : t('Suivre')} onClick={() => onTrack(on ? null : quest.id)} className={cn(ROW, on ? 'bg-[#ffe08a] font-semibold' : 'hover:bg-(--g-soft)')}>
                    <Footprints className={cn('size-4 shrink-0', !on && 'text-(--g-teal)')} /><span className="min-w-0 flex-1 wrap-anywhere">{questTitle(quest)}</span>{on && <X className="size-3.5 shrink-0" />}
                  </button>
                )
                : <p className={ROW}><PixelIcon id="duckling" className="size-4 shrink-0" />{questTitle(quest)}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function CornerButtons({ keys, onMenu, onNew }: { keys: Keys; onMenu: () => void; onNew: () => void }) {
  const device = useDevice();
  return (
    <div className="pointer-events-auto flex gap-2">
      <button type="button" className="g-btn g-btn-icon" onClick={onNew} title={t('Nouvelle candidature ({0})', signOf('new', keys, device))} aria-label={t('Nouvelle candidature')}><Plus /></button>
      <button type="button" className="g-btn g-btn-icon" onClick={onMenu} title={t('Menu ({0})', signOf('menu', keys, device))} aria-label={t('Menu')}><Menu /></button>
    </div>
  );
}

/** Ce que fait la touche d'action : une bulle accrochée à l'objet, que le moteur déplace avec lui. */
export function Prompt({ text, keys, onPress, anchor }: { text: string; keys: Keys; onPress: () => void; anchor: (element: HTMLElement | null) => void }) {
  return (
    <div ref={anchor} className="absolute top-0 left-0 max-w-[calc(100%-1rem)]">
      <button key={text} type="button" onClick={onPress} className="g-btn g-pop pointer-events-auto relative max-w-full !min-h-11 text-base after:absolute after:top-full after:left-1/2 after:mt-[3px] after:size-2 after:-translate-x-1/2 after:bg-(--g-ink)">
        <KeySign action="interact" keys={keys} /> <span className="truncate">{text}</span>
      </button>
    </div>
  );
}

/** Ce que cherche le flair ; un clic passe au suivant. */
export function Nose({ scent, keys, onNext }: { scent: Scent; keys: Keys; onNext: () => void }) {
  const { icon, name } = SCENTS[scent];
  return (
    <button type="button" onClick={onNext} className="g-btn pointer-events-auto !gap-1.5 !px-2.5" title={t('Choisir quoi flairer ({0}, à tenir pour ouvrir la roue)', signOf('scent', keys, useDevice()))} aria-label={t('Flair, {0}', name)}>
      <PixelIcon id={icon} className="size-6" /> <span className="text-sm">{name}</span> <KeySign action="scent" keys={keys} />
    </button>
  );
}

export function Rockets({ count, keys, onFire }: { count: number; keys: Keys; onFire: () => void }) {
  const title = t('Tirer une fusée ({0})', signOf('rocket', keys, useDevice()));
  return (
    <button type="button" onClick={onFire} className="g-btn pointer-events-auto !gap-1.5 !px-2.5" title={title} aria-label={title}>
      <PixelIcon id="rocket" className="size-6" /> <span className="tabular-nums">{count}</span> <KeySign action="rocket" keys={keys} />
    </button>
  );
}

interface DashboardProps {
  icon: 'car' | 'bike';
  /** Vitesse du moment, en m/s. */
  speed: () => number;
  turbo: () => Turbo | null;
  keys: Keys;
  onOut: () => void;
}

export function Dashboard({ icon, speed, turbo, keys, onOut }: DashboardProps) {
  const [shown, setShown] = useState(0);
  const [boost, setBoost] = useState<Turbo | null>(null);
  const device = useDevice();
  const read = useEffectEvent(() => {
    setShown(kmh(speed()));
    setBoost(turbo());
  });
  useEffect(() => {
    const timer = setInterval(() => read(), 100);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="g-card g-rise pointer-events-auto flex items-center gap-4 px-4 py-2">
      <PixelIcon id={icon} className="size-9" />
      <p className="min-w-24 text-right font-display text-3xl font-extrabold tabular-nums">{shown} <span className="text-sm font-semibold">km/h</span></p>
      {boost && (
        <div className="w-32 text-xs font-semibold">
          <p className="mb-1 flex items-center gap-1.5">{device === 'keyboard' ? <kbd className="g-key">{labelOf(keys.run)}</kbd> : <KeySign action="jump" keys={keys} />} {t('Turbo')}</p>
          <div role="meter" aria-label={t('Réserve du turbo')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(boost.charge * 100)} className="h-3 border-2 border-(--g-ink) bg-white">
            <div className={cn('h-full', boost.spent ? 'bg-(--g-line)' : boost.on ? 'bg-[#ffc531]' : 'bg-(--g-orange)')} style={{ width: `${boost.charge * 100}%` }} />
          </div>
        </div>
      )}
      <button type="button" onClick={onOut} className="flex items-center gap-1.5 text-xs font-semibold"><KeySign action="interact" keys={keys} /> {t('Descendre')}</button>
    </div>
  );
}

/** Les deux touches utiles en vol, tant que l'hélice tourne. */
export function FlightCard({ keys }: { keys: Keys }) {
  return (
    <div className="g-card g-rise flex items-center gap-4 px-4 py-2 text-sm font-semibold">
      <PixelIcon id="propeller" className="size-9" />
      <span className="flex items-center gap-1.5"><KeySign action="jump" keys={keys} /> {t('Monter')}</span>
      <span className="flex items-center gap-1.5"><KeySign action="sniff" keys={keys} /> {t('Se poser')}</span>
    </div>
  );
}

const LETTER_MS = 22;

interface DialogueBoxProps {
  dialogue: Dialogue;
  /** La touche d'action valide aussi une réponse. */
  keys: Keys;
  onChoice: (choice: Choice) => void;
  onLetter: () => void;
}

/** Les répliques l'une après l'autre, écrites lettre à lettre. `advance` : finit la réplique, puis passe à la suivante. */
function useTyping(lines: readonly string[], onLetter: () => void) {
  const [line, setLine] = useState(0);
  const [shown, setShown] = useState(0);
  const text = lines[line] ?? '';
  const written = shown >= text.length;
  const last = line >= lines.length - 1;
  const heard = useEffectEvent(onLetter);
  useEffect(() => {
    if (written) return undefined;
    let typed = 0;
    const timer = setInterval(() => {
      if (typed++ % 3 === 0) heard();
      setShown((n) => n + 1);
    }, LETTER_MS);
    return () => clearInterval(timer);
  }, [written, line]);
  const advance = () => {
    if (!written) setShown(text.length);
    else if (!last) {
      setLine(line + 1);
      setShown(0);
    }
  };
  return { text, shown, written, over: written && last, advance };
}

const ARROWS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/** Les flèches passent d'une réponse à l'autre, et la touche d'action valide. */
function answerByKey(e: KeyboardEvent, choices: readonly HTMLButtonElement[], interact: string): void {
  const step = ARROWS[e.key];
  if (step !== undefined && choices.length > 0) {
    e.preventDefault();
    choices[(choices.indexOf(document.activeElement as HTMLButtonElement) + step + choices.length) % choices.length].focus();
  } else if (e.code === interact) {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.click();
  }
}

/** La bulle prend d'emblée la place de sa plus longue réplique : rien ne bouge pendant que le texte s'écrit. */
export function DialogueBox({ dialogue, keys, onChoice, onLetter }: DialogueBoxProps) {
  const device = useDevice();
  const { text, shown, written, over: answering, advance } = useTyping(dialogue.lines, onLetter);
  const box = useRef<HTMLDivElement>(null);
  // Les réponses prennent le focus : Entrée et les flèches suffisent.
  useEffect(() => {
    box.current?.querySelector<HTMLButtonElement>(answering ? '[data-choice]' : '[data-next]')?.focus();
  }, [answering]);
  const onKeyDown = (e: KeyboardEvent) => answerByKey(e, answering ? [...(box.current?.querySelectorAll<HTMLButtonElement>('[data-choice]') ?? [])] : [], keys.interact);
  return (
    <div ref={box} data-game-window onKeyDown={onKeyDown} className="g-rise absolute inset-x-2 bottom-3 z-30 mx-auto max-w-2xl sm:bottom-8">
      {dialogue.name !== '' && <p className="relative z-10 ml-5 inline-block translate-y-3 -rotate-1 g-tag px-3 py-0.5 font-display font-bold">{dialogue.name}</p>}
      <div className="g-card p-5">
        <div className="grid text-lg leading-snug *:[grid-area:1/1]">
          {dialogue.lines.map((other) => <p key={other} className="invisible" aria-hidden>{other}</p>)}
          <p aria-live="polite"><span aria-hidden={!written}>{text.slice(0, shown)}</span><span className="invisible" aria-hidden>{text.slice(shown)}</span></p>
        </div>
        <div className="mt-3 grid *:[grid-area:1/1]">
          <div className={cn('flex flex-wrap items-end justify-end gap-2', !answering && 'invisible')}>
            {dialogue.choices.map((choice, i) => <button key={choice.label} type="button" data-choice onClick={() => onChoice(choice)} className={cn('g-btn', i === 0 && dialogue.choices.length > 1 && 'g-btn-main')}>{choice.label}</button>)}
          </div>
          {!answering && <button type="button" data-next onClick={advance} className="g-btn g-btn-small self-end justify-self-end">{device !== 'keyboard' && <KeySign action="interact" keys={keys} />} {t('Suite')}</button>}
        </div>
      </div>
    </div>
  );
}

/** Nom du lieu où l'on arrive, en haut au milieu, le temps de le lire. */
export function PlaceBanner({ icon, children }: { icon: IconId; children: ReactNode }) {
  return <p className="g-place g-card flex items-center gap-3 py-2 pr-6 pl-4 font-display text-xl font-bold"><PixelIcon id={icon} className="size-8" /> {children}</p>;
}
