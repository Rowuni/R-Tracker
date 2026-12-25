import { Coffee, Play } from 'lucide-react';
import { useState } from 'react';
import { addDays, isValidISODate, todayISO } from '@shared/dates';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { usePause } from '@/hooks/use-pause';
import { formatLongDate } from '@/lib/format';
import { t } from '@/lib/i18n';

const PRESETS = [{ days: 3, label: t('3 jours') }, { days: 7, label: t('1 semaine') }, { days: 14, label: t('2 semaines') }];

export function PauseCard() {
  const { current, saving, start, resume } = usePause();
  const today = todayISO();
  const [resumeOn, setResumeOn] = useState('');
  const valid = isValidISODate(resumeOn) && resumeOn > today;

  return (
    <Card>
      <CardHeader
        icon={<Coffee />} title={t('Faire une pause')}
        description={t('Rappels et objectifs s’arrêtent, et ces jours ne comptent pas comme du retard. Les entretiens prévus restent signalés.')}
      />
      <CardBody>
        {current ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-fg">{t('En pause. Reprise : {0}', formatLongDate(current.resumeOn))}</p>
            <Button variant="primary" onClick={resume} disabled={saving}><Play /> {t('Reprendre maintenant')}</Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-2">
            {PRESETS.map(({ days, label }) => <Button key={days} onClick={() => start(addDays(today, days))} disabled={saving}>{label}</Button>)}
            <Field label={t('Ou reprendre le')} htmlFor="pause-until" className="w-44" error={resumeOn !== '' && !valid ? t('Indiquez une date à venir.') : undefined}>
              <DateInput id="pause-until" value={resumeOn} onChange={setResumeOn} invalid={resumeOn !== '' && !valid} />
            </Field>
            {valid && <Button variant="primary" onClick={() => start(resumeOn)} disabled={saving}>{t('Mettre en pause')}</Button>}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
