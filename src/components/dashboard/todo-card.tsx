import { Archive, Check, CircleCheck, Send, SendHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { todayISO } from '@shared/dates';
import type { Reminder, Unanswered } from '@shared/rules';
import { useSheetActions } from '@/hooks/use-sheet';
import { cn } from '@/lib/cn';
import { formatDue, pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useAddEvent, useClassifyUnanswered, usePipeline, useSettings, useUpdateApplication } from '@/lib/queries';
import { StatusBadge } from '../applications/status-badge';
import { Button } from '../ui/button';
import { Card, CardHeader } from '../ui/card';

const MAX_REMINDERS = 6;
const MAX_UNANSWERED = 4;

interface RowProps {
  id: string;
  title: ReactNode;
  detail: ReactNode;
  marker?: ReactNode;
  children: ReactNode;
}

/** Ligne d'action : un clic sur le texte ouvre la fiche, les boutons agissent sans l'ouvrir. */
function Row({ id, title, detail, marker, children }: RowProps) {
  const sheet = useSheetActions();
  return (
    <li className="flex items-center gap-3 px-5 py-2.5">
      {marker}
      <button type="button" onClick={() => sheet.open(id)} className="min-w-0 flex-1 text-left">
        <span className="flex items-center gap-2 text-sm font-medium text-fg">{title}</span>
        <span className="block truncate text-xs text-muted">{detail}</span>
      </button>
      <div className="flex shrink-0 items-center gap-1.5">{children}</div>
    </li>
  );
}

function More({ count, noun }: { count: number; noun: [string, string] }) {
  if (count <= 0) return null;
  return <p className="px-5 pb-3 text-xs text-muted">{t('Et {0}.', pluralize(count, noun[0], noun[1]))}</p>;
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
    <>
      <ul className="divide-y divide-line">
        {reminders.slice(0, MAX_REMINDERS).map((r) => (
          <Row
            key={`${r.kind}-${r.application.id}`}
            id={r.application.id}
            marker={<span className={cn('size-2 shrink-0 rounded-full', r.overdueDays > 0 ? 'bg-rose-500' : r.overdueDays === 0 ? 'bg-amber-500' : 'bg-line')} aria-hidden />}
            title={<><span className="truncate">{r.application.company}</span><StatusBadge status={r.application.status} className="hidden sm:inline-flex" /></>}
            detail={<>{r.reason} · <span className={cn(r.overdueDays > 0 && 'font-medium text-rose-600 dark:text-rose-400')}>{formatDue(r)}</span></>}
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
        ))}
      </ul>
      <More count={reminders.length - MAX_REMINDERS} noun={['autre rappel', 'autres rappels']} />
    </>
  );
}

/** Candidatures restées sans nouvelles : les classer « Sans réponse » allège la colonne des envoyées. */
function NoAnswer({ unanswered }: { unanswered: readonly Unanswered[] }) {
  const { noAnswerWeeks } = useSettings();
  const pipeline = usePipeline();
  const classify = useClassifyUnanswered();
  const followUp = useFollowUp();

  const move = (ids: string[]) =>
    classify.mutate(ids, {
      onSuccess: ({ moved, column }) => toast.success(t('{0} dans « {1} »', pluralize(moved, 'candidature classée', 'candidatures classées'), column.label)),
    });

  return (
    <section className="border-t border-line" aria-labelledby="no-answer-title">
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-1">
        <div className="min-w-0">
          <h3 id="no-answer-title" className="text-sm font-semibold text-fg">{t('Restées sans réponse')}</h3>
          <p className="mt-0.5 text-xs text-muted">
            {t('Aucune nouvelle depuis plus de {0}. Relancez une dernière fois, ou classez-les pour y voir plus clair.', pluralize(noAnswerWeeks, 'semaine'))}
          </p>
        </div>
        {unanswered.length > 1 && (
          <Button size="sm" onClick={() => move(unanswered.map((u) => u.application.id))} disabled={classify.isPending}>
            <Archive /> {t('Tout classer ({0})', unanswered.length)}
          </Button>
        )}
      </div>
      <ul className="divide-y divide-line">
        {unanswered.slice(0, MAX_UNANSWERED).map(({ application: app, silentDays }) => (
          <Row
            key={app.id}
            id={app.id}
            title={<span className="truncate">{app.company}</span>}
            detail={[app.position, t('{0} j sans nouvelles', silentDays)].filter(Boolean).join(' · ')}
          >
            <Button size="sm" variant="ghost" onClick={() => followUp(app.id, app.company)} title={t('Noter une relance aujourd’hui')}>
              <Send /> {t('Relancé')}
            </Button>
            <Button size="sm" onClick={() => move([app.id])} disabled={classify.isPending} title={t('Déplacer dans « {0} »', pipeline.noAnswer?.label ?? t('Sans réponse'))}>
              <Archive /> {t('Sans réponse')}
            </Button>
          </Row>
        ))}
      </ul>
      <More count={unanswered.length - MAX_UNANSWERED} noun={['autre', 'autres']} />
    </section>
  );
}

interface TodoCardProps {
  reminders: readonly Reminder[];
  unanswered: readonly Unanswered[];
  className?: string;
}

/** Tout ce qui attend une action : relances, actions prévues, dates limites, puis candidatures sans réponse. */
export function TodoCard({ reminders, unanswered, className }: TodoCardProps) {
  const due = reminders.filter((r) => r.overdueDays >= 0).length;
  const empty = reminders.length === 0;
  return (
    <Card className={cn('pb-2', className)}>
      <CardHeader
        title={t('À faire')}
        description={due > 0 ? t('{0} à mener maintenant', pluralize(due, 'action')) : undefined}
        className="pb-1"
      />
      {empty && unanswered.length === 0 && (
        <div className="flex flex-col items-center gap-2 px-5 py-8 text-center">
          <CircleCheck className="size-6 text-accent" />
          <p className="text-sm text-muted">{t('Aucune relance en attente. Les candidatures sans réponse remonteront ici.')}</p>
        </div>
      )}
      {empty && unanswered.length > 0 && <p className="px-5 py-2 text-sm text-muted">{t('Aucune relance en attente.')}</p>}
      {!empty && <Reminders reminders={reminders} />}
      {unanswered.length > 0 && <NoAnswer unanswered={unanswered} />}
    </Card>
  );
}
