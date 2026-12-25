import { GraduationCap, Phone } from 'lucide-react';
import { useMemo, useState } from 'react';
import { dueContacts } from '@shared/contacts';
import { todayISO } from '@shared/dates';
import { activePause } from '@shared/pause';
import { findUnanswered } from '@shared/rules';
import { usualDelay } from '@shared/silence';
import { computeStats, type DashboardStats } from '@shared/stats';
import { RecentActivityCard, UpcomingCard } from '@/components/dashboard/agenda-card';
import { KeyFigures } from '@/components/dashboard/key-figures';
import { ColumnsCard, JourneyCard } from '@/components/dashboard/overview-cards';
import { PauseBanner } from '@/components/dashboard/pause-banner';
import { TodoCard } from '@/components/dashboard/todo-card';
import { WeeklyChart } from '@/components/dashboard/weekly-chart';
import { Welcome } from '@/components/dashboard/welcome';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { PageHeader, PageLoader, Segmented } from '@/components/ui/misc';
import { useReminders } from '@/hooks/use-reminders';
import { useSheetActions } from '@/hooks/use-sheet';
import { openCall, openTutorial } from '@/lib/dialogs';
import { formatLongDate } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useApplications, useContacts, useEvents, usePipeline, useSettings } from '@/lib/queries';

type Series = 'sent' | 'triaged';

function ActivityChart({ stats, sentGoal, triageGoal }: { stats: DashboardStats; sentGoal: number; triageGoal: number }) {
  const [series, setSeries] = useState<Series>('sent');
  return (
    <Card className="lg:col-span-2">
      <CardHeader
        title={t('Votre rythme, semaine par semaine')}
        action={
          <Segmented<Series>
            label={t('Série affichée')} value={series} onChange={setSeries}
            options={[{ value: 'sent', label: t('Candidatures') }, { value: 'triaged', label: t('Offres triées') }]}
          />
        }
      />
      <CardBody>
        {series === 'sent'
          ? <WeeklyChart key="sent" data={stats.weekly} goal={sentGoal} />
          : <WeeklyChart key="triaged" data={stats.triageWeekly} goal={triageGoal} noun={[t('offre triée'), t('offres triées')]} caption={t('Offres triées par semaine')} />}
      </CardBody>
    </Card>
  );
}

export function DashboardPage() {
  const { data: apps = [], isLoading } = useApplications();
  const { data: events = [] } = useEvents();
  const { data: contacts = [] } = useContacts();
  const { weeklyGoal, weeklyTriageGoal, noAnswerWeeks, pauses } = useSettings();
  const pipeline = usePipeline();
  const sheet = useSheetActions();
  const { list: reminders } = useReminders();
  const today = todayISO();
  const paused = activePause(pauses, today) !== null;
  const stats = useMemo(() => computeStats(apps, events, today, pipeline), [apps, events, today, pipeline]);
  const unanswered = useMemo(
    () => (paused ? [] : findUnanswered(apps, events, today, noAnswerWeeks * 7, pipeline)),
    [apps, events, today, noAnswerWeeks, pipeline, paused],
  );
  const usual = useMemo(() => usualDelay(apps, events, pipeline), [apps, events, pipeline]);
  const todo = useMemo(() => {
    const silent = new Set(unanswered.map((u) => u.application.id));
    return reminders.filter((r) => r.kind !== 'follow_up' || !silent.has(r.application.id));
  }, [reminders, unanswered]);

  if (isLoading) return <PageLoader />;
  const empty = apps.length === 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
      <PageHeader
        title={empty ? t('Bienvenue') : t('Tableau de bord')}
        description={formatLongDate(today)}
        actions={
          <>
            {!empty && <Button onClick={openCall} title={t('Retrouver une candidature pendant un appel (Ctrl Alt R)')}><Phone /> {t('On m’appelle')}</Button>}
            <Button variant="ghost" onClick={openTutorial}><GraduationCap /> {t('Tutoriel')}</Button>
          </>
        }
      />
      {empty ? (
        <Welcome onNew={() => sheet.openNew()} />
      ) : (
        <div data-tour="dashboard" className="space-y-4">
          <PauseBanner applications={apps} pipeline={pipeline} />
          <KeyFigures
            stats={stats} sentGoal={weeklyGoal} triageGoal={weeklyTriageGoal} pauses={pauses}
            inboxCount={stats.byColumn.find((c) => c.id === pipeline.inbox.id)?.count ?? 0}
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <TodoCard reminders={todo} unanswered={unanswered} usual={usual} contacts={paused ? [] : dueContacts(contacts, today)} paused={paused} className="lg:col-span-2" />
            <UpcomingCard events={events} />
            <ActivityChart stats={stats} sentGoal={weeklyGoal} triageGoal={weeklyTriageGoal} />
            <JourneyCard stats={stats} />
            <ColumnsCard stats={stats} pipeline={pipeline} className="lg:col-span-2" />
            <RecentActivityCard events={events} />
          </div>
        </div>
      )}
    </div>
  );
}
