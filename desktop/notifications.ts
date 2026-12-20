import type { Notification, SendNotification } from '../server/notify';

export interface NotificationLike {
  on(event: 'click' | 'close' | 'failed', listener: () => void): unknown;
  show(): void;
}

export interface ElectronNotifierDeps {
  supported: () => boolean;
  create: (options: { title: string; body: string }) => NotificationLike;
  /** Affiche la fenêtre sur cette page. */
  open: (url: string) => void;
}

export interface ElectronNotifier {
  send: SendNotification;
  /** Notifications encore affichées. */
  pending(): number;
}

/** Au nom de R-Tracker, et non de PowerShell : le raccourci de l'installateur porte son identifiant. */
export function createElectronNotifier({ supported, create, open }: ElectronNotifierDeps): ElectronNotifier {
  // Une notification oubliée par le ramasse-miettes ne réagit plus au clic.
  const alive = new Set<NotificationLike>();

  return {
    async send({ title, body, url }: Notification): Promise<boolean> {
      if (!supported()) return false;
      const notification = create({ title, body });
      const forget = () => alive.delete(notification);
      notification.on('click', () => {
        forget();
        open(url);
      });
      notification.on('close', forget);
      notification.on('failed', forget);
      alive.add(notification);
      notification.show();
      return true;
    },
    pending: () => alive.size,
  };
}
