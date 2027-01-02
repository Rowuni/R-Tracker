import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { toast } from 'sonner';
import type { Trial, TrialKind } from '@shared/trials';
import { api, errorMessage, setTrialBase } from '@/lib/api';
import { setPlaying } from '@/lib/game-mode';
import { endTrial, startTrial } from '../save';
import { City } from './city/city';
import { Loading } from './city/loading';
import '../game.css';

/** Le jeu, sur la vraie base ou sur une base d'essai choisie dans la console. */
export function Game() {
  const queries = useQueryClient();
  const [session, setSession] = useState<{ run: number; trial: Trial | null; busy: boolean }>({ run: 0, trial: null, busy: false });
  const open = useRef(false);

  const change = async (kind: TrialKind | null) => {
    // La ville se referme d'abord, et enregistre sa partie là où elle l'a prise.
    flushSync(() => setSession((s) => ({ ...s, busy: true })));
    await queries.cancelQueries();
    let { trial } = session;
    try {
      trial = kind ? await api.startTrial(kind) : null;
      if (!kind) await api.stopTrial();
    } catch (error) {
      toast.error(errorMessage(error));
    }
    open.current = trial !== null;
    setTrialBase(trial?.id ?? null);
    if (trial) startTrial();
    else endTrial();
    await queries.resetQueries();
    setSession(({ run }) => ({ run: run + 1, trial, busy: false }));
  };

  const leave = useEffectEvent(() => {
    if (!open.current) return;
    open.current = false;
    setTrialBase(null);
    endTrial();
    void api.stopTrial().catch(() => undefined);
    void queries.resetQueries();
  });
  useEffect(() => () => leave(), []);
  useEffect(() => {
    setPlaying(true);
    return () => setPlaying(false);
  }, []);

  if (session.busy) return <div className="game relative h-full overflow-hidden bg-[#1d2433]"><Loading done={0} /></div>;
  return <City key={session.run} trial={session.trial} onBase={(kind) => void change(kind)} onRestart={() => setSession((s) => ({ ...s, run: s.run + 1 }))} />;
}
