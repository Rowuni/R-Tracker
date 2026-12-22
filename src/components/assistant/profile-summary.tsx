import { PenLine } from 'lucide-react';
import {
  CONTRACTS,
  CRITERIA,
  TRANSPORTS,
  formatTravelTime,
  hasDuration,
  type Criterion,
  type SearchProfile,
} from '@shared/profile';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { t } from '@/lib/i18n';
import { COMPANY_TYPE_LABELS, CONTRACT_LABELS, CRITERION_LABELS, IMPORTANCE_LABELS, TRANSPORT_LABELS, WORK_MODE_LABELS } from '@/lib/labels';
function criterionValues(profile: SearchProfile): Record<Criterion, string[]> {
  const dates = [profile.startDate && t('début {0}', profile.startDate), hasDuration(profile) && profile.duration].filter((item) => item !== false && item !== '')
    .map(String);
  const commute = [
    profile.maxTravelMinutes !== null && t('{0} max', formatTravelTime(profile.maxTravelMinutes)),
    ...TRANSPORTS.filter((v) => profile.transports.includes(v)).map((v) => TRANSPORT_LABELS[v]),
  ].filter((item) => item !== false);
  return {
    city: profile.city ? [profile.city, ...commute] : [],
    workMode: profile.workModes.map((m) => WORK_MODE_LABELS[m]),
    dates,
    salary: profile.salary ? [profile.salary] : [],
    companyTypes: profile.companyTypes.map((type) => COMPANY_TYPE_LABELS[type]),
    sectors: profile.sectors,
  };
}

const MAX_CHIPS = 4;

function ChipValues({ items }: { items: readonly string[] }) {
  return (
    <dd className="mt-1 flex flex-wrap gap-1">
      {items.slice(0, MAX_CHIPS).map((item) => (
        <span key={item} className="max-w-full truncate rounded-md bg-subtle px-2 py-0.5 text-xs font-medium text-fg">{item}</span>
      ))}
      {items.length > MAX_CHIPS && <span className="px-1 text-xs text-muted">+{items.length - MAX_CHIPS}</span>}
    </dd>
  );
}

function contractsTitle(profile: SearchProfile): string {
  const labels = CONTRACTS.filter((c) => profile.contracts.includes(c)).map((c) => CONTRACT_LABELS[c]);
  return labels.length > 0 ? labels.join(', ') : t('Tous types de contrat');
}

export function ProfileSummary({ profile, onEdit }: { profile: SearchProfile; onEdit: () => void }) {
  const values = criterionValues(profile);
  const filled = CRITERIA.filter((c) => values[c].length > 0);
  const completeness = filled.length / CRITERIA.length;
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-muted">{t('Votre recherche')}</p>
          <h2 className="mt-0.5 font-display text-lg font-semibold text-fg">{contractsTitle(profile)}</h2>
        </div>
        <Button size="sm" variant="ghost" onClick={onEdit}><PenLine /> {t('Modifier')}</Button>
      </div>
      {profile.background && <p className="mt-1 line-clamp-2 text-sm text-muted">{profile.background}</p>}

      <dl className="mt-4 space-y-3">
        {profile.roles.length > 0 && (
          <div>
            <dt className="text-xs text-muted">{t('Métier recherché')}</dt>
            <ChipValues items={profile.roles} />
          </div>
        )}
        {filled.map((criterion) => {
          const items = values[criterion];
          return (
            <div key={criterion}>
              <dt className="flex items-center justify-between text-xs text-muted">
                {CRITERION_LABELS[criterion]}
                <span className="text-[11px]">{IMPORTANCE_LABELS[profile.weights[criterion]]}</span>
              </dt>
              <ChipValues items={items} />
            </div>
          );
        })}
      </dl>

      <div className="mt-5 border-t border-line pt-4">
        <div className="flex items-center justify-between text-xs text-muted">
          <span>{t('Profil complété')}</span>
          <span className="tabular-nums">{t('{0} / {1} critères', filled.length, CRITERIA.length)}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-accent/15">
          <div className="h-full rounded-full bg-accent" style={{ width: `${completeness * 100}%` }} />
        </div>
        {completeness < 0.5 && <p className="mt-2 text-xs text-muted">{t('Plus le profil est précis, plus les offres proposées sont pertinentes.')}</p>}
      </div>
    </Card>
  );
}
