import { Compass } from 'lucide-react';
import { Link } from 'react-router';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/misc';
import { t } from '@/lib/i18n';

export function NotFoundPage() {
  return (
    <EmptyState
      className="h-full"
      icon={<Compass />}
      title={t('Page introuvable')}
      description={t('Cette page n’existe pas.')}
      action={<Link to="/" className={buttonClasses('primary')}>{t('Retour au tableau de bord')}</Link>}
    />
  );
}
