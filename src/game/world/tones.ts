import type { Phase, Tone } from '@shared/pipeline';
import type { IconId } from '../core/bitmap';

/** Couleur des pancartes : celle de la colonne dans le pipeline. */
export const TONE_COLORS: Readonly<Record<Tone, number>> = {
  amber: 0xf5b301, orange: 0xf97316, rose: 0xf43f5e, fuchsia: 0xd946ef, violet: 0x8b5cf6, indigo: 0x6366f1,
  blue: 0x3b82f6, sky: 0x0ea5e9, teal: 0x14b8a6, emerald: 0x10b981, lime: 0x84cc16, zinc: 0x8b8b94,
};

/** Dessin des pancartes : où en est la candidature. */
export const PHASE_ICONS: Readonly<Record<Phase, IconId>> = {
  prospect: 'pencil', sent: 'ready', responded: 'post', interview: 'interview', offer: 'gift', accepted: 'hall', ghosted: 'ghost', rejected: 'cross', withdrawn: 'leave',
};
