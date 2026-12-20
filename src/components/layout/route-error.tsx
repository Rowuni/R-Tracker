import { RotateCw, ServerCrash } from 'lucide-react';
import { useEffect } from 'react';
import { useRouteError } from 'react-router';
import { t } from '@/lib/i18n';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/misc';
import { WindowFrame } from './title-bar';

/** Cas courant : application mise à jour, onglet resté ouvert. Recharger suffit. */
export function RouteError() {
  const error = useRouteError();
  useEffect(() => console.error('[affichage]', error), [error]);
  return (
    <WindowFrame>
      <EmptyState
        className="h-full"
        icon={<ServerCrash />}
        title={t('Cette page n’a pas pu s’afficher')}
        description={t('L’application a peut-être été mise à jour entre-temps. Rechargez la page pour continuer.')}
        action={<Button variant="primary" onClick={() => window.location.reload()}><RotateCw /> {t('Recharger')}</Button>}
      />
    </WindowFrame>
  );
}
