import type { StoredCv } from '@shared/cv/model';
import { timestampToLocalDate } from '@shared/dates';
import { formatDate } from '@/lib/format';
import { t } from '@/lib/i18n';
import { Select } from '../ui/field';

interface CvPickerProps {
  cvs: readonly StoredCv[];
  value: string;
  label: string;
  onChange: (id: string) => void;
}

export function CvPicker({ cvs, value, label, onChange }: CvPickerProps) {
  const named = ({ fileName, importedAt }: StoredCv): string =>
    // Deux fichiers « CV.pdf » : la date les distingue.
    cvs.filter((cv) => cv.fileName === fileName).length > 1 ? t('{0}, importé le {1}', fileName, formatDate(timestampToLocalDate(importedAt))) : fileName;
  return (
    <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="w-auto max-w-full min-w-0 font-medium sm:max-w-72">
      {cvs.map((cv) => <option key={cv.id} value={cv.id}>{named(cv)}</option>)}
    </Select>
  );
}
