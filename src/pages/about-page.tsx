import { Bug, Code, FileText, GraduationCap, Mail, Newspaper, ShieldCheck, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { UpdatesCard } from '@/components/about/updates-card';
import { Logo } from '@/components/layout/sidebar';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Page, PageHeader } from '@/components/ui/misc';
import { api, errorMessage } from '@/lib/api';
import { openTutorial } from '@/lib/dialogs';
import { t } from '@/lib/i18n';
import { CONTACT_EMAIL, REPOSITORY_URL, repositoryFile } from '@/lib/project';
import { useSystem, useUpdates } from '@/lib/queries';

function ExternalLink({ href, icon: Icon, children }: { href: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'sm')}>
      <Icon /> {children}
    </a>
  );
}

function Points({ items }: { items: readonly string[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-4 text-sm text-fg/90 marker:text-muted">
      {items.map((item) => <li key={item}>{item}</li>)}
    </ul>
  );
}

function LicenseCard() {
  return (
    <Card>
      <CardHeader title={t('Licence {0}', 'CC BY-NC-SA 4.0')} />
      <CardBody className="space-y-4">
        <Points
          items={[
            t('Gratuit, sans publicité ni achat.'),
            t('Vous pouvez utiliser, modifier et partager le code, tant que cela reste gratuit et sous la même licence.'),
            t('Toute utilisation commerciale est interdite.'),
          ]}
        />
        <ExternalLink href={repositoryFile('LICENSE')} icon={FileText}>{t('Lire la licence')}</ExternalLink>
      </CardBody>
    </Card>
  );
}

function PrivacyCard() {
  return (
    <Card>
      <CardHeader title={t('Vos données')} />
      <CardBody className="space-y-4">
        <Points
          items={[
            t('Vos candidatures restent sur cet ordinateur : ni compte, ni serveur distant, ni mesure d’audience.'),
            t('Une IA n’y accède que si vous lui envoyez un prompt, ou si vous la connectez vous-même.'),
          ]}
        />
        <ExternalLink href={repositoryFile('PRIVACY.md')} icon={ShieldCheck}>{t('Politique de confidentialité')}</ExternalLink>
      </CardBody>
    </Card>
  );
}

function HelpCard({ errorLog }: { errorLog: boolean }) {
  const openLog = () => api.openErrorLog().catch((error) => toast.info(errorMessage(error)));
  return (
    <Card>
      <CardHeader title={t('Aide et contact')} />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={openTutorial}><GraduationCap /> {t('Relancer la visite guidée')}</Button>
          <ExternalLink href={`${REPOSITORY_URL}/issues/new/choose`} icon={Bug}>{t('Signaler un problème')}</ExternalLink>
          <ExternalLink href={repositoryFile('CHANGELOG.md')} icon={Newspaper}>{t('Nouveautés')}</ExternalLink>
          <ExternalLink href={REPOSITORY_URL} icon={Code}>{t('Code source')}</ExternalLink>
        </div>
        <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline">
          <Mail className="size-4" /> {CONTACT_EMAIL}
        </a>
        {errorLog && (
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="ghost" onClick={openLog}><FileText /> {t('Ouvrir le journal des erreurs')}</Button>
            <span className="text-xs text-muted">{t('À joindre à un signalement de bug, après avoir relu ce qu’il contient.')}</span>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

export function AboutPage() {
  const { data: system } = useSystem();
  const { data: updates } = useUpdates();
  const version = updates?.current ?? system?.version;
  return (
    <Page>
      <PageHeader title={t('À propos')} />
      <section className="mb-6 flex items-center gap-4">
        <Logo className="size-14 shrink-0" />
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-fg">R-Tracker</h2>
          {version && <p className="text-sm text-muted">{t('Version {0}', version)}</p>}
        </div>
      </section>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4"><UpdatesCard /><PrivacyCard /></div>
        <div className="space-y-4"><HelpCard errorLog={Boolean(system?.errorLog)} /><LicenseCard /></div>
      </div>
    </Page>
  );
}
