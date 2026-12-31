import { useCallback, useEffect, useState } from 'react';
import { loadSave, updateSave, type Save } from '../../save';

export type ChangeSave = (patch: Partial<Save> | ((save: Save) => Partial<Save>)) => void;

/** La partie en cours, enregistrée à chaque changement. */
export function useSave(): readonly [Save, ChangeSave] {
  const [save, setSave] = useState<Save>(loadSave);
  useEffect(() => {
    // Terrains, pont, position et compteurs s'enregistrent à part, sans redessiner l'interface.
    const { lots: _lots, sizes: _sizes, position: _position, opened: _opened, tally: _tally, ...rest } = save;
    updateSave(rest);
  }, [save]);
  const change = useCallback<ChangeSave>((patch) => setSave((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) })), []);
  return [save, change];
}
