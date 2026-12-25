import { Download, Share2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { Pipeline } from '@shared/pipeline';
import { computeRecap, type RecapExit, type RecapStage, type RecapStep } from '@shared/recap';
import type { Application, ApplicationEvent } from '@shared/schema';
import { downloadBlob } from '@/lib/download';
import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { RECAP_HEIGHT, RECAP_WIDTH, recapSvg, svgDataUrl } from '@/lib/recap-svg';
import { Button } from '../ui/button';
import { Modal } from '../ui/dialog';

const STAGES: Record<RecapStage, string> = {
  sent: t('Envoyées'), responded: t('Réponses'), interviews: t('Entretiens'), offers: t('Propositions'), accepted: t('Acceptées'),
};
const EXITS: Record<RecapExit, string> = {
  silent: t('Sans réponse'), refused: t('Refusées'), withdrawn: t('Abandonnées'), ongoing: t('En attente'),
};

/** Ce qui est envoyé, et l'étape la plus loin atteinte. */
function headline(steps: readonly RecapStep[]): string {
  const count = (stage: RecapStage) => steps.find((s) => s.stage === stage)?.count ?? 0;
  const parts = [pluralize(count('sent'), 'candidature envoyée', 'candidatures envoyées')];
  if (count('accepted') > 0) parts.push(pluralize(count('accepted'), 'acceptée', 'acceptées'));
  else if (count('offers') > 0) parts.push(pluralize(count('offers'), 'proposition', 'propositions'));
  else if (count('interviews') > 0) parts.push(pluralize(count('interviews'), 'entretien', 'entretiens'));
  else if (count('responded') > 0) parts.push(pluralize(count('responded'), 'réponse', 'réponses'));
  return parts.join(', ');
}

async function toPng(url: string): Promise<Blob> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  // Deux fois la taille : net sur un écran de téléphone.
  canvas.width = RECAP_WIDTH * 2;
  canvas.height = RECAP_HEIGHT * 2;
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('image'))), 'image/png'));
}

interface RecapProps {
  applications: readonly Application[];
  events: readonly ApplicationEvent[];
  pipeline: Pipeline;
}

function RecapPreview({ applications, events, pipeline }: RecapProps) {
  const [busy, setBusy] = useState(false);
  const { url, text } = useMemo(() => {
    const steps = computeRecap(applications, events, pipeline);
    const title = headline(steps);
    const svg = recapSvg(steps, { title: t('Ma recherche en chiffres'), headline: title, footer: t('Fait avec R-Tracker'), stages: STAGES, exits: EXITS });
    const rows = steps.flatMap((s) => [`${STAGES[s.stage]} : ${s.count}`, ...s.exits.map((e) => `${EXITS[e.exit]} : ${e.count}`)]);
    return { url: svgDataUrl(svg), text: `${title}. ${rows.join(', ')}` };
  }, [applications, events, pipeline]);

  const save = async () => {
    setBusy(true);
    try {
      downloadBlob(await toPng(url), 'bilan-r-tracker.png');
      toast.success(t('Image téléchargée'));
    } catch {
      toast.error(t('L’image n’a pas pu être créée.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <img src={url} alt={text} width={RECAP_WIDTH} height={RECAP_HEIGHT} className="h-auto w-full rounded-xl ring-1 ring-line" />
      <div className="flex justify-end">
        <Button variant="primary" onClick={() => void save()} disabled={busy}><Download /> {t('Télécharger l’image')}</Button>
      </div>
    </div>
  );
}

export function RecapButton(props: RecapProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}><Share2 /> {t('Bilan à partager')}</Button>
      <Modal open={open} onOpenChange={setOpen} title={t('Bilan à partager')} description={t('Aucun nom d’entreprise, de poste ni de date : seulement des nombres.')} className="max-w-3xl">
        {open && <RecapPreview {...props} />}
      </Modal>
    </>
  );
}
