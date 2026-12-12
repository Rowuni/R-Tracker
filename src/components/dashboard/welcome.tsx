import { GraduationCap, Plus, Sparkles, Upload } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button, buttonClasses } from '../ui/button';
import { TrySampleButton } from '../sample-data';
import { openTutorial } from '@/lib/dialogs';
import { Card } from '../ui/card';
import { t } from '@/lib/i18n';

interface StartProps {
  title: string;
  text: string;
  action: ReactNode;
}

function Start({ title, text, action }: StartProps) {
  return (
    <div className="flex flex-col items-start bg-surface p-6">
      <h3 className="font-display text-lg font-semibold text-fg">{title}</h3>
      <p className="mt-1 mb-5 text-sm text-muted">{text}</p>
      <div className="mt-auto">{action}</div>
    </div>
  );
}

/** Premier lancement : trois façons de commencer. */
export function Welcome({ onNew }: { onNew: () => void }) {
  return (
    <Card className="overflow-hidden">
      <div className="px-6 py-10 sm:px-10">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-fg">{t('Par où commencer ?')}</h2>
        <p className="mt-2 max-w-xl text-sm text-muted">
          {t('Vos données restent sur votre ordinateur. Les relances à faire et les statistiques apparaîtront ici dès la première candidature.')}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="primary" onClick={openTutorial}><GraduationCap /> {t('Visite guidée (5 minutes)')}</Button>
          <TrySampleButton />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-px border-t border-line bg-line md:grid-cols-3">
        <Start
          title={t('Je cherche des offres')}
          text={t('Répondez à quelques questions : votre IA reçoit un prompt sur mesure et vous rapporte des offres.')}
          action={<Link to="/assistant" className={buttonClasses('secondary')}><Sparkles /> {t('Décrire ma recherche')}</Link>}
        />
        <Start
          title={t('J’ai déjà un tableau de suivi')}
          text={t('Excel, CSV ou JSON : les colonnes sont reconnues, vous vérifiez avant d’importer.')}
          action={<Link to="/import" className={buttonClasses('secondary')}><Upload /> {t('Importer un fichier')}</Link>}
        />
        <Start
          title={t('Je pars de zéro')}
          text={t('Notez une entreprise repérée ou une candidature déjà envoyée.')}
          action={<Button onClick={onNew}><Plus /> {t('Nouvelle candidature')}</Button>}
        />
      </div>
    </Card>
  );
}
