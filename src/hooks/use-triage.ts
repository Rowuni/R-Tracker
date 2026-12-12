import { useMemo, useRef, useState } from 'react';
import type { Application } from '@shared/schema';
import { canUndo, decisionFor, sortTriage, type Decision, type TriageOrder } from '@/lib/triage';
import { useApplications, usePipeline, useUpdateApplication } from '@/lib/queries';

export interface Triage {
  isLoading: boolean;
  queue: Application[];
  current: Application | undefined;
  /** Décisions prises depuis l'ouverture de la page. */
  decided: number;
  /** Dernière décision, si elle peut encore être annulée. */
  lastDecision: Decision | undefined;
  /** Classe l'offre affichée ; renvoie l'offre classée, ou undefined si rien n'a été fait. */
  decide: (status: string) => Application | undefined;
  /** Passe l'offre affichée (elle revient en fin de file). */
  skip: () => Application | undefined;
  undo: () => void;
  /** Note l'offre affichée, sans la retirer de la file. */
  rate: (interest: number) => void;
}

/** File des offres à trier : décider, passer, annuler la dernière décision. */
export function useTriage(order: TriageOrder): Triage {
  const { data: apps = [], isLoading } = useApplications();
  const { inbox } = usePipeline();
  const update = useUpdateApplication();
  const rating = useUpdateApplication();
  const [skipped, setSkipped] = useState<readonly string[]>([]);
  const [decisions, setDecisions] = useState<readonly Decision[]>([]);
  /** Offres dont la décision est en cours d'envoi. */
  const deciding = useRef(new Set<string>());
  const undoing = useRef(false);

  const waiting = useMemo(() => apps.filter((a) => a.status === inbox.id), [apps, inbox.id]);
  const queue = useMemo(() => sortTriage(waiting, order, skipped), [waiting, order, skipped]);
  const current: Application | undefined = queue[0];
  const latest = decisions.at(-1);
  const lastDecision = latest && canUndo(latest, apps) ? latest : undefined;

  return {
    isLoading,
    queue,
    current,
    decided: decisions.length,
    lastDecision,
    decide(status) {
      // Une décision par offre. La mise à jour optimiste la retire aussitôt de la file : les touches pressées
      // vite à la suite visent déjà les offres suivantes, et chacune est envoyée sans attendre la précédente.
      if (!current || deciding.current.has(current.id)) return undefined;
      const { id } = current;
      const decision = decisionFor(current, status);
      deciding.current.add(id);
      // mutateAsync, et non mutate : chaque décision aboutie est notée, même quand plusieurs se chevauchent.
      // Une erreur est déjà annoncée par le gestionnaire global des mutations.
      update.mutateAsync({ id, patch: { status } })
        .then(() => setDecisions((prev) => [...prev, decision]), () => undefined)
        .finally(() => deciding.current.delete(id));
      return current;
    },
    skip() {
      if (current) setSkipped((prev) => [...prev, current.id]);
      return current;
    },
    rate(interest) {
      if (current && current.interest !== interest) rating.mutate({ id: current.id, patch: { interest } });
    },
    undo() {
      if (!lastDecision || undoing.current) return;
      const target = lastDecision;
      undoing.current = true;
      // Comme decide : une décision prise pendant l'annulation ne doit pas en faire perdre le résultat.
      update.mutateAsync({ id: target.id, patch: target.before })
        .then(() => {
          setDecisions((prev) => prev.filter((d) => d !== target));
          setSkipped((prev) => prev.filter((id) => id !== target.id));
        }, () => undefined)
        .finally(() => {
          undoing.current = false;
        });
    },
  };
}
