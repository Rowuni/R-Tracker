import { FileSpreadsheet, TriangleAlert } from 'lucide-react';
import type { ColumnMapping } from '@shared/import/mapping';
import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { LoadedSource } from '@/lib/spreadsheet';
import { Card, CardBody, CardHeader } from '../ui/card';
import { Select } from '../ui/field';
import { MappingEditor, mappingProblems } from './mapping-editor';

interface MappingCardProps {
  source: LoadedSource;
  mapping: ColumnMapping;
  onChange: (mapping: ColumnMapping) => void;
  onSheet: (sheet: string) => void;
}

export function MappingCard({ source: { name, table }, mapping, onChange, onSheet }: MappingCardProps) {
  return (
    <Card>
      <CardHeader
        icon={<FileSpreadsheet />}
        title={name}
        description={`${pluralize(table.rows.length, 'ligne')} · ${pluralize(table.columns.length, 'colonne')}`}
        action={
          table.sheetNames.length > 1 && (
            <Select value={table.sheetName ?? ''} onChange={(e) => onSheet(e.target.value)} className="h-8 w-auto text-xs" aria-label={t('Feuille')}>
              {table.sheetNames.map((n) => <option key={n} value={n}>{t('Feuille : {0}', n)}</option>)}
            </Select>
          )
        }
      />
      <CardBody className="space-y-4">
        <p className="text-sm text-muted">{t('Vérifiez la correspondance entre vos colonnes et les champs de l’application.')}</p>
        <MappingEditor columns={table.columns} rows={table.rows} mapping={mapping} onChange={onChange} />
        {mappingProblems(mapping).map((p) => (
          <p key={p} className="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-300">
            <TriangleAlert className="size-4 shrink-0" /> {p}
          </p>
        ))}
      </CardBody>
    </Card>
  );
}
