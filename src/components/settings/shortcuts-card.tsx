import { Kbd } from '@/components/ui/misc';
import { t } from '@/lib/i18n';
import { FoldPanel } from './panel';

const SHORTCUTS: readonly [string[], string][] = [
  [[t('Ctrl'), 'K'], t('Rechercher / palette de commandes')],
  [['/'], t('Rechercher')],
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
        {SHORTCUTS.map(([keys, label]) => (
          <li key={label} className="flex items-center gap-3 text-sm text-fg">
            <span className="flex w-24 shrink-0 gap-1">{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>{label}
          </li>
        ))}
      </ul>
    </FoldPanel>
  );
}
