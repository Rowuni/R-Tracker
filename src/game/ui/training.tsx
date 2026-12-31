import { Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { QUESTIONS, SERIES, SERIES_XP, deal } from '../questions';
import { PixelIcon } from './pixels';

const ANSWER_SECONDS = 90;

/** Questions pas encore posées : fermer le café ne remet pas le paquet à zéro. */
let deck: readonly number[] = [];
function draw(): readonly number[] {
  const { series, left } = deal(deck);
  deck = left;
  return series;
}

export function Training({ onFinish, onClose }: { onFinish: () => void; onClose: () => void }) {
  const [series, setSeries] = useState(draw);
  const [step, setStep] = useState(0);
  const [left, setLeft] = useState(ANSWER_SECONDS);
  const [done, setDone] = useState(false);
  const finished = step >= SERIES;
  useEffect(() => {
    if (done || finished) return undefined;
    const timer = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [done, step, finished]);
  const over = done || left === 0;
  const go = (to: number) => {
    setStep(to);
    setLeft(ANSWER_SECONDS);
    setDone(false);
    if (to === SERIES) onFinish();
  };
  if (finished) return <Finished onClose={onClose} onAgain={() => { setSeries(draw()); go(0); }} />;
  const question = QUESTIONS[series[step]];
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col justify-center overflow-y-auto p-6 sm:p-8">
      <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-semibold text-(--g-dim)"><span>{t('Question {0} sur {1}', step + 1, SERIES)}</span><span>{t('+{0} XP au bout de la série', SERIES_XP)}</span></p>
      <p className="mt-2 font-display text-2xl leading-snug font-bold text-balance">{question.ask}</p>
      <div className="mt-5 h-4 overflow-hidden border-3 border-(--g-ink) bg-white" role="timer" aria-label={t('Temps restant')}>
        <div className={cn('h-full transition-[width] duration-1000 ease-linear', left < 15 ? 'bg-[#e0533d]' : 'bg-(--g-teal)')} style={{ width: `${(left / ANSWER_SECONDS) * 100}%` }} />
      </div>
      <p className="mt-1 text-sm tabular-nums">{over ? t('Répondu en {0} s', ANSWER_SECONDS - left) : t('{0} s pour répondre à voix haute', left)}</p>
      {over && <p className="g-rise mt-5 border-2 border-(--g-line) bg-white p-4"><strong className="block font-display">{t('Le conseil de Mochi')}</strong>{question.tip}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        {step > 0 && <button type="button" className="g-btn" onClick={() => go(step - 1)}><Undo2 /> {t('Précédente')}</button>}
        {!over && <button type="button" className="g-btn g-btn-main" onClick={() => setDone(true)}>{t('J’ai répondu')}</button>}
        {over && <button type="button" className="g-btn g-btn-main" onClick={() => go(step + 1)}>{step === SERIES - 1 ? t('Terminer la série') : t('Question suivante')}</button>}
      </div>
    </div>
  );
}

function Finished({ onClose, onAgain }: { onClose: () => void; onAgain: () => void }) {
  return (
    <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto p-6 text-center">
      <div role="status">
        <PixelIcon id="cafe" className="mx-auto size-20" />
        <p className="mt-3 font-display text-2xl font-bold">{t('Dix questions, dix réponses !')}</p>
        <p className="g-pop mx-auto mt-3 w-fit g-tag px-4 py-1 font-display text-xl font-extrabold">{t('+{0} XP', SERIES_XP)}</p>
        <p className="mt-4 max-w-md">{t('Mochi vous ressert un chocolat. Une autre série ?')}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" className="g-btn" onClick={onClose}>{t('Ça suffit pour aujourd’hui')}</button>
          <button type="button" className="g-btn g-btn-main" autoFocus onClick={onAgain}>{t('Nouvelle série')}</button>
        </div>
      </div>
    </div>
  );
}
