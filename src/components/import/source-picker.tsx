import { cn } from '@/lib/cn';
import { ClipboardPaste, FileJson, FileSpreadsheet, UploadCloud } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { downloadJsonTemplate, downloadXlsxTemplate } from '@/lib/templates';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Textarea } from '../ui/field';
import { t } from '@/lib/i18n';

interface SourcePickerProps {
  onFile: (file: File) => void;
  onPaste: (text: string) => void;
  busy: boolean;
}

const ACCEPT = '.xlsx,.xlsm,.xls,.ods,.csv,.tsv,.txt,.json';

export function SourcePicker({ onFile, onPaste, busy }: SourcePickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pasted, setPasted] = useState('');

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition',
          dragging ? 'border-accent bg-accent/5' : 'border-line bg-surface',
        )}
      >
        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-accent/10 text-accent">
          <UploadCloud className="size-7" />
        </div>
        <p className="text-base font-semibold text-fg">{t('Déposez votre fichier ici')}</p>
        <p className="mt-1 text-sm text-muted">{t('Excel (.xlsx, .xls), OpenDocument (.ods), CSV ou JSON')}</p>
        <Button variant="primary" className="mt-5" onClick={() => input.current?.click()} disabled={busy}>
          {t('Parcourir…')}
        </Button>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
            e.target.value = '';
          }}
        />
        <p className="mt-6 max-w-md text-xs text-muted">
          {t('Les colonnes sont reconnues automatiquement (Entreprise, Poste, Statut, Date de candidature…), en français comme en anglais. Vous pourrez ajuster la correspondance avant d’importer.')}
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <Card className="p-4">
          <div className="mb-2 flex items-center gap-2">
            <ClipboardPaste className="size-4 text-muted" />
            <h2 className="text-sm font-semibold text-fg">{t('Coller du texte')}</h2>
          </div>
          <p className="mb-3 text-xs text-muted">{t('La réponse de votre IA telle quelle, ou des cellules copiées depuis un tableur avec leur ligne d’en-tête.')}</p>
          <Textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            rows={5}
            aria-label={t('Texte à importer')}
            placeholder={t('Entreprise\tPoste\tStatut\nAcme\tStage Data\tPostulée')}
            className="font-mono text-xs"
          />
          <Button className="mt-3 w-full" onClick={() => onPaste(pasted)} disabled={!pasted.trim() || busy}>
            {t('Analyser le texte collé')}
          </Button>
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold text-fg">{t('Modèles')}</h2>
          <p className="mt-1 mb-3 text-xs text-muted">{t('Partez d’un fichier prêt à remplir.')}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={downloadXlsxTemplate}><FileSpreadsheet /> {t('Modèle Excel')}</Button>
            <Button size="sm" onClick={downloadJsonTemplate}><FileJson /> {t('Modèle JSON')}</Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
