import { Kbd } from '@/components/ui/misc';
import { t } from '@/lib/i18n';
import { FoldPanel } from './panel';

/** Un second raccourci, quand deux font la même chose. */
const SHORTCUTS: readonly [string[], string, string?][] = [
  [[t('Ctrl'), 'K'], t('Rechercher'), '/'],
  [['N'], t('Nouvelle candidature')],
  [[t('Ctrl'), 'S'], t('Enregistrer la fiche ouverte')],
  [[t('Échap')], t('Fermer le panneau')],
  [['←', '↓', '↑', '→'], t('Décider d’une offre (page Offres à trier)')],
  [['1', '…', '5'], t('Noter l’offre affichée (page Offres à trier)')],
  [['Z'], t('Annuler la dernière décision (page Offres à trier)')],
];

export function ShortcutsCard() {
  return (
    <FoldPanel id="raccourcis" title={t('Raccourcis clavier')}>
      <ul className="grid gap-y-2.5">
        {SHORTCUTS.map(([keys, label, other]) => (
          <li key={label} className="flex items-center gap-3 text-sm text-fg">
            <span className="flex w-28 shrink-0 items-center gap-1">
              {keys.map((k) => <Kbd key={k}>{k}</Kbd>)}
              {other && <>{t('ou')} <Kbd>{other}</Kbd></>}
            </span>{label}
          </li>
        ))}
      </ul>
    </FoldPanel>
  );
}
