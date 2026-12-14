import { useMemo, useRef, useState } from 'react';
import type { Application } from '@shared/schema';
import { canUndo, decisionFor, sortTriage, type Decision, type TriageOrder } from '@/lib/triage';
import { useApplications, usePipeline, useUpdateApplication } from '@/lib/queries';

export interface Triage {
  isLoading: boolean;
  queue: Application[];
  current: Application | undefined;
  decided: number;
  lastDecision: Decision | undefined;
  decide: (status: string) => Application | undefined;
  skip: () => Application | undefined;
  undo: () => void;
  rate: (interest: number) => void;
}

export function useTriage(order: TriageOrder): Triage {
  const { data: apps = [], isLoading } = useApplications();
  const { inbox } = usePipeline();
  const update = useUpdateApplication();
  const rating = useUpdateApplication();
  const [skipped, setSkipped] = useState<readonly string[]>([]);
  const [decisions, setDecisions] = useState<readonly Decision[]>([]);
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
      // Mise à jour optimiste : les touches suivantes visent déjà les offres d'après.
      if (!current || deciding.current.has(current.id)) return undefined;
      const { id } = current;
      const decision = decisionFor(current, status);
      deciding.current.add(id);
      // mutateAsync : chaque décision est notée, même si elles se chevauchent.
      // erreur déjà annoncée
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
      // Une décision prise pendant l'annulation ne doit pas perdre son résultat.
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
