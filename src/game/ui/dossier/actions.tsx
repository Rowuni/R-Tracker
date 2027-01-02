import { CalendarPlus, DoorOpen, ExternalLink, FileText, MailCheck, Send } from 'lucide-react';
import { toLocalISODateTime } from '@shared/dates';
import type { Application } from '@shared/schema';
import { ACHIEVEMENT_LABELS } from '@/lib/achievements';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { useAddEvent, usePipeline } from '@/lib/queries';

export interface ActionsProps {
  app: Application;
  onApply: (app: Application) => void;
  onSheet: (id: string) => void;
}

interface MoveProps {
  /** Un changement d'étape est en cours d'enregistrement. */
  busy: boolean;
  onMove: (status: string) => void;
}

/** Ce qu'il y a à faire, selon l'étape où en est la candidature. */
export function Actions({ app, busy, onMove, onApply, onSheet }: ActionsProps & MoveProps) {
  const pipeline = usePipeline();
  const addEvent = useAddEvent();
  const phase = pipeline.phaseOf(app.status);
  const followUp = () => addEvent.mutate({ applicationId: app.id, input: { type: 'follow_up', date: toLocalISODateTime(new Date()) } });
  const [todo, linked] = [phase === 'prospect', app.url !== ''];
  return (
    <footer className="flex shrink-0 flex-wrap gap-2 border-t-3 border-(--g-line) bg-(--g-soft) p-3 @xl:px-5">
      {todo && linked && <button type="button" className="g-btn g-btn-main" onClick={() => onApply(app)}><ExternalLink /> {t('Postuler')}</button>}
      {todo && <button type="button" className={cn('g-btn', !linked && 'g-btn-main')} disabled={busy} onClick={() => onMove(pipeline.first('sent').id)}><Send /> {t('C’est envoyé !')}</button>}
      {pipeline.groupOf(app.status) === 'active' && <button type="button" className="g-btn" disabled={addEvent.isPending} onClick={followUp}><MailCheck /> {t('Je l’ai relancée')}</button>}
      {(phase === 'sent' || phase === 'responded') && <button type="button" className="g-btn" disabled={busy} onClick={() => onMove(pipeline.first('interview').id)}><CalendarPlus /> {t('J’ai un entretien')}</button>}
      {(phase === 'interview' || phase === 'offer') && pipeline.phaseOf(pipeline.discard.id) === 'withdrawn' && (
        <button type="button" className="g-btn" disabled={busy} onClick={() => onMove(pipeline.discard.id)} title={t('Après un entretien ou une proposition, le succès « {0} » compte.', ACHIEVEMENT_LABELS['declined-1'])}><DoorOpen /> {t('C’est moi qui refuse')}</button>
      )}
      {!todo && linked && <button type="button" className="g-btn" onClick={() => onApply(app)}><ExternalLink /> {t('Voir l’annonce')}</button>}
      <button type="button" className="g-btn" onClick={() => onSheet(app.id)}><FileText /> {t('Fiche complète')}</button>
    </footer>
  );
}
