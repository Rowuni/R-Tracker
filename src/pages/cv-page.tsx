import { Plus, Trash2, TriangleAlert, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { MAX_CVS, type StoredCv } from '@shared/cv/model';
import { CvDrop } from '@/components/cv/cv-drop';
import { CvPicker } from '@/components/cv/cv-picker';
import { CvReport } from '@/components/cv/cv-report';
import { CvFileInput } from '@/components/cv/file-input';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { PageHeader, PageLoader } from '@/components/ui/misc';
import { useShownCv } from '@/hooks/use-shown-cv';
import { errorMessage } from '@/lib/api';
import { readCv } from '@/lib/cv-reader';
import { t } from '@/lib/i18n';
import { useDeleteCv, useProfile, useSaveCv } from '@/lib/queries';

interface CvActionsProps {
  busy: boolean;
  onFile: (file: File) => void;
  onDelete: () => void;
}

/** Sur un petit écran, les trois boutons tiennent sur une ligne. */
const COMPACT = 'max-sm:px-2.5 max-sm:[&_svg]:hidden';

function CvActions({ busy, onFile, onDelete }: CvActionsProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant="ghost" className={COMPACT} onClick={() => input.current?.click()} disabled={busy}><Upload /> {t('Remplacer')}</Button>
      <Button variant="ghost" className={COMPACT} onClick={onDelete} disabled={busy}><Trash2 /> {t('Supprimer')}</Button>
      <CvFileInput ref={input} label={t('Remplacer ce CV')} onFile={onFile} />
    </>
  );
}

function AddButton({ busy, full, onFile }: { busy: boolean; full: boolean; onFile: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <span title={full ? t('{0} CV au maximum', MAX_CVS) : undefined}>
        <Button variant="primary" onClick={() => input.current?.click()} disabled={busy || full}><Plus /> {busy ? t('Lecture…') : t('Ajouter un CV')}</Button>
      </span>
      <CvFileInput ref={input} label={t('Choisir un CV')} onFile={onFile} />
    </>
  );
}

export function CvPage() {
  const { cvs, cv, isLoading, error, setShown } = useShownCv();
  const { data: profile, error: profileError } = useProfile();
  const saveCv = useSaveCv();
  const deleteCv = useDeleteCv();
  const confirm = useConfirm();
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const failure = error ?? profileError;
  if (failure) return <p className="p-8 text-sm text-fg">{errorMessage(failure)}</p>;
  if (isLoading || !profile) return <PageLoader />;

  const load = async (id: string | null, file: File) => {
    setReading(true);
    setProblem(null);
    try {
      setShown((await saveCv.mutateAsync({ id, cv: await readCv(file) })).id);
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setReading(false);
    }
  };
  const add = (file: File) => void load(null, file);

  const show = (id: string) => {
    setProblem(null);
    setShown(id);
  };

  const remove = async ({ id, fileName }: StoredCv) => {
    const agreed = await confirm({
      title: t('Supprimer « {0} » ?', fileName),
      description: t('Son texte et son image sont effacés de R-Tracker. Votre profil et le fichier d’origine ne changent pas. Les sauvegardes déjà faites les contiennent encore.'),
      confirmLabel: t('Supprimer'),
      danger: true,
    });
    if (agreed) deleteCv.mutate(id, { onSuccess: () => setProblem(null), onError: (e) => toast.error(errorMessage(e)) });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <PageHeader
        title={t('Mon CV')}
        actions={cv && (
          <>
            <CvPicker cvs={cvs} value={cv.id} label={t('Choisir le CV à afficher')} onChange={show} />
            <CvActions busy={reading} onFile={(file) => void load(cv.id, file)} onDelete={() => void remove(cv)} />
            <AddButton busy={reading} full={cvs.length >= MAX_CVS} onFile={add} />
          </>
        )}
      />
      {problem && (
        <p role="alert" className="mb-5 flex gap-2.5 rounded-xl bg-amber-500/10 p-4 text-sm text-fg ring-1 ring-amber-500/30">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden /> {problem}
        </p>
      )}
      {cv
        ? <CvReport key={`${cv.id} ${cv.importedAt}`} cv={cv} profile={profile} />
        : <CvDrop busy={reading} onFile={add} />}
    </div>
  );
}
