import { t } from '@/lib/i18n';
import { PixelIcon, PixelText } from '../pixels';
import { TOWN } from '../texts';

/** Écran-titre. `done` : avancée de la construction, de 0 à 1. */
export function Loading({ done }: { done: number }) {
  return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-[#8fd0e8]" role="status">
      <div className="grid justify-items-center gap-6 px-6 text-center">
        <PixelIcon id="fox" className="g-stack size-24 sm:size-28" />
        <PixelText className="w-[min(34rem,84vw)] text-white">{TOWN}</PixelText>
        <p className="font-display text-lg font-semibold">{done < 0.9 ? t('On empile les cubes…') : t('On allume les lampadaires…')}</p>
        <div className="h-4 w-64 max-w-[70vw] border-3 border-(--g-ink) bg-white" aria-hidden><div className="h-full bg-(--g-orange) transition-[width] duration-200" style={{ width: `${Math.round(done * 100)}%` }} /></div>
      </div>
    </div>
  );
}
