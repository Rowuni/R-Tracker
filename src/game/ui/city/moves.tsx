import { toast } from 'sonner';
import type { Application } from '@shared/schema';
import { t } from '@/lib/i18n';
import type { Device } from '../../core/pad';
import type { Engine } from '../../engine';
import type { QuestId, Target } from '../../quests';
import { SCENTS, buy, keepWhereabouts, type Save, type Scent, type Ware } from '../../save';
import type { PanelId } from '../../world/zone';
import { signOf } from '../device';
import type { Choice } from '../dialogues';
import { PixelIcon } from '../pixels';
import { HAT_NAMES, targetName, wareText } from '../texts';
import { hasBrowser } from '../web-view';
import { pageLayer, panelLayer } from './layers';
import type { CityData } from './use-city-data';
import type { Layers } from './use-layers';
import type { ChangeSave } from './use-save';

/** Ce que partagent les écrans de la ville. */
export interface CityState {
  save: Save;
  change: ChangeSave;
  data: CityData;
  layers: Layers;
  device: Device;
  /** Lieu choisi sur le plan : il passe avant l'objectif suivi, jusqu'à l'arrivée. */
  setDestination: (target: Target | null) => void;
}

/** Ce que le joueur peut faire, d'où qu'il le demande : un écran, une touche ou un habitant. */
export interface Moves {
  openPanel: (panel: PanelId) => void;
  openSheet: (id: string) => void;
  apply: (application: Application) => void;
  guide: (target: Target) => void;
  track: (id: QuestId | null) => void;
  travel: (target: Target) => void;
  switchView: () => void;
  /** Le flair cherche autre chose. */
  nextScent: () => void;
  setScent: (scent: Scent) => void;
  fire: () => void;
  purchase: (ware: Ware) => void;
  choose: (choice: Choice) => void;
}

function announcePurchase({ id }: Ware, { save, device }: Pick<CityState, 'save' | 'device'>): void {
  if (id === 'rocket') {
    toast.success(t('Trois fusées en poche !'), { icon: <PixelIcon id="rocket" />, description: t('Sortez, et appuyez sur {0} pour en tirer une.', signOf('rocket', save.keys, device)) });
    return;
  }
  const title = t('{0}, c’est à vous !', wareText(id).name);
  if (id === 'hat-propeller') toast.success(title, { duration: 9000, icon: <PixelIcon id="propeller" />, description: t('Dehors, appuyez deux fois sur {0} pour vous envoler.', signOf('jump', save.keys, device)) });
  else toast.success(title, { icon: <PixelIcon id="shop" /> });
}

export function movesOf(engine: Engine | null, city: CityState): Moves {
  const { save, change, data, layers, setDestination } = city;
  const openPanel = (panel: PanelId) => {
    // Les derniers pas comptent aussi.
    if (panel === 'stats' && engine) keepWhereabouts(engine);
    const layer = panelLayer(panel);
    if (layer) layers.push(layer);
  };
  const guide = (target: Target) => {
    setDestination(target);
    toast.info(t('Suivez la traînée jaune jusqu’à {0}', targetName(target, data.companies)), { id: 'guide' });
  };
  const track = (id: QuestId | null) => {
    setDestination(null);
    change({ tracked: id });
  };
  const takeGift = () => {
    change({ gift: true, hat: 'mandarin' });
    engine?.celebrate('small');
    toast.success(t('Nouveau dans votre garde-robe, {0}', HAT_NAMES.mandarin), { icon: <PixelIcon id="wardrobe" /> });
  };
  return {
    openPanel, guide, track,
    openSheet: (id) => layers.push(pageLayer(`/fiche?app=${encodeURIComponent(id)}`)),
    apply: ({ id, url }) => {
      if (hasBrowser()) layers.push({ kind: 'browser', url, applicationId: id });
      else window.open(url, '_blank', 'noopener,noreferrer');
    },
    travel: (target) => {
      const spot = engine?.locate(target);
      if (spot) engine?.travel(spot);
      layers.reset();
    },
    switchView: () => change(({ view }) => ({ view: view === 'iso' ? 'follow' : 'iso' })),
    nextScent: () => change(({ scent }) => ({ scent: SCENTS[(SCENTS.indexOf(scent) + 1) % SCENTS.length] })),
    setScent: (scent) => change({ scent }),
    fire: () => {
      const say = (text: string) => toast(text, { id: 'rocket', icon: <PixelIcon id="rocket" /> });
      if (save.rockets === 0) say(t('Plus de fusée. Châtaigne en vend au marché, sur l’allée de la mer.'));
      else if (engine?.fireworks(1)) {
        engine.count('rockets');
        change(({ rockets }) => ({ rockets: Math.max(0, rockets - 1) }));
      }
      else say(t('Dehors, plutôt. Une fusée, ça se tire sous le ciel.'));
    },
    purchase: (ware) => {
      const patch = buy(save, ware);
      if (!patch) return;
      change(patch);
      engine?.audio.play('pick');
      announcePurchase(ware, city);
    },
    choose: ({ do: next }) => {
      layers.pop();
      if (next === null || 'skip' in next) return;
      if ('panel' in next) openPanel(next.panel);
      else if ('guide' in next) guide(next.guide);
      else if ('track' in next) track(next.track);
      else if ('gift' in next) takeGift();
      else layers.push({ kind: 'company', ...next, desk: next.id });
    },
  };
}
