import { GraduationCap } from 'lucide-react';
import { useMemo } from 'react';
import { todayISO } from '@shared/dates';
import { findUnanswered } from '@shared/rules';
import { computeStats } from '@shared/stats';
import { UpcomingCard, upcomingEvents } from '@/components/dashboard/agenda-card';
import { TodoCard } from '@/components/dashboard/todo-card';
import { WeekGoals } from '@/components/dashboard/week-goals';
import { WeeklyChart } from '@/components/dashboard/weekly-chart';
import { Welcome } from '@/components/dashboard/welcome';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Page, PageHeader, PageLoader } from '@/components/ui/misc';
import { useReminders } from '@/hooks/use-reminders';
import { useSheetActions } from '@/hooks/use-sheet';
import { cn } from '@/lib/cn';
import { openTutorial } from '@/lib/dialogs';
import { t } from '@/lib/i18n';
import { useApplications, useEvents, usePipeline, useSettings } from '@/lib/queries';

export function DashboardPage() {
  const { data: apps = [], isLoading } = useApplications();
  const { data: events = [] } = useEvents();
  const { weeklyGoal, weeklyTriageGoal, noAnswerWeeks } = useSettings();
  const pipeline = usePipeline();
  const sheet = useSheetActions();
  const { list: reminders } = useReminders();
  const today = todayISO();
  const stats = useMemo(() => computeStats(apps, events, today, pipeline), [apps, events, today, pipeline]);
  const upcoming = useMemo(() => upcomingEvents(events, today), [events, today]);
  const unanswered = useMemo(
    () => findUnanswered(apps, events, today, noAnswerWeeks * 7, pipeline),
    [apps, events, today, noAnswerWeeks, pipeline],
  );
  const todo = useMemo(() => {
    const silent = new Set(unanswered.map((u) => u.application.id));
    return reminders.filter((r) => r.kind !== 'follow_up' || !silent.has(r.application.id));
  }, [reminders, unanswered]);

  if (isLoading) return <PageLoader />;
  const empty = apps.length === 0;
  const planned = upcoming.length > 0;

  return (
    <Page>
      <PageHeader
        title={empty ? t('Bienvenue') : t('Tableau de bord')}
        actions={!empty && <Button onClick={openTutorial}><GraduationCap /> {t('Visite guidée')}</Button>}
      />
      {empty ? (
        <Welcome onNew={() => sheet.openNew()} />
      ) : (
        <div data-tour="dashboard" className="space-y-6">
          <WeekGoals sent={stats.thisWeek} sentGoal={weeklyGoal} triaged={stats.triagedThisWeek} triageGoal={weeklyTriageGoal} />
          <div className={cn('grid grid-cols-1 items-start gap-4', planned && 'lg:grid-cols-3')}>
            <TodoCard reminders={todo} unanswered={unanswered} className={cn(planned && 'lg:col-span-2')} />
            {planned && <UpcomingCard upcoming={upcoming} />}
          </div>
          {stats.weekly.some((week) => week.count > 0) && (
            <Card>
              <CardHeader title={t('Candidatures envoyées par semaine')} />
              <CardBody><WeeklyChart data={stats.weekly} goal={weeklyGoal} /></CardBody>
            </Card>
          )}
        </div>
      )}
    </Page>
  );
}
