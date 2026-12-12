import { GraduationCap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { todayISO } from '@shared/dates';
import { findUnanswered } from '@shared/rules';
import { computeStats, type DashboardStats } from '@shared/stats';
import { RecentActivityCard, UpcomingCard } from '@/components/dashboard/agenda-card';
import { KeyFigures } from '@/components/dashboard/key-figures';
import { ColumnsCard, JourneyCard } from '@/components/dashboard/overview-cards';
import { TodoCard } from '@/components/dashboard/todo-card';
import { WeeklyChart } from '@/components/dashboard/weekly-chart';
import { Welcome } from '@/components/dashboard/welcome';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { PageHeader, PageLoader, Segmented } from '@/components/ui/misc';
import { useReminders } from '@/hooks/use-reminders';
import { useSheetActions } from '@/hooks/use-sheet';
import { openTutorial } from '@/lib/dialogs';
import { formatLongDate } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useApplications, useEvents, usePipeline, useSettings } from '@/lib/queries';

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

/**
 * De l'immédiat au général : les chiffres de la semaine, ce qu'il y a à faire (avec les entretiens
 * à venir), la tendance, puis la répartition des candidatures et les derniers changements.
 * Sur grand écran, chaque rangée associe une carte large et une étroite, de même hauteur.
 */
export function DashboardPage() {
  const { data: apps = [], isLoading } = useApplications();
  const { data: events = [] } = useEvents();
  const { weeklyGoal, weeklyTriageGoal, noAnswerWeeks } = useSettings();
  const pipeline = usePipeline();
  const sheet = useSheetActions();
  const { list: reminders } = useReminders();
  const today = todayISO();
  const stats = useMemo(() => computeStats(apps, events, today, pipeline), [apps, events, today, pipeline]);
  const unanswered = useMemo(
    () => findUnanswered(apps, events, today, noAnswerWeeks * 7, pipeline),
    [apps, events, today, noAnswerWeeks, pipeline],
  );
  // Une candidature à classer « Sans réponse » n'est plus proposée à la relance : sa propre section s'en charge.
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
            <Button variant="ghost" onClick={openTutorial}><GraduationCap /> {t('Tutoriel')}</Button>
          </>
        }
      />
      {empty ? (
        <Welcome onNew={() => sheet.openNew()} />
      ) : (
        <div className="space-y-4">
          <KeyFigures
            stats={stats} sentGoal={weeklyGoal} triageGoal={weeklyTriageGoal}
            inboxCount={stats.byColumn.find((c) => c.id === pipeline.inbox.id)?.count ?? 0}
          />
          <div data-tour="dashboard" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <TodoCard reminders={todo} unanswered={unanswered} className="lg:col-span-2" />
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
