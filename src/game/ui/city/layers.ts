import { t } from '@/lib/i18n';
import type { OfferKind } from '../../offers';
import type { View } from '../../play/types';
import type { StopId } from '../../world/buses';
import type { NpcId, PanelId } from '../../world/zone';
import type { Folder } from '../dialogues';
import { PANEL_NAMES } from '../texts';

/** Pages et panneaux empilés : ouvrir une annonce depuis un dossier y ramène ensuite. */
export type Layer =
  | { kind: 'app'; path: string; title: string; panel?: PanelId }
  | { kind: 'browser'; url?: string; applicationId?: string }
  /** `desk` : le bureau où le dossier s'est ouvert ; en choisir un autre n'en change pas. */
  | { kind: 'company'; company: string; id?: string; desk?: string; folder?: Folder }
  | { kind: 'talk'; npc: NpcId; spot: string }
  | { kind: 'reception'; company: string; spot: string }
  | { kind: 'bus'; stop: StopId }
  /** Une offre à trier ; `found` : ce qui la portait. */
  | { kind: 'offer'; id: string; found: OfferKind }
  | { kind: 'post' | 'ready' | 'wardrobe' | 'trophies' | 'training' | 'stats' | 'map' | 'menu' | 'intro' | 'outro' | 'shop' | 'report' | 'wheel' };

/** Ceux qui s'affichent dans le décor ; les autres passent par-dessus. */
const PAGE_KINDS: ReadonlySet<Layer['kind']> = new Set(['app', 'browser', 'company', 'post', 'ready', 'training', 'stats', 'map']);
export const isPage = (layer: Layer | undefined): boolean => layer !== undefined && PAGE_KINDS.has(layer.kind);

/** Où regarder : la page du dessus reste sur la surface où la première s'est ouverte. */
export function viewOf(layers: readonly Layer[]): View | null {
  const top = layers.at(-1);
  if (!top) return null;
  if (top.kind === 'talk' || top.kind === 'reception') return { kind: 'talk', spot: top.spot };
  if (top.kind === 'wardrobe' || top.kind === 'shop') return { kind: 'self' };
  if (top.kind === 'trophies') return { kind: 'shelf' };
  if (!isPage(top)) return null;
  for (const layer of [...layers].reverse()) {
    if (layer.kind === 'app' && layer.panel) return { kind: 'page', panel: layer.panel };
    if (layer.kind === 'company') return { kind: 'page', application: layer.desk };
    if (layer.kind === 'post' || layer.kind === 'ready' || layer.kind === 'training' || layer.kind === 'stats') return { kind: 'page', panel: layer.kind };
    if (layer.kind === 'browser' && layer.url === undefined) return { kind: 'page', panel: 'browser' };
  }
  return { kind: 'page' };
}

const PATHS: Partial<Record<PanelId, string>> = {
  pipeline: '/pipeline', list: '/candidatures', dashboard: '/', triage: '/tri', assistant: '/assistant', new: '/fiche?app=new',
  import: '/import', export: '/import?vue=export', backup: '/parametres#sauvegardes', settings: '/parametres', about: '/a-propos',
};
export const PATH_TITLES: Readonly<Record<string, string>> = {
  '/pipeline': PANEL_NAMES.pipeline, '/candidatures': PANEL_NAMES.list, '/': PANEL_NAMES.dashboard, '/tri': PANEL_NAMES.triage, '/assistant': PANEL_NAMES.assistant,
  '/statistiques': PANEL_NAMES.stats, '/import': PANEL_NAMES.import, '/parametres': PANEL_NAMES.settings, '/a-propos': PANEL_NAMES.about, '/fiche': t('Fiche'),
};

/** Une page de R-Tracker. */
export const pageLayer = (path: string, panel?: PanelId): Layer => ({ kind: 'app', path, panel, title: PATH_TITLES[path.split(/[?#]/)[0]] ?? '' });

/** Ce qu'ouvre un panneau de la ville ; null s'il n'ouvre rien. */
export function panelLayer(panel: PanelId): Layer | null {
  const path = PATHS[panel];
  if (path !== undefined) return pageLayer(path, panel);
  return panel === 'browser' || panel === 'post' || panel === 'ready' || panel === 'wardrobe' || panel === 'trophies' || panel === 'training' || panel === 'stats' || panel === 'shop' ? { kind: panel } : null;
}
