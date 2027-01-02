import { FileText } from 'lucide-react';
import { useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { Button } from '../ui/button';
import { Spinner } from '../ui/misc';
import { CvFileInput } from './file-input';

export function CvDrop({ onFile, busy }: { onFile: (file: File) => void; busy: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files[0];
        if (file && !busy) onFile(file);
      }}
      className={cn(
        'flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition',
        dragging ? 'border-accent bg-accent/5' : 'border-line bg-surface',
      )}
    >
      <FileText className="mb-3 size-8 text-muted" aria-hidden />
      <p className="text-base font-semibold text-fg">{t('Déposez votre CV ici')}</p>
      <p className="mt-1 text-sm text-muted">{t('PDF ou Word (.docx)')}</p>
      <Button variant="primary" className="mt-5" onClick={() => input.current?.click()} disabled={busy}>
        {busy && <Spinner className="text-current" />} {busy ? t('Lecture…') : t('Parcourir…')}
      </Button>
      <CvFileInput ref={input} label={t('Choisir un CV')} onFile={onFile} />
      <p className="mt-6 max-w-md text-xs text-muted">
        {t('Il est lu sur votre ordinateur. Son texte et l’image de ses pages sont gardés, avec vos autres données et dans vos sauvegardes.')}
      </p>
    </div>
  );
}
