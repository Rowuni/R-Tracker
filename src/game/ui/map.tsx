import { Bus, MapPin } from 'lucide-react';
import { useMemo, useState } from 'react';
import { normalizeText } from '@shared/text';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { usePipeline } from '@/lib/queries';
import type { Company } from '../companies';
import type { Engine } from '../engine';
import type { Target } from '../quests';
import { MARKET } from '../world/hub/plaza';
import { SERVICE_SITES } from '../world/layout';
import { PHASE_ICONS, TONE_COLORS } from '../world/tones';
import { Atlas, type Stop } from './atlas';
import { PORT_MARK, companyMarks, css } from './map-paint';
import { PixelIcon } from './pixels';
import { FAR_CLOSED, FAR_HINT, FAR_NAME, MARKET_HINT, MARKET_NAME, PORT_HINT, PORT_NAME, SERVICE_HINTS, SERVICE_NAMES } from './texts';

/** Lieux listés d'un coup : au-delà, la recherche va plus vite. */
const LISTED = 80;
/** Fond des lieux de la ville ; une entreprise a la couleur de sa colonne. */
const CREAM = 0xfff8ea;

interface TownMapProps {
  engine: Engine;
  companies: readonly Company[];
  lots: Readonly<Record<string, number>>;
  onTravel: (target: Target) => void;
  onGuide: (target: Target) => void;
}

/** Tout ce que montre le plan : les lieux de la ville, puis les entreprises. */
function useStops({ engine: { layout, open }, companies, lots }: Pick<TownMapProps, 'engine' | 'companies' | 'lots'>): readonly Stop[] {
  const pipeline = usePipeline();
  return useMemo(() => {
    const places: Omit<Stop, 'text'>[] = [
      ...SERVICE_SITES.map(({ id, x, z, yaw }) => ({ key: id, name: SERVICE_NAMES[id], hint: SERVICE_HINTS[id], icon: id, target: { service: id }, x: x - Math.sin(yaw) * 5, z: z - Math.cos(yaw) * 5, color: CREAM })),
      { key: 'port', name: PORT_NAME, hint: PORT_HINT, icon: 'port', target: { spot: 'port' }, ...PORT_MARK, color: CREAM },
      { key: 'market', name: MARKET_NAME, hint: MARKET_HINT, icon: 'shop', target: { spot: 'market' }, ...MARKET, color: CREAM },
      { key: 'far', name: FAR_NAME, hint: open ? FAR_HINT : FAR_CLOSED, icon: open ? 'bridge' : 'lock', locked: !open, target: { spot: 'far' }, x: layout.bridge.x, z: layout.bridge.z, color: CREAM },
      ...companyMarks(companies, lots, layout).map(({ company, ...mark }) => ({
        ...mark, key: `c-${company.key}`, name: company.name, icon: PHASE_ICONS[company.phase], target: { company: company.key }, status: company.status,
        hint: [pipeline.get(company.status).label, t('Rue {0}', company.place.label), ...[...company.applications, ...company.rejected, ...company.abandoned].slice(0, 6).map((a) => a.position)].filter(Boolean).join(' · '),
      })),
    ];
    return places.map((place) => ({ ...place, text: normalizeText(`${place.name} ${place.hint}`) }));
  }, [companies, lots, layout, open, pipeline]);
}

export function TownMap({ engine, companies, lots, onTravel, onGuide }: TownMapProps) {
  const [query, setQuery] = useState('');
  const [hovered, setHovered] = useState<string | null>(null);
  const [column, setColumn] = useState<string | null>(null);
  const stops = useStops({ engine, companies, lots });
  const wanted = normalizeText(query);
  const shown = useMemo(() => stops.filter((s) => (column === null || s.status === column) && (wanted === '' || s.text.includes(wanted))), [stops, wanted, column]);
  return (
    <div className="flex min-h-0 flex-1 max-sm:flex-col">
      <Atlas engine={engine} stops={stops} shown={shown} hovered={hovered} onHover={setHovered} onTravel={onTravel} />
      <div className="flex min-h-0 flex-1 flex-col border-(--g-ink) max-sm:border-t-3 sm:max-w-88 sm:border-l-3">
        <div className="space-y-2 p-3">
          <input className="g-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Chercher une entreprise')} aria-label={t('Chercher une entreprise')} />
          <Legend stops={stops} column={column} onColumn={setColumn} />
        </div>
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3">
          {shown.length === 0 && <li className="py-6 text-center text-sm">{t('Aucun lieu ne correspond.')}</li>}
          {shown.slice(0, LISTED).map((s) => <StopRow key={s.key} stop={s} hovered={hovered === s.key} onHover={setHovered} onGuide={onGuide} onTravel={onTravel} />)}
          {shown.length > LISTED && <li className="py-3 text-center text-sm text-(--g-dim)">{t('Et {0} autres. Cherchez par nom.', shown.length - LISTED)}</li>}
        </ul>
      </div>
    </div>
  );
}

/** Les colonnes de la personne, avec leurs couleurs et leur nombre d'entreprises ; en choisir une cache les autres. */
function Legend({ stops, column, onColumn }: { stops: readonly Stop[]; column: string | null; onColumn: (id: string | null) => void }) {
  const pipeline = usePipeline();
  const columns = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { status } of stops) if (status !== undefined) counts.set(status, (counts.get(status) ?? 0) + 1);
    return [...counts].map(([id, count]) => ({ ...pipeline.get(id), id, count })).sort((a, b) => pipeline.rank(a.id) - pipeline.rank(b.id));
  }, [stops, pipeline]);
  if (columns.length === 0) return null;
  return (
    <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto" role="group" aria-label={t('Colonnes de votre pipeline')}>
      {columns.map(({ id, label, tone, phase, count }) => (
        <button key={id} type="button" aria-pressed={column === id} onClick={() => onColumn(column === id ? null : id)} title={t('Ne montrer que {0}', label)} className={cn('flex max-w-full items-center gap-1.5 border-2 px-1.5 py-0.5 text-xs font-semibold', column === id ? 'border-(--g-ink) bg-white' : 'border-(--g-line) hover:bg-(--g-soft)')}>
          <span aria-hidden className="grid size-4.5 shrink-0 place-items-center" style={{ background: css(TONE_COLORS[tone]) }}><PixelIcon id={PHASE_ICONS[phase]} className="size-4" /></span>
          <span className="truncate">{label}</span> <span className="tabular-nums text-(--g-dim)">{count}</span>
        </button>
      ))}
    </div>
  );
}

interface StopRowProps extends Pick<TownMapProps, 'onTravel' | 'onGuide'> {
  stop: Stop;
  hovered: boolean;
  onHover: (key: string | null) => void;
}

function StopRow({ stop: { key, name, hint, icon, color, locked, target }, hovered, onHover, onTravel, onGuide }: StopRowProps) {
  return (
    <li onMouseEnter={() => onHover(key)} onMouseLeave={() => onHover(null)} className={cn('flex items-center gap-2 p-2', hovered && 'bg-(--g-soft)')}>
      <span aria-hidden className="grid size-8 shrink-0 place-items-center border-2 border-(--g-ink)" style={{ background: css(color) }}><PixelIcon id={icon} className="size-6" /></span>
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{name}</p><p className="truncate text-xs text-(--g-dim)">{hint}</p></div>
      {!locked && (
        <>
          <button type="button" className="g-btn g-btn-small g-btn-icon !w-8" onClick={() => onGuide(target)} aria-label={t('Me guider vers {0}', name)} title={t('Me guider')}><MapPin /></button>
          <button type="button" className="g-btn g-btn-small g-btn-icon !w-8" onClick={() => onTravel(target)} aria-label={t('Prendre le bus vers {0}', name)} title={t('Prendre le bus')}><Bus /></button>
        </>
      )}
    </li>
  );
}
