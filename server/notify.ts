import { spawn } from 'node:child_process';
import { windowsProgram } from './windows';

export interface Notification {
  title: string;
  body: string;
  /** Adresse ouverte d'un clic sur la notification (Windows). */
  url: string;
}

export type SendNotification = (notification: Notification) => Promise<boolean>;

/** Identifiant d'application de Windows PowerShell : Windows n'affiche que les notifications d'une application connue. */
const POWERSHELL_APP_ID = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe';

/** Échappe le texte d'un document XML ; `escapeMarkup` seul suffit au balisage de notify-send. */
export const escapeMarkup = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const xml = (text: string) => escapeMarkup(text).replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/**
 * Script PowerShell d'une notification Windows. Le XML y figure en base64 : aucun texte ne peut refermer sa chaîne,
 * pas même une apostrophe typographique (‘ ’ ‚ ‛), que PowerShell prend aussi pour un délimiteur.
 */
export function windowsToastScript({ title, body, url }: Notification): string {
  const toast =
    `<toast activationType="protocol" launch="${xml(url)}"><visual><binding template="ToastGeneric">` +
    `<text>${xml(title)}</text><text>${xml(body)}</text></binding></visual></toast>`;
  return [
    "$ErrorActionPreference = 'Stop'",
    '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null',
    '[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom, ContentType = WindowsRuntime] > $null',
    '$xml = New-Object Windows.Data.Xml.Dom.XmlDocument',
    `$xml.LoadXml([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(toast, 'utf8').toString('base64')}')))`,
    '$toast = [Windows.UI.Notifications.ToastNotification]::new($xml)',
    `[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('${POWERSHELL_APP_ID}').Show($toast)`,
  ].join('\n');
}

/** Commande qui affiche la notification sur ce système. */
export function notificationCommand(notification: Notification, platform: NodeJS.Platform): [string, string[]] | null {
  const { title, body } = notification;
  if (platform === 'win32') {
    const encoded = Buffer.from(windowsToastScript(notification), 'utf16le').toString('base64');
    return [windowsProgram('System32\\WindowsPowerShell\\v1.0\\powershell.exe'), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded]];
  }
  if (platform === 'darwin') {
    // Textes passés en arguments du script, jamais insérés dans son code.
    const script = ['on run argv', 'display notification (item 2 of argv) with title (item 1 of argv)', 'end run'];
    return ['osascript', [...script.flatMap((line) => ['-e', line]), title, body]];
  }
  // « -- » : un texte commençant par « - » n'est pas une option ; le corps est échappé, notify-send y lit un balisage (liens…).
  if (platform === 'linux') return ['notify-send', ['--app-name=R-Tracker', '--', title, escapeMarkup(body)]];
  return null;
}

export function notificationsSupported(platform: NodeJS.Platform = process.platform): boolean {
  return ['win32', 'darwin', 'linux'].includes(platform);
}

/** Affiche une notification du système ; faux si elle n'a pas pu l'être (commande absente, refus…). */
export function createSystemNotifier(platform: NodeJS.Platform = process.platform): SendNotification {
  return (notification) =>
    new Promise((resolve) => {
      const command = notificationCommand(notification, platform);
      if (!command) return resolve(false);
      try {
        const child = spawn(command[0], command[1], { stdio: 'ignore', windowsHide: true });
        const timer = setTimeout(() => {
          child.kill();
          resolve(false);
        }, 15_000);
        child.on('error', () => {
          clearTimeout(timer);
          resolve(false);
        });
        child.on('exit', (code) => {
          clearTimeout(timer);
          resolve(code === 0);
        });
      } catch {
        resolve(false);
      }
    });
}
