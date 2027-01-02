import { toast } from 'sonner';
import { todayISO } from '@shared/dates';
import { t } from '@/lib/i18n';
import type { Engine } from '../../engine';
import type { Limit } from '../../play/types';
import { DUCKLINGS } from '../../quests';
import type { Action } from '../../world/zone';
import { PixelIcon } from '../pixels';
import { SCENTS, placeName } from '../texts';
import type { CityState, Moves } from './moves';
import type { CityEvents } from './use-engine';

const sayClosed = () => toast(t('L’autre île est encore fermée'), { id: 'bridge', icon: <PixelIcon id="lock" />, description: t('Elle garde les dossiers classés, et ouvre à la première candidature refusée ou abandonnée. Rien ne presse !') });

function sayLimit(why: Limit): void {
  if (why === 'bridge') sayClosed();
  else if (why === 'wind') toast(t('Le vent souffle trop fort au large. Demi-tour !'), { id: 'far', icon: <PixelIcon id="propeller" /> });
  else toast(t('L’eau est trop froide par là-bas. Demi-tour !'), { id: 'far', icon: <PixelIcon id="port" /> });
}

/** Le renard fait ce que l'invite proposait. */
function act(action: Action, spot: string, { engine, moves, data, layers }: { engine: Engine; moves: Moves } & Pick<CityState, 'data' | 'layers'>): void {
  switch (action.type) {
    case 'panel': moves.openPanel(action.panel); break;
    case 'talk': layers.push({ kind: 'talk', npc: action.npc, spot }); break;
    case 'reception': {
      layers.push({ kind: 'reception', company: action.company, spot });
      const phase = data.companyOf(action.company)?.phase;
      if (phase === 'offer' || phase === 'accepted') engine.celebrate('applied');
      break;
    }
    case 'application': layers.push({ kind: 'company', company: action.company, id: action.id, desk: action.id }); break;
    case 'offer':
      // Ces messages ont servi, et cacheraient l'offre.
      toast.dismiss('offers');
      toast.dismiss('star');
      layers.push({ kind: 'offer', id: action.id, found: action.kind });
      break;
    case 'plot': toast(t('Un coin de verdure, pour l’instant'), { id: `plot-${spot}`, icon: <PixelIcon id="key" />, description: t('Ajoutez une candidature puis une entreprise s’installera ici !') }); break;
    case 'bridge': sayClosed(); break;
    case 'bus': layers.push({ kind: 'bus', stop: action.stop }); break;
    case 'garage': toast(t('Le garage est vide'), { id: 'garage', icon: <PixelIcon id="car" />, description: t('Arrêtez-vous devant en voiture ou à vélo pour l’y ranger. Il y sera encore à votre retour.') }); break;
    case 'sleep':
      engine.count('naps');
      toast(t('Une bonne sieste, et tout va mieux.'), { id: 'sleep', icon: <PixelIcon id="bed" /> });
      break;
  }
}

export function eventsOf(engine: Engine, { save, change, data, layers, setDestination }: CityState, moves: Moves, openConsole: () => void): CityEvents {
  return {
    onAction: (action, spot) => act(action, spot, { engine, moves, data, layers }),
    onCommand: (command) => {
      if (command === 'console') openConsole();
      else if (command === 'menu' || command === 'map') layers.push({ kind: command });
      else if (command === 'view') moves.switchView();
      else if (command === 'rocket') moves.fire();
      else if (command === 'scent') moves.nextScent();
      else if (command === 'wheel') layers.push({ kind: 'wheel' });
      else if (command === 'new') moves.openPanel('new');
    },
    onGrapes: (index) => {
      const day = todayISO();
      change(({ grapes }) => ({ grapes: { day, found: grapes.day === day ? [...grapes.found, index] : [index], total: grapes.total + 1 } }));
    },
    onDuckling: (index) => {
      const found = [...new Set([...save.ducklings, index])];
      change({ ducklings: found });
      toast.success(found.length === DUCKLINGS ? t('Les cinq canetons sont réunis !') : t('Un caneton vous suit, {0} sur 5', found.length), { icon: <PixelIcon id="duckling" /> });
    },
    onStar: () => toast(t('Une étoile filante est tombée en ville'), { id: 'star', duration: 4000, icon: <PixelIcon id="star" />, description: t('Elle porte une offre. Suivez sa lumière avant le matin.') }),
    onShuffle: () => toast(t('Le vent a tourné'), { id: 'offers', icon: <PixelIcon id="wind" />, description: t('D’autres offres se cachent en ville.') }),
    onLost: (scent) => toast(SCENTS[scent].lost, { id: 'lost', icon: <PixelIcon id={SCENTS[scent].icon} /> }),
    onFar: sayLimit,
    onArrive: () => setDestination(null),
    onOpened: (company) => {
      toast(t('{0} ouvre ses portes en ville', placeName({ company }, data.companies)), {
        id: `opened-${company}`, icon: <PixelIcon id="folder" />, action: { label: t('Me guider'), onClick: () => moves.guide({ company }) },
      });
    },
    onGarage: (garage) => change({ garage }),
    onVisit: (place) => {
      const { search } = data;
      if (search === null || !('company' in place)) return;
      change(({ visited }) => (visited[search]?.includes(place.company) ? {} : { visited: { ...visited, [search]: [...(visited[search] ?? []), place.company] } }));
    },
  };
}
