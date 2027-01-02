import { useCallback, type ReactNode } from 'react';
import { normalizeText } from '@shared/text';
import { t } from '@/lib/i18n';
import type { Engine } from '../../engine';
import { purse, type Save } from '../../save';
import type { NpcId } from '../../world/zone';
import { signOf } from '../device';
import { dialogueFor, receptionDialogue, type Choice, type Dialogue } from '../dialogues';
import { DialogueBox } from '../hud';
import { OfferPanel } from '../offer';
import { BusPanel, Shop, Trophies, Wardrobe } from '../panels';
import { ReportPanel } from '../report';
import { OFFER_TITLES, PANEL_NAMES, TOWN } from '../texts';
import { Panel } from '../window';
import { ScentWheel } from '../scent-wheel';
import type { Layer } from './layers';
import type { CityState } from './moves';
import { PauseMenu } from './pause-menu';
import type { OverlayProps } from './screens';

const INTRO: Dialogue = {
  name: t('Bienvenue à {0}', TOWN),
  lines: [
    t('Vous êtes un renard curieux et malin, et vous finissez toujours par trouver. Cette ville, c’est votre recherche. Chaque entreprise que vous suivez y a son immeuble, dans la rue de sa ville, et la pancarte au-dessus montre où en est votre candidature.'),
    t('Je vous fais visiter ? Deux minutes, le temps de vous dégourdir les pattes.'),
  ],
  choices: [{ label: t('Commencer la visite'), do: null }, { label: t('Je me débrouille'), do: { skip: true } }],
};
const OUTRO: Dialogue = {
  name: t('La ville est à vous'),
  lines: [
    t('Le centre d’emploi sert à attraper des offres, la Poste à relancer, le café à s’entraîner, et votre maison à tout ranger. Touchez un objectif, en haut à gauche, et la traînée jaune vous y mène.'),
    t('Croquez des raisins, Châtaigne les échange au marché. Les voitures garées se conduisent. Au bout du pont, une île garde les dossiers classés, et n’ouvre qu’au premier refus ou abandon. Voici cinq grappes pour commencer !'),
  ],
  choices: [{ label: t('C’est parti !'), do: null }],
};

/** Ce que dit un habitant, selon où en est la recherche. */
function talkTo(npc: NpcId, { save, data, device }: CityState): Dialogue {
  const { quests, progress, waiting, rooms, due, applications } = data;
  return dialogueFor(npc, {
    quests, progress, waiting, ready: rooms.ready, due, applications: applications.length,
    grapes: save.grapes.total, ducklings: save.ducklings.length, gift: save.gift, purse: purse(save),
    keys: { map: signOf('map', save.keys, device), sniff: signOf('sniff', save.keys, device), view: signOf('view', save.keys, device) },
  });
}

/** Dialogue ou petit panneau, par-dessus la ville. */
export function CityOverlay({ layer, city, moves, engine, tour, onQuit }: OverlayProps & { layer: Layer }) {
  const { save, change, data, layers } = city;
  const look = useCallback((id: string | null) => engine.highlight(id), [engine]);
  const speak = (dialogue: Dialogue, onChoice: (choice: Choice) => void) => <DialogueBox keys={save.keys} dialogue={dialogue} onChoice={onChoice} onLetter={() => engine.audio.play('talk')} />;
  const side = (title: string, content: ReactNode) => <Panel place="side" title={title} onClose={layers.pop}>{content}</Panel>;
  switch (layer.kind) {
    case 'talk': return speak(talkTo(layer.npc, city), moves.choose);
    case 'reception': {
      const company = data.companyOf(layer.company);
      return company && speak(receptionDialogue(company, data.labelOf, data.titleOf), moves.choose);
    }
    case 'intro': return speak(INTRO, (choice) => tour.closeIntro(choice.do === null));
    case 'outro': return speak(OUTRO, tour.closeOutro);
    case 'wardrobe': return side(PANEL_NAMES.wardrobe, <Wardrobe save={save} level={data.progress?.level ?? 1} onWear={change} />);
    case 'shop': return side(PANEL_NAMES.shop, <Shop save={save} onBuy={moves.purchase} />);
    case 'trophies': return side(PANEL_NAMES.trophies, <Trophies progress={data.progress} onLook={look} />);
    case 'bus': {
      const go: Parameters<typeof BusPanel>[0]['onGo'] = (stop) => {
        layers.reset();
        engine.takeBus(stop);
      };
      return side(t('Prochain départ'), <BusPanel from={layer.stop} open={engine.open} onGo={go} onMap={() => layers.reset({ kind: 'map' })} />);
    }
    case 'offer': {
      const app = data.applications.find(({ id }) => id === layer.id);
      const company = app && data.companyOf(normalizeText(app.company) || app.company);
      if (!app || !company) return null;
      const sorted = (kept: boolean) => {
        engine.count('offers');
        if (kept) engine.celebrate('small');
      };
      return (
        <Panel title={OFFER_TITLES[layer.found]} onClose={layers.pop}>
          <OfferPanel app={app} company={company} onApply={moves.apply} onSheet={moves.openSheet} onSorted={sorted} onClose={layers.pop} />
        </Panel>
      );
    }
    case 'wheel': return <ScentWheel scent={save.scent} keys={save.keys} onPick={moves.setScent} onClose={layers.pop} />;
    case 'report': return <Panel title={t('Signaler un bug')} onClose={layers.pop}><ReportPanel details={technical(engine, save)} /></Panel>;
    case 'menu':
      return (
        <Panel title={t('Pause')} onClose={layers.pop}>
          <PauseMenu save={save} onChange={change} onView={moves.switchView} onResume={layers.pop} onHome={() => moves.travel({ service: 'home' })} onQuit={onQuit} onReport={() => layers.push({ kind: 'report' })} />
        </Panel>
      );
    default: return null;
  }
}

/** Ce qui aide à comprendre un bug, sans rien dire du suivi. */
function technical(engine: Engine, save: Save): string {
  const { fps, low, position: { x, y, z }, calls, triangles, pixels } = engine.stats();
  return [
    `${fps.toFixed(0)} FPS (1 % : ${low.toFixed(0)}), ${calls} appels, ${triangles} triangles, ratio ${pixels.toFixed(2)}`,
    `${window.innerWidth} x ${window.innerHeight}, vue ${save.view}, ombres ${save.shadows ? 'oui' : 'non'}, ${engine.inside ? 'dans un bâtiment' : `en ${x.toFixed(0)} ${y.toFixed(0)} ${z.toFixed(0)}`}`,
    engine.graphics,
  ].join('\n');
}
