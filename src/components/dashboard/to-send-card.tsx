import { ArrowRight, Ban, CalendarClock, SendHorizontal } from 'lucide-react';
import type { MouseEvent } from 'react';
import { toast } from 'sonner';
import { addDays, daysBetween, timestampToLocalDate, todayISO } from '@shared/dates';
import { postponedAction } from '@shared/rules';
import type { Application, ApplicationPatch } from '@shared/schema';
import type { ToSend } from '@shared/to-send';
import { useSheetActions } from '@/hooks/use-sheet';
import { cn } from '@/lib/cn';
import { formatDate, formatRelative, pluralize } from '@/lib/format';
import { LANG, t } from '@/lib/i18n';
import { usePipeline, useUpdateApplication } from '@/lib/queries';
import { Button } from '../ui/button';
import { Card, CardHeader } from '../ui/card';
import { Stars } from '../ui/stars';
import { MoreLink } from './overview-cards';
import { More, Row } from './todo-card';

const MAX_OFFERS = 3;
const POSTPONE_DAYS = 30;

/** La ligne disparaît avant la réponse du serveur : mutateAsync confirme quand même. */
function usePatchWithToast() {
  const update = useUpdateApplication();
  return (id: string, patch: ApplicationPatch, message: string): void => {
    // erreur déjà annoncée
    update.mutateAsync({ id, patch }).then(() => toast.success(message), () => undefined);
  };
}

/** Au second clic d'un double-clic, la ligne suivante a déjà pris la place : elle ne doit pas être classée. */
function ignoreSecondClick(action: () => void) {
  return (event: MouseEvent) => {
    if (event.detail < 2) action();
  };
}

function deadlineLabel(deadline: string): string {
  return daysBetween(todayISO(), deadline) < 0 ? t('Date limite passée') : t('Date limite : {0}', formatDate(deadline));
}

function Offers({ offers }: { offers: readonly Application[] }) {
  const patchApp = usePatchWithToast();
  const pipeline = usePipeline();
  const markApplied = (app: Application) =>
    patchApp(app.id, { status: pipeline.first('sent').id }, t('{0} : candidature envoyée', app.company));

  return (
    <>
      <ul className="divide-y divide-line">
        {offers.slice(0, MAX_OFFERS).map((app) => (
          <Row
            key={app.id}
            id={app.id}
            title={<><span className="truncate">{app.company}</span><Stars value={app.interest} size="xs" className="shrink-0" /></>}
            detail={[app.position || t('Poste non précisé'), app.deadline && deadlineLabel(app.deadline)].filter(Boolean).join(' · ')}
          >
            <Button size="sm" onClick={ignoreSecondClick(() => markApplied(app))} title={t('Classer la candidature comme envoyée')}>
              <SendHorizontal /> {t('Postulé')}
            </Button>
          </Row>
        ))}
      </ul>
      <More count={offers.length - MAX_OFFERS} noun={['autre', 'autres']} />
    </>
  );
}

function IdleIdea({ app, divided }: { app: Application; divided: boolean }) {
  const patchApp = usePatchWithToast();
  const pipeline = usePipeline();
  const sheet = useSheetActions();

  const move = (status: string) =>
    patchApp(app.id, { status }, `${app.company} → ${pipeline.get(status).label}`);
  const postpone = () => {
    const date = addDays(todayISO(), POSTPONE_DAYS);
    patchApp(
      app.id,
      { nextActionAt: date, nextAction: postponedAction(app.nextAction, LANG) },
      t('{0} : rappel le {1}', app.company, formatDate(date)),
    );
  };

  return (
    <section className={cn('px-5 py-3', divided && 'border-t border-line')} aria-labelledby="idle-idea-title">
      <h3 id="idle-idea-title" className="text-xs font-medium text-muted">{t('Une idée à reprendre ?')}</h3>
      <div className="mt-1.5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button type="button" onClick={() => sheet.open(app.id)} className="min-w-0 flex-1 text-left">
          <span className="block truncate text-sm font-medium text-fg">{app.company}</span>
          <span className="block truncate text-xs text-muted">
            {[app.position, t('Ajoutée {0}', formatRelative(timestampToLocalDate(app.createdAt)))].filter(Boolean).join(' · ')}
          </span>
          {app.notes && <span className="mt-1.5 line-clamp-2 text-sm break-words text-fg/80">{app.notes}</span>}
        </button>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          <Button size="sm" onClick={ignoreSecondClick(() => move(pipeline.ready.id))}><ArrowRight /> {pipeline.ready.label}</Button>
          <Button size="sm" variant="ghost" onClick={ignoreSecondClick(postpone)} title={t('La revoir dans un mois')}><CalendarClock /> {t('Dans un mois')}</Button>
          <Button size="sm" variant="ghost" onClick={ignoreSecondClick(() => move(pipeline.discard.id))} title={t('Classer dans « {0} »', pipeline.discard.label)}>
            <Ban /> {t('Abandonner')}
          </Button>
        </div>
      </div>
    </section>
  );
}

interface ToSendCardProps {
  toSend: ToSend;
  /** Candidatures qui manquent à l'objectif de la semaine. */
  missing: number;
  className?: string;
}

export function ToSendCard({ toSend: { offers, idea }, missing, className }: ToSendCardProps) {
  if (offers.length === 0 && idea === null) return null;
  return (
    <Card role="region" aria-label={t('À envoyer')} className={cn('pb-2', className)}>
      <CardHeader
        title={t('À envoyer')}
        description={offers.length > 0 && missing > 0
          ? t('Encore {0} pour l’objectif de la semaine', pluralize(missing, 'candidature', 'candidatures'))
          : undefined}
        action={<MoreLink to="/pipeline" label={t('Ouvrir le pipeline')} />}
        className="pb-1"
      />
      {offers.length > 0 && <Offers offers={offers} />}
      {idea && <IdleIdea key={idea.id} app={idea} divided={offers.length > 0} />}
    </Card>
  );
}
