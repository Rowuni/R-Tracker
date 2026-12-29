import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n';
import { complete } from '../console';
import type { Engine } from '../engine';

/** Ligne affichée : ce qui a été tapé, ou la réponse. */
export interface Line {
  id: number;
  typed?: boolean;
  text: ReactNode;
}

interface ConsoleProps {
  lines: readonly Line[];
  onRun: (line: string) => void;
  onClose: () => void;
}

/** Commandes déjà tapées, gardées tant que l'application est ouverte. */
const history: string[] = [];

export function Console({ lines, onRun, onClose }: ConsoleProps) {
  const [text, setText] = useState('');
  const [back, setBack] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Les navigateurs récents renvoient une promesse, que React prendrait pour un nettoyage.
    void end.current?.scrollIntoView({ block: 'end' });
  }, [lines]);
  const recall = (step: number) => {
    const next = Math.min(history.length, Math.max(0, back + step));
    setBack(next);
    setText(next === 0 ? '' : history[history.length - next]);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.code === 'Backquote' || e.key === 'Escape') onClose();
    else if (e.key === 'ArrowUp') recall(1);
    else if (e.key === 'ArrowDown') recall(-1);
    else if (e.key === 'Tab') setText(complete(text) ?? text);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <section aria-label={t('Console')} data-game-window onKeyDown={onKeyDown} className="g-console absolute inset-x-0 top-0 z-40 flex h-[min(24rem,55%)] flex-col font-mono text-[13px] leading-relaxed">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 select-text" role="log">
        {lines.map(({ id, typed, text: content }) => <div key={id} className={typed ? 'mt-1.5 text-[#ffc88a]' : 'whitespace-pre-wrap'}>{typed && '> '}{content}</div>)}
        <div ref={end} />
      </div>
      <form
        className="flex shrink-0 items-center gap-2 border-t-3 border-(--g-ink) px-4 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() === '') return;
          if (history.at(-1) !== text) history.push(text);
          setBack(0);
          setText('');
          onRun(text);
        }}
      >
        <span aria-hidden className="text-(--g-orange)">&gt;</span>
        <input autoFocus value={text} onChange={(e) => setText(e.target.value)} className="min-w-0 flex-1 bg-transparent text-white !outline-none" aria-label={t('Commande')} placeholder={t('aide, puis Entrée')} spellCheck={false} autoComplete="off" />
      </form>
    </section>
  );
}

const megabytes = (value: number): string => `${formatNumber(value, 0)} ${t('Mo')}`;

/** Mesures affichées en continu : les images par seconde seules, ou tout le détail. */
export function Meter({ engine, detailed }: { engine: Engine; detailed: boolean }) {
  const [stats, setStats] = useState(() => engine.stats());
  const read = useEffectEvent(() => setStats(engine.stats()));
  useEffect(() => {
    const timer = setInterval(() => read(), 250);
    return () => clearInterval(timer);
  }, []);
  const { fps, low, worst, position: { x, y, z }, hour } = stats;
  const rows: readonly [string, string][] = [
    [t('Le centième le plus lent'), `${low.toFixed(0)} FPS`],
    [t('Pire image'), `${worst.toFixed(1)} ms`],
    [t('Appels de dessin'), formatNumber(stats.calls)],
    [t('Triangles'), formatNumber(stats.triangles)],
    [t('Géométries, textures, programmes'), `${stats.geometries}, ${stats.textures}, ${stats.programs}`],
    [t('Pixels par point'), stats.pixels.toFixed(2)],
    [t('Entreprises'), formatNumber(stats.buildings)],
    [t('Obstacles'), formatNumber(stats.obstacles)],
    ...(stats.memory === null ? [] : [[t('Mémoire'), megabytes(stats.memory)] as [string, string]]),
    [t('Position'), `${x.toFixed(1)}  ${y.toFixed(1)}  ${z.toFixed(1)}`],
    [t('Heure de la ville'), `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`],
  ];
  return (
    <div className="g-console pointer-events-none w-fit px-2.5 py-1.5 font-mono text-xs tabular-nums" data-meter>
      <p className="text-sm font-bold text-[#ffc88a]">{fps.toFixed(0)} FPS</p>
      {detailed && <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-4">{rows.map(([label, value]) => <div key={label} className="contents"><dt className="opacity-75">{label}</dt><dd className="text-right">{value}</dd></div>)}</dl>}
    </div>
  );
}
