/** Identique sur les trois systèmes ; affiché dans les paramètres (src/components/settings/call-shortcut.tsx). */
export const CALL_ACCELERATOR = 'Control+Alt+R';

/** Événement reçu par la page (src/components/call/call-dialog.tsx) ; vrai si elle l'a pris en charge. */
const OPEN_CALL = "!window.dispatchEvent(new Event('r-tracker:call', { cancelable: true }))";

/** Adresse qui ouvre la page directement sur la fenêtre d'appel. */
export const CALL_PATH = '/?appel=1';

interface Registry {
  register(accelerator: string, run: () => void): boolean;
  unregister(accelerator: string): void;
}

/** Rend vrai si le raccourci est dans l'état demandé : un autre programme peut déjà l'utiliser. */
export function createCallShortcut(registry: Registry, open: () => void) {
  let registered = false;
  return {
    set(enabled: boolean): boolean {
      if (enabled === registered) return true;
      if (enabled) {
        try {
          registered = registry.register(CALL_ACCELERATOR, open);
        } catch {
          registered = false;
        }
        return registered;
      }
      registry.unregister(CALL_ACCELERATOR);
      registered = false;
      return true;
    },
  };
}

interface CallPage {
  isLoading(): boolean;
  executeJavaScript(code: string): Promise<unknown>;
}

/** Sans recharger la page : une fiche en cours de saisie serait perdue. Faux si la page n'est pas encore là. */
export async function openCallIn(page: CallPage): Promise<boolean> {
  if (page.isLoading()) return false;
  try {
    return (await page.executeJavaScript(OPEN_CALL)) === true;
  } catch {
    return false;
  }
}
