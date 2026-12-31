import { useState, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { nameOf } from '../../console';
import type { Line } from '../console';
import { TOWN } from '../texts';
import { runLine, type MeterKind, type Tools } from './commands';

/** Lignes gardées : au-delà, les plus anciennes partent. */
const KEPT = 300;

let lineId = 0;
const said = (text: ReactNode, typed = false): Line => ({ id: lineId++, text, typed });

interface CityConsole {
  shown: boolean;
  show: () => void;
  hide: () => void;
  lines: readonly Line[];
  /** Mesures affichées à l'écran. */
  meter: MeterKind | null;
  run: (line: string) => void;
}

/** La console : ce qui s'y est dit, et les mesures qu'elle affiche. `tools` : null tant que la ville n'est pas prête. */
export function useConsole(tools: Omit<Tools, 'toggleMeter' | 'clear' | 'close' | 'startTour'> | null, startTour: () => void): CityConsole {
  const [shown, setShown] = useState(false);
  const [meter, setMeter] = useState<MeterKind | null>(null);
  const [lines, setLines] = useState<readonly Line[]>(() => [said(t('Console de {0}. Tapez « {1} » pour la liste des commandes.', TOWN, nameOf('help')))]);
  const hide = () => setShown(false);
  const run = (line: string) => {
    if (!tools) return;
    const answers: ReactNode[] = [];
    let cleared = false;
    let running = true;
    // Une réponse peut venir plus tard, une fois un fichier choisi.
    const say = (...more: ReactNode[]) => {
      if (running) answers.push(...more);
      else setLines((list) => [...list, ...more.map((answer) => said(answer))].slice(-KEPT));
    };
    runLine(line, {
      ...tools, close: hide,
      clear: () => { cleared = true; },
      startTour: () => {
        hide();
        startTour();
      },
      toggleMeter: (kind) => {
        setMeter(meter === kind ? null : kind);
        return meter !== kind;
      },
    }, say);
    running = false;
    setLines((list) => (cleared ? [] : [...list, said(line, true), ...answers.map((answer) => said(answer))].slice(-KEPT)));
  };
  return { shown, show: () => setShown(true), hide, lines, meter, run };
}
