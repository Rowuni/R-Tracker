import { Bot, GraduationCap, Plus, Upload } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button, buttonClasses } from '../ui/button';
import { openTutorial } from '@/lib/dialogs';
import { Card } from '../ui/card';
import { t } from '@/lib/i18n';

function Start({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col items-start gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-sm font-medium text-fg">{title}</span>
      {children}
    </li>
  );
}

export function Welcome({ onNew }: { onNew: () => void }) {
  return (
    <Card className="p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-fg">{t('Par où commencer ?')}</h2>
        <Button variant="primary" onClick={openTutorial}><GraduationCap /> {t('Commencer la visite guidée')}</Button>
      </div>
      <ul className="mt-4 divide-y divide-line">
        <Start title={t('Je cherche des offres')}>
          <Link to="/assistant" className={buttonClasses('secondary')}><Bot /> {t('Décrire ma recherche')}</Link>
        </Start>
        <Start title={t('J’ai déjà un tableau de suivi')}>
          <Link to="/import" className={buttonClasses('secondary')}><Upload /> {t('Importer un fichier')}</Link>
        </Start>
        <Start title={t('Je pars de zéro')}>
          <Button onClick={onNew}><Plus /> {t('Nouvelle candidature')}</Button>
        </Start>
      </ul>
    </Card>
  );
}
