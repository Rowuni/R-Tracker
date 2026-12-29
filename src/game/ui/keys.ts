import { LANG, t } from '@/lib/i18n';
import { keyLabel } from '../core/keys';

/** Clavier de l'ordinateur, que seuls certains navigateurs décrivent. */
interface KeyboardLayout {
  getLayoutMap?(): Promise<ReadonlyMap<string, string>>;
}

let printed: ReadonlyMap<string, string> | null = null;

/** À attendre avant d'afficher le jeu : les touches portent alors leur vrai nom. */
export async function readKeyboard(): Promise<void> {
  try {
    printed = (await (navigator as Navigator & { keyboard?: KeyboardLayout }).keyboard?.getLayoutMap?.()) ?? null;
  } catch {
    printed = null;
  }
}

const NAMED: Readonly<Record<string, string>> = { Space: t('Espace'), ShiftLeft: t('Maj'), Backspace: t('Retour arrière'), Delete: t('Suppr'), Insert: t('Inser') };

/** Nom d'une touche, tel qu'il est écrit dessus. */
export const labelOf = (code: string): string => NAMED[code] ?? keyLabel(code, printed, LANG === 'fr');
