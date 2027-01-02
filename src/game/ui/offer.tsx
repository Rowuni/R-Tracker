import { Check, Clock, ExternalLink, FileText, X } from 'lucide-react';
import { toast } from 'sonner';
import { Stars } from '@/components/ui/stars';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { usePipeline, useUpdateApplication } from '@/lib/queries';
import { decisionFor, triageColumns } from '@/lib/triage';
import type { Company } from '../companies';
import type { ActionsProps } from './dossier/actions';
import { Card } from './dossier/card';
import { Heading } from './dossier/dossier';
import { Facts } from './dossier/facts';
import { PixelIcon } from './pixels';

interface OfferPanelProps extends ActionsProps {
  company: Company;
  /** L'offre vient d'être triée ; `kept` : elle est gardée. */
  onSorted: (kept: boolean) => void;
  onClose: () => void;
}

const hint = (label: string): string => t('Classée dans « {0} »', label);

/** Une offre à trier, lue là où le vent l'avait posée : on la garde ou on l'écarte, comme sur la page de tri. */
export function OfferPanel({ app, company, onApply, onSheet, onSorted, onClose }: OfferPanelProps) {
  const { keep, later, drop } = triageColumns(usePipeline());
  const { mutate, mutateAsync, isPending } = useUpdateApplication();
  const sort = async ({ id: status, label }: { id: string; label: string }, kept: boolean) => {
    const { before } = decisionFor(app, status);
    // Le panneau se referme dès que l'offre change de colonne : mutateAsync répond quand même.
    try {
      await mutateAsync({ id: app.id, patch: { status } });
    } catch {
      return; // erreur déjà annoncée
    }
    onSorted(kept);
    toast.success(app.company, {
      id: `sorted-${app.id}`, duration: 9000, description: hint(label), icon: <PixelIcon id={kept ? 'check' : 'leave'} />, action: { label: t('Revenir en arrière'), onClick: () => mutate({ id: app.id, patch: before }) },
    });
  };
  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Heading app={app} company={company} />
        <div className="flex flex-col gap-4 p-4">
          <Stars value={app.interest} onChange={(interest) => mutate({ id: app.id, patch: { interest } })} size="md" />
          <Facts app={app} meeting={undefined} />
          {app.notes && <Card title={t('Notes')} icon="pencil"><p className="max-h-44 overflow-y-auto p-3 text-sm leading-relaxed wrap-break-word whitespace-pre-wrap">{app.notes}</p></Card>}
          <div className="flex flex-wrap gap-2">
            {app.url !== '' && <button type="button" className="g-btn g-btn-small" onClick={() => onApply(app)}><ExternalLink /> {t('Voir l’annonce')}</button>}
            <button type="button" className="g-btn g-btn-small" onClick={() => onSheet(app.id)}><FileText /> {t('Fiche complète')}</button>
          </div>
        </div>
      </div>
      <footer className="grid shrink-0 grid-cols-2 gap-2 border-t-3 border-(--g-line) bg-(--g-soft) p-3">
        <button type="button" className="g-btn g-btn-main" disabled={isPending} title={hint(keep.label)} onClick={() => void sort(keep, true)}><Check /> {t('Je la garde')}</button>
        <button type="button" className="g-btn" disabled={isPending} title={hint(drop.label)} onClick={() => void sort(drop, false)}><X /> {t('Pas pour moi')}</button>
        {later && <button type="button" className="g-btn" disabled={isPending} title={hint(later.label)} onClick={() => void sort(later, true)}><Clock /> {later.label}</button>}
        <button type="button" className={cn('g-btn', !later && 'col-span-2')} title={t('Elle vous attend ici')} onClick={onClose}>{t('Plus tard')}</button>
      </footer>
    </div>
  );
}
