import { useState } from 'react';
import type { CvBox, StoredCv } from '@shared/cv/model';
import type { CvIssue, CvMark } from '@shared/cv/review';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { t, tt } from '@/lib/i18n';
import { useCvPreview } from '@/lib/queries';
import { widthShare } from '@/lib/text-width';
import { Modal } from '../ui/dialog';
import { PageLoader } from '../ui/misc';
import { OVERLAYS } from './issue-style';

const percent = (value: number): string => `${value * 100}%`;

function place([, x, y, width, height]: CvBox, { from = 0, to }: CvMark, text: string) {
  const [start, end] = [widthShare(text, from), to === undefined ? 1 : widthShare(text, to)];
  return { left: percent(x + width * start), top: percent(y), width: percent(width * (end - start)), height: percent(height) };
}

interface CvSheetsProps {
  cv: StoredCv;
  issues: readonly CvIssue[];
  lines: readonly string[];
  /** Remarque dépliée dans l'analyse. */
  open: string | null;
  onSelect: (issue: CvIssue) => void;
}

/** Le CV tel qu'une personne le voit, avec les passages à revoir surlignés. Pour un PDF seulement. */
export function CvSheets({ cv, issues, lines, open, onSelect }: CvSheetsProps) {
  const { data: pages, error } = useCvPreview(cv);
  const [zoomed, setZoomed] = useState<number | null>(null);
  const boxes = cv.layout?.boxes ?? [];

  if (error) return <p className="text-sm text-fg">{errorMessage(error)}</p>;
  if (!pages) return <PageLoader />;
  if (pages.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-line px-6 py-14 text-center text-sm text-muted">
        {cv.layout === null ? t('Ce CV n’a pas d’aperçu. Remplacez-le par le même fichier pour le voir ici.') : t('Cette page n’a pas pu être dessinée. Son texte est lu à côté.')}
      </p>
    );
  }
  return (
    <div data-testid="cv-preview" className="space-y-4">
      {pages.map((image, page) => (
        <div key={page} data-page={page} className={cn('relative scroll-my-6 rounded-md shadow-sm ring-1 ring-line', issues.some((issue) => issue.id === open && issue.page === page) && 'ring-2 ring-accent')}>
          <button type="button" onClick={() => setZoomed(page)} aria-label={t('Agrandir la page {0}', page + 1)} className="block w-full cursor-zoom-in overflow-hidden rounded-md">
            <img src={image} alt="" className="block w-full" />
          </button>
          {issues.flatMap((issue) => issue.marks.filter(({ line }) => boxes[line]?.[0] === page).map((mark) => (
            <button
              key={`${issue.id} ${mark.line} ${mark.from ?? 0}`} type="button" data-line={mark.line} onClick={() => onSelect(issue)}
              title={tt(issue.title)} aria-label={t('Voir la remarque : {0}', tt(issue.title))} style={place(boxes[mark.line], mark, lines[mark.line])}
              className={cn('absolute scroll-my-24 rounded-xs transition-colors', OVERLAYS[issue.level][issue.id === open ? 'open' : 'rest'])}
            />
          )))}
        </div>
      ))}
      <Modal open={zoomed !== null} onOpenChange={(next) => !next && setZoomed(null)} title={cv.fileName} className="max-w-5xl">
        {zoomed !== null && <img src={pages[zoomed]} alt={t('Page {0} du CV', zoomed + 1)} className="block w-full rounded-md ring-1 ring-line" />}
      </Modal>
    </div>
  );
}
