import { Check, X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { t, tx } from '@/lib/i18n';
import type { Keys } from '../core/keys';
import type { Engine } from '../engine';
import type { Deeds } from '../play/types';
import type { Target } from '../quests';
import type { Place } from '../world/zone';
import { KeySign, PadSign, useDevice } from './device';
import { labelOf } from './keys';

/** Ce que l'on regarde pour savoir si une étape est faite. */
interface TourState {
  place: Place | null;
  /** Fenêtre ouverte en dernier, puis fermée. */
  closed: string | null;
}

interface TourStep {
  title: string;
  text: (keys: Keys) => ReactNode;
  /** À la manette, si le geste n'est pas le même. */
  pad?: (keys: Keys) => ReactNode;
  done: (deeds: Deeds, state: TourState) => boolean;
  guide?: Target;
}

const Key = ({ code }: { code: string }) => <kbd className="g-key mx-0.5 align-middle">{labelOf(code)}</kbd>;
const Act = ({ action, keys }: { action: 'interact' | 'jump' | 'sniff' | 'view' | 'map' | 'close'; keys: Keys }) => <KeySign action={action} keys={keys} className="mx-0.5 align-middle" />;
const Stick = ({ side }: { side: 'L' | 'R' }) => <PadSign label={side} className="mx-0.5 align-middle" />;
const inside = ({ place }: TourState, service: string): boolean => place !== null && 'service' in place && place.service === service;

/** La visite se fait en jouant : chaque étape attend le vrai geste. */
export const STEPS: readonly TourStep[] = [
  {
    title: t('Marcher'),
    text: ({ forward, left, back, right }) => tx('Avancez avec {0}, tournez avec {1} et {2}, reculez avec {3}. Un clic sur le sol marche aussi.', <Key code={forward} />, <Key code={left} />, <Key code={right} />, <Key code={back} />),
    pad: () => tx('Poussez le stick gauche {0} pour marcher.', <Stick side="L" />),
    done: ({ walked }) => walked > 7,
  },
  {
    title: t('Regarder autour de vous'),
    text: ({ view }) => tx('Gardez le clic enfoncé et glissez pour tourner la vue ; la molette rapproche. {0} passe en vue d’en haut.', <Key code={view} />),
    pad: (keys) => tx('Le stick droit {0} tourne la vue. {1} passe en vue d’en haut.', <Stick side="R" />, <Act action="view" keys={keys} />),
    done: ({ looked }) => looked > 0.9,
  },
  {
    title: t('Courir et sauter'),
    text: ({ run, jump }) => tx('Gardez {0} enfoncé en marchant pour courir, et sautez avec {1}.', <Key code={run} />, <Key code={jump} />),
    pad: (keys) => tx('Poussez le stick gauche {0} à fond pour courir, et sautez avec {1}.', <Stick side="L" />, <Act action="jump" keys={keys} />),
    done: ({ ran, jumped }) => ran > 8 && jumped > 0,
  },
  {
    title: t('Suivre une piste'),
    text: (keys) => tx('La traînée jaune mène au Centre d’emploi. Suivez-la, puis entrez avec {0}.', <Act action="interact" keys={keys} />),
    done: (_deeds, state) => inside(state, 'center'),
    guide: { service: 'center' },
  },
  {
    title: t('Parler et agir'),
    text: (keys) => tx('Approchez-vous d’Olive, derrière son comptoir, et parlez-lui avec {0}. Partout, cette touche agit sur ce qui est devant vous.', <Act action="interact" keys={keys} />),
    done: (_deeds, { closed }) => closed === 'talk',
  },
  {
    title: t('Chercher une offre'),
    text: () => t('La borne ouvre les sites d’offres, l’automate fait chercher une IA, et les panneaux montrent votre tri et vos envois. Vous y reviendrez, ressortez maintenant par la porte, sur le paillasson.'),
    done: (_deeds, { place }) => place === null,
  },
  {
    title: t('Flairer'),
    text: (keys) => tx('Un renard a du flair. Appuyez sur {0} pour voir la piste d’un raisin, d’un caneton ou de votre objectif.', <Act action="sniff" keys={keys} />),
    done: ({ sniffed }) => sniffed > 0,
  },
  {
    title: t('Ouvrir le plan'),
    text: ({ map }) => tx('Ouvrez le plan avec {0}. La molette l’agrandit et un bus mène à chaque lieu. Refermez-le pour finir.', <Key code={map} />),
    pad: (keys) => tx('Ouvrez le plan avec {0}. Un bus mène à chaque lieu. Refermez-le avec {1} pour finir.', <Act action="map" keys={keys} />, <Act action="close" keys={keys} />),
    done: (_deeds, { closed }) => closed === 'map',
  },
];

interface TutorialProps {
  engine: Engine;
  step: number;
  keys: Keys;
  state: TourState;
  onStep: (step: number) => void;
  onQuit: () => void;
}

/** Carte de l'étape en cours, en bas de l'écran : elle passe à la suivante quand le geste est fait. */
export function Tutorial({ engine, step, keys, state, onStep, onQuit }: TutorialProps) {
  const [ticked, setTicked] = useState(false);
  const before = useRef<Deeds>({ ...engine.deeds });
  const check = useEffectEvent(() => {
    if (ticked) return;
    const { deeds } = engine;
    const since = Object.fromEntries((Object.keys(deeds) as (keyof Deeds)[]).map((key) => [key, deeds[key] - before.current[key]])) as unknown as Deeds;
    if (STEPS[step].done(since, state)) setTicked(true);
  });
  useEffect(() => {
    const timer = setInterval(() => check(), 150);
    return () => clearInterval(timer);
  }, []);
  // Le temps de voir la coche.
  const next = useEffectEvent(() => onStep(step + 1));
  useEffect(() => {
    if (!ticked) return undefined;
    const timer = setTimeout(() => next(), 900);
    return () => clearTimeout(timer);
  }, [ticked]);
  const { title, text, pad } = STEPS[step];
  const device = useDevice();
  return (
    <section aria-label={t('Visite de la ville')} className="g-card g-rise pointer-events-auto w-[min(34rem,calc(100vw-1.5rem))] p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <span className={`grid size-7 shrink-0 place-items-center border-3 border-(--g-ink) text-sm ${ticked ? 'bg-[#a9dc9a]' : 'bg-(--g-orange)'}`}>{ticked ? <Check className="g-pop size-4" /> : step + 1}</span>
          {title}
        </h2>
        <button type="button" className="g-btn g-btn-small shrink-0" onClick={onQuit}><X /> {t('Passer la visite')}</button>
      </div>
      <p className="mt-2 leading-relaxed" role="status">{(device === 'keyboard' ? text : pad ?? text)(keys)}</p>
      <div className="mt-3 flex gap-1" role="meter" aria-label={t('Étape {0} sur {1}', step + 1, STEPS.length)} aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
        {STEPS.map(({ title: name }, i) => <span key={name} className={`h-2 flex-1 border-2 border-(--g-ink) ${i < step || (i === step && ticked) ? 'bg-(--g-teal)' : 'bg-white'}`} />)}
      </div>
    </section>
  );
}
