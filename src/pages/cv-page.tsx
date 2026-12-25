import { FileText, Trash2, TriangleAlert, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { StoredCv } from '@shared/cv/model';
import { reviewCv } from '@shared/cv/review';
import { toLocalISODate } from '@shared/dates';
import type { SearchProfile } from '@shared/profile';
import { CvAdvice } from '@/components/cv/cv-advice';
import { CvDrop } from '@/components/cv/cv-drop';
import { CvIssues } from '@/components/cv/cv-issues';
import { CvProfile } from '@/components/cv/cv-profile';
import { CvText } from '@/components/cv/cv-text';
import { CvFileInput } from '@/components/cv/file-input';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { PageHeader, PageLoader } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { readCv } from '@/lib/cv-reader';
import { formatDate, pluralize } from '@/lib/format';
import { LANG, t } from '@/lib/i18n';
import { useCv, useDeleteCv, useProfile, useSaveCv } from '@/lib/queries';

interface FileBarProps {
  cv: StoredCv;
  words: number;
  busy: boolean;
  onFile: (file: File) => void;
  onDelete: () => void;
}

function FileBar({ cv, words, busy, onFile, onDelete }: FileBarProps) {
  const input = useRef<HTMLInputElement>(null);
  const details = [
    cv.pages !== null && pluralize(cv.pages, 'page'),
    pluralize(words, 'mot'),
    t('importé le {0}', formatDate(toLocalISODate(new Date(cv.importedAt)))),
  ].filter(Boolean).join(', ');
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <FileText className="size-5 shrink-0 text-muted" aria-hidden />
      <div className="min-w-0 flex-1 basis-48">
        <p className="truncate text-sm font-medium text-fg" title={cv.fileName}>{cv.fileName}</p>
        <p className="text-xs text-muted">{details}</p>
      </div>
      <div className="flex gap-2">
        <Button onClick={() => input.current?.click()} disabled={busy}><Upload /> {busy ? t('Lecture…') : t('Remplacer')}</Button>
        <Button variant="ghost" onClick={onDelete} disabled={busy}><Trash2 /> {t('Supprimer')}</Button>
      </div>
      <CvFileInput ref={input} label={t('Choisir un CV')} onFile={onFile} />
    </div>
  );
}

function CvReport({ cv, profile, ...bar }: { cv: StoredCv; profile: SearchProfile } & Omit<FileBarProps, 'words'>) {
  const review = useMemo(() => reviewCv(cv, profile, LANG), [cv, profile]);
  return (
    <>
      <FileBar cv={cv} words={review.words} {...bar} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {/* Aussi haut que les remarques, quelle que soit la longueur du CV. */}
        <div className="relative min-w-0 self-stretch lg:min-h-[30rem]"><CvText review={review} /></div>
        <div className="order-first min-w-0 lg:order-none"><CvIssues review={review} /></div>
        <CvProfile key={cv.importedAt} cv={cv} profile={profile} />
        <CvAdvice cv={cv} profile={profile} />
      </div>
    </>
  );
}

export function CvPage() {
  const { data: cv, error } = useCv();
  const { data: profile, error: profileError } = useProfile();
  const saveCv = useSaveCv();
  const deleteCv = useDeleteCv();
  const confirm = useConfirm();
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const failure = error ?? profileError;
  if (failure) return <p className="p-8 text-sm text-fg">{errorMessage(failure)}</p>;
  if (cv === undefined || !profile) return <PageLoader />;

  const load = async (file: File) => {
    setReading(true);
    setProblem(null);
    try {
      await saveCv.mutateAsync(await readCv(file));
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setReading(false);
    }
  };

  const remove = async () => {
    const agreed = await confirm({
      title: t('Supprimer ce CV ?'),
      description: t('Son texte est effacé de R-Tracker. Votre profil et le fichier d’origine ne changent pas. Les sauvegardes déjà faites le contiennent encore.'),
      confirmLabel: t('Supprimer'),
      danger: true,
    });
    if (agreed) deleteCv.mutate(undefined, { onSuccess: () => setProblem(null), onError: (e) => toast.error(errorMessage(e)) });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <PageHeader title={t('Mon CV')} description={t('Ce qu’un logiciel de recrutement ou une IA en comprend, et ce qui peut être amélioré.')} />
      {problem && (
        <p role="alert" className="mb-5 flex gap-2.5 rounded-xl bg-amber-500/10 p-4 text-sm text-fg ring-1 ring-amber-500/30">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden /> {problem}
        </p>
      )}
      {cv
        ? <CvReport cv={cv} profile={profile} busy={reading} onFile={(file) => void load(file)} onDelete={() => void remove()} />
        : <CvDrop busy={reading} onFile={(file) => void load(file)} />}
    </div>
  );
}
