import { Archive, Check, ChevronRight, Send, SendHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { todayISO } from '@shared/dates';
import type { Reminder, Unanswered } from '@shared/rules';
import { useSheetActions } from '@/hooks/use-sheet';
import { cn } from '@/lib/cn';
import { formatDue, pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useAddEvent, useClassifyUnanswered, usePipeline, useUpdateApplication } from '@/lib/queries';
import { Button } from '../ui/button';
import { Card, CardHeader } from '../ui/card';
import { LimitedList } from './limited-list';

const MAX_REMINDERS = 6;
const MAX_UNANSWERED = 4;

interface RowProps {
  id: string;
  title: string;
  detail: ReactNode;
  children: ReactNode;
}

/** Toute la ligne ouvre la fiche ; les boutons d'action passent au-dessus. */
function Row({ id, title, detail, children }: RowProps) {
  const sheet = useSheetActions();
  return (
    <li className="relative flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-subtle/60">
      <button type="button" onClick={() => sheet.open(id)} className="min-w-0 flex-1 text-left after:absolute after:inset-0">
        <span className="block truncate text-sm font-medium text-fg">{title}</span>
        <span className="flex flex-wrap gap-x-3 text-xs text-muted">{detail}</span>
      </button>
      <div className="relative flex shrink-0 flex-wrap items-center justify-end gap-1.5">{children}</div>
      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
    </li>
  );
}

function useFollowUp() {
  const addEvent = useAddEvent();
  return (id: string, company: string) =>
    addEvent.mutate(
      { applicationId: id, input: { type: 'follow_up', date: todayISO(), title: t('Relance') } },
      { onSuccess: () => toast.success(t('Relance notée pour {0}', company)) },
    );
}

function Reminders({ reminders }: { reminders: readonly Reminder[] }) {
  const update = useUpdateApplication();
  const pipeline = usePipeline();
  const followUp = useFollowUp();

  const markDone = (r: Reminder) =>
    update.mutate({ id: r.application.id, patch: { nextActionAt: null, nextAction: '' } }, { onSuccess: () => toast.success(t('Action terminée')) });
  const markApplied = (r: Reminder) =>
    update.mutate(
      { id: r.application.id, patch: { status: pipeline.first('sent').id } },
      { onSuccess: () => toast.success(t('{0} : candidature envoyée', r.application.company)) },
    );

  return (
    <LimitedList
      items={reminders}
      className="divide-y divide-line"
      max={MAX_REMINDERS}
      render={(r) => (
        <Row
          key={`${r.kind}-${r.application.id}`}
          id={r.application.id}
          title={r.application.company}
          detail={
            <>
              <span>{r.reason}</span>
              {/* Une date limite dit déjà son échéance. */}
              {r.kind !== 'deadline' && <span className={cn(r.overdueDays > 0 && 'font-medium text-rose-600 dark:text-rose-400')}>{formatDue(r)}</span>}
            </>
          }
        >
          {r.kind === 'follow_up' && (
            <Button size="sm" onClick={() => followUp(r.application.id, r.application.company)} title={t('Noter une relance aujourd’hui')}>
              <Send /> {t('Relancé')}
            </Button>
          )}
          {r.kind === 'deadline' && (
            <Button size="sm" onClick={() => markApplied(r)} title={t('Classer la candidature comme envoyée')}>
              <SendHorizontal /> {t('Postulé')}
            </Button>
          )}
          {r.kind === 'scheduled' && (
            <Button size="sm" onClick={() => markDone(r)} title={t('Marquer l’action comme faite')}>
              <Check /> {t('Fait')}
            </Button>
          )}
        </Row>
      )}
    />
  );
}

function NoAnswer({ unanswered, first }: { unanswered: readonly Unanswered[]; first: boolean }) {
  const pipeline = usePipeline();
  const classify = useClassifyUnanswered();
  const followUp = useFollowUp();

  const move = (ids: string[]) =>
    classify.mutate(ids, {
      onSuccess: ({ moved, column }) => toast.success(t('{0} dans « {1} »', pluralize(moved, 'candidature classée', 'candidatures classées'), column.label)),
    });

  return (
    <section className={cn(!first && 'mt-6')} aria-labelledby="no-answer-title">
      <div className="flex min-h-8 items-center justify-between gap-3 px-5 pb-1">
        <h3 id="no-answer-title" className="text-sm font-semibold text-fg">{t('Restées sans réponse')}</h3>
        {unanswered.length > 1 && (
          <Button size="sm" onClick={() => move(unanswered.map((u) => u.application.id))} disabled={classify.isPending}>
            <Archive /> {t('Tout classer ({0})', unanswered.length)}
          </Button>
        )}
      </div>
      <LimitedList
        items={unanswered}
        className="divide-y divide-line"
        max={MAX_UNANSWERED}
        render={({ application: app, silentDays }) => (
          <Row
            key={app.id}
            id={app.id}
            title={app.company}
            detail={<>{app.position && <span>{app.position}</span>}<span>{t('{0} j sans nouvelles', silentDays)}</span></>}
          >
            <Button size="sm" variant="ghost" onClick={() => followUp(app.id, app.company)} title={t('Noter une relance aujourd’hui')}>
              <Send /> {t('Relancé')}
            </Button>
            <Button size="sm" onClick={() => move([app.id])} disabled={classify.isPending} title={t('Déplacer dans « {0} »', pipeline.noAnswer?.label ?? t('Sans réponse'))}>
              <Archive /> {t('Classer')}
            </Button>
          </Row>
        )}
      />
    </section>
  );
}

interface TodoCardProps {
  reminders: readonly Reminder[];
  unanswered: readonly Unanswered[];
  className?: string;
}

export function TodoCard({ reminders, unanswered, className }: TodoCardProps) {
  const empty = reminders.length === 0;
  return (
    <Card className={cn('pb-3', className)}>
      <CardHeader title={t('À faire')} className="pb-1" />
      {empty && unanswered.length === 0 && <p className="px-5 py-2 text-sm text-muted">{t('Aucune action en attente.')}</p>}
      {!empty && <Reminders reminders={reminders} />}
      {unanswered.length > 0 && <NoAnswer unanswered={unanswered} first={empty} />}
    </Card>
  );
}
