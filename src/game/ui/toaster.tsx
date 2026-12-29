import { Toaster } from 'sonner';
import { t } from '@/lib/i18n';
import '../game.css';
import { PixelIcon } from './pixels';

/** Annonces du jeu, et des pages ouvertes dans le jeu : en haut au milieu, sur un écriteau. */
export default function GameToaster() {
  return (
    <Toaster
      className="game game-toaster"
      position="top-center"
      offset={{ top: 'calc(var(--titlebar) + 20px)' }}
      mobileOffset={{ top: 'calc(var(--titlebar) + 12px)' }}
      visibleToasts={3}
      gap={16}
      containerAriaLabel={t('Annonces')}
      icons={{ success: <PixelIcon id="check" />, info: <PixelIcon id="fox" />, error: <PixelIcon id="alert" />, warning: <PixelIcon id="bell" /> }}
      toastOptions={{ unstyled: true, className: 'g-toast', classNames: { title: 'g-toast-title', description: 'g-toast-text', icon: 'g-toast-icon', actionButton: 'g-btn g-btn-main g-btn-small', cancelButton: 'g-btn g-btn-small' } }}
    />
  );
}
