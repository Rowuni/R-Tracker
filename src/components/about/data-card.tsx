import { Laptop, ShieldCheck } from 'lucide-react';
import { Panel } from '@/components/settings/panel';
import { t } from '@/lib/i18n';
import { repositoryFile } from '@/lib/project';
import { ExternalLink } from './external-link';

const FACTS: readonly { label: string; value: string }[] = [
  { label: t('Compte à créer'), value: t('Aucun') },
  { label: t('Serveur distant'), value: t('Aucun') },
  { label: t('Mesure d’audience'), value: t('Aucune') },
  { label: t('Accès d’une IA'), value: t('Si vous lui envoyez un prompt ou la connectez') },
  { label: t('Copie en ligne'), value: t('Si vous choisissez un dossier synchronisé') },
];

/** L'ordinateur de l'utilisateur, et ce qui n'en sort pas. */
export function DataCard() {
  return (
    <Panel id="donnees" title={t('Vos données')}>
      <div className="overflow-hidden rounded-xl bg-canvas shadow-md ring-1 ring-line">
        <p className="flex min-h-9 items-center gap-2 bg-accent px-3 py-2 text-xs font-semibold text-accent-fg">
          <Laptop className="size-4 shrink-0" /> {t('Vos candidatures restent sur cet ordinateur')}
        </p>
        <div className="space-y-3 p-3 sm:p-4">
          <dl className="divide-y divide-line rounded-lg bg-surface text-sm ring-1 ring-line">
            {FACTS.map(({ label, value }) => (
              <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5">
                <dt className="font-medium text-fg">{label}</dt>
                <dd className="text-muted">{value}</dd>
              </div>
            ))}
          </dl>
          <ExternalLink href={repositoryFile('PRIVACY.md')} icon={ShieldCheck}>{t('Politique de confidentialité')}</ExternalLink>
        </div>
      </div>
    </Panel>
  );
}
