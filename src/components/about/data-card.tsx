import { Cloud, Laptop, MessageSquareText, Plug, ShieldCheck, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Panel } from '@/components/settings/panel';
import { buttonClasses } from '@/components/ui/button';
import { formatDateTime, pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { repositoryFile } from '@/lib/project';
import { useAutoBackup, useSearches } from '@/lib/queries';
import { ExternalLink } from './external-link';

/** Les seuls cas où une candidature quitte l'ordinateur (voir PRIVACY.md). */
const EXITS: readonly { label: string; icon: LucideIcon }[] = [
  { label: t('Coller un prompt dans une IA'), icon: MessageSquareText },
  { label: t('Connecter une IA'), icon: Plug },
  { label: t('Sauvegarder dans un dossier synchronisé'), icon: Cloud },
];

/** Ce qui est enregistré ici, et ce qui peut en sortir. */
export function DataCard() {
  const { data: searches } = useSearches();
  const { data: backup } = useAutoBackup();
  const total = searches?.searches.reduce((sum, search) => sum + search.applications, 0);
  const last = backup?.files[0];
  return (
    <Panel
      id="donnees" title={t('Vos données')}
      action={<ExternalLink href={repositoryFile('PRIVACY.md')} icon={ShieldCheck}>{t('Politique de confidentialité')}</ExternalLink>}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-accent/8 p-4 ring-1 ring-accent/20">
        <Laptop className="size-6 shrink-0 text-accent" aria-hidden />
        <div className="min-w-0 flex-1 basis-48">
          <p className="font-semibold text-fg">{total === undefined ? t('Sur cet ordinateur') : t('{0} sur cet ordinateur', pluralize(total, 'candidature'))}</p>
          {backup && <p className="text-sm text-muted">{last ? t('Dernière copie : {0}', formatDateTime(last.savedAt)) : t('Aucune copie')}</p>}
        </div>
        <Link to="/parametres#sauvegardes" className={buttonClasses('secondary', 'sm')}>{t('Sauvegardes')}</Link>
      </div>
      <p className="mt-5 mb-3 text-sm font-medium text-fg">{t('Elles n’en sortent que si vous choisissez de :')}</p>
      <ul className="grid gap-3 sm:grid-cols-3">
        {EXITS.map(({ label, icon: Icon }) => (
          <li key={label} className="flex items-center gap-3 rounded-xl bg-canvas px-3 py-3 text-sm font-medium text-fg ring-1 ring-line sm:flex-col sm:gap-2 sm:text-center">
            <Icon className="size-5 shrink-0 text-accent" aria-hidden /> {label}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">{t('Ni compte, ni publicité, ni mesure d’audience.')}</p>
    </Panel>
  );
}
