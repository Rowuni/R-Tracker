import type { ReactNode } from 'react';
import type { Company } from '../../companies';
import { measure, spell, textBox, type IconId } from '../../core/bitmap';
import type { Industry } from '../../industries';
import { accentOf } from '../../models/industry-interiors';
import { PixelIcon } from '../pixels';

const INDUSTRY_ICONS: Readonly<Record<Industry, IconId>> = {
  tech: 'computer', telecom: 'antenna', finance: 'coin', health: 'health', energy: 'bolt', factory: 'workshop', aerospace: 'rocket',
  retail: 'shop', food: 'fork', media: 'film', education: 'school', public: 'columns', construction: 'helmet', transport: 'truck',
};
export const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
const INK = 0x151a26;
const luminance = (color: number): number => [16, 8, 0].reduce((sum, shift, i) => {
  const c = ((color >> shift) & 255) / 255;
  return sum + (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i];
}, 0);
/** Blanc tant qu'il se lit en grandes lettres sur cette couleur (contraste de 3), encre sinon. */
export const inkOn = (color: number): number => (1.05 / (luminance(color) + 0.05) >= 3 ? 0xffffff : INK);

const initials = (name: string): string => name.split(/[\s\-&.,'’]+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase() || '?';

/** Quelques lettres en carrés, dans un cadre. */
export function Emblem({ text, color, children }: { text: string; color: number; children?: ReactNode }) {
  const { height, below } = textBox([text]);
  const side = Math.max(measure(text), height) + 2;
  return (
    <span aria-hidden className="relative mr-1.5 mb-1.5 shrink-0">
      <span className="block size-20 border-4 border-(--g-ink) bg-white p-1">
        <svg viewBox={`${(measure(text) - side) / 2} ${(height - side) / 2} ${side} ${side}`} className="size-full" shapeRendering="crispEdges" fill={css(color)}>
          {spell(text).map(({ x, y, length }) => <rect key={`${x}:${y}`} x={x} y={height - 1 - y - below} width={length} height={1} />)}
        </svg>
      </span>
      {children}
    </span>
  );
}

/** Blason de l'entreprise : ses initiales à ses couleurs, et son secteur. Aucun vrai logo n'est repris. */
export function Crest({ company }: { company: Company }) {
  const accent = accentOf(company);
  return (
    <Emblem text={initials(company.name)} color={luminance(accent) > 0.6 ? INK : accent}>
      {company.industry && <span className="absolute -right-2.5 -bottom-2.5 border-3 border-(--g-ink) bg-(--g-paper) p-0.5"><PixelIcon id={INDUSTRY_ICONS[company.industry]} className="size-6" /></span>}
    </Emblem>
  );
}
