import { cn } from '@/lib/cn';
import { ArrowRight } from 'lucide-react';
import { IMPORT_FIELDS, type ColumnMapping, type ImportField } from '@shared/import/mapping';
import { toText } from '@shared/import/normalizers';
import { Select } from '../ui/field';
import { t } from '@/lib/i18n';
import { IMPORT_FIELD_LABELS } from '@/lib/labels';
interface MappingEditorProps {
  columns: readonly string[];
  rows: readonly Record<string, unknown>[];
  mapping: ColumnMapping;
  onChange: (mapping: ColumnMapping) => void;
}

const MULTI: ReadonlySet<ImportField> = new Set(['notes', 'tags']);

function sample(rows: readonly Record<string, unknown>[], column: string): string {
  const value = rows.find((r) => toText(r[column], 60) !== '')?.[column];
  return value === undefined ? '' : toText(value, 60);
}

export function MappingEditor({ columns, rows, mapping, onChange }: MappingEditorProps) {
  const counts = new Map<ImportField, number>();
  for (const field of Object.values(mapping)) if (field) counts.set(field, (counts.get(field) ?? 0) + 1);

  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
      {columns.map((column) => {
        const field = mapping[column] ?? null;
        const conflict = field !== null && !MULTI.has(field) && (counts.get(field) ?? 0) > 1;
        const example = sample(rows, column);
        return (
          <div
            key={column}
            className={cn(
              'flex items-center gap-2 rounded-xl p-2.5 ring-1 transition',
              field ? 'bg-surface ring-line' : 'bg-subtle/50 ring-line/60',
              conflict && 'ring-amber-500/60',
            )}
          >
            <div className="min-w-0 flex-1">
              <p className={cn('truncate text-sm font-medium', field ? 'text-fg' : 'text-muted')} title={column}>{column}</p>
              <p className="truncate text-xs text-muted" title={example}>{example || <em>{t('vide')}</em>}</p>
            </div>
            <ArrowRight className="size-3.5 shrink-0 text-muted" />
            <Select
              value={field ?? ''}
              onChange={(e) => onChange({ ...mapping, [column]: (e.target.value || null) as ImportField | null })}
              className={cn('h-8 w-40 text-xs', !field && 'text-muted')}
              aria-label={t('Champ pour la colonne {0}', column)}
            >
              <option value="">{t('Ignorer')}</option>
              {IMPORT_FIELDS.map((f) => (
                <option key={f} value={f}>{IMPORT_FIELD_LABELS[f]}</option>
              ))}
            </Select>
          </div>
        );
      })}
    </div>
  );
}

export function mappingProblems(mapping: ColumnMapping): string[] {
  const fields = Object.values(mapping).filter((f): f is ImportField => f !== null);
  const problems: string[] = [];
  if (!fields.includes('company')) problems.push(t('Associez une colonne au champ « Entreprise » (obligatoire).'));
  const duplicates = [...new Set(fields.filter((f, i) => !MULTI.has(f) && fields.indexOf(f) !== i))];
  for (const f of duplicates) {
    problems.push(t('Plusieurs colonnes alimentent « {0} » : seule la première valeur non vide sera gardée.', IMPORT_FIELD_LABELS[f]));
  }
  return problems;
}
