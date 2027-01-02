import { useCallback } from 'react';
import type { Engine } from '../../engine';
import type { Target } from '../../quests';
import { purse } from '../../save';
import { Clock, CornerButtons, Dashboard, FlightCard, Nose, PlaceBanner, Prompt, QuestList, Rockets, Status } from '../hud';
import { Minimap } from '../minimap';
import { placeIcon, placeName, promptFor, targetName } from '../texts';
import { Tutorial } from '../tutorial';
import type { CityState, Moves } from './moves';
import type { Surroundings } from './use-engine';
import type { Tour } from './use-tour';

interface HeadsUpProps {
  engine: Engine;
  city: CityState;
  moves: Moves;
  around: Surroundings;
  tour: Tour;
  destination: Target | null;
}

/** Tout ce qui s'affiche autour du renard quand aucune fenêtre n'est ouverte. */
export function HeadsUp({ engine, city, moves, around: { action, place, street, riding, flying }, tour, destination }: HeadsUpProps) {
  const { save, change, data, layers, setDestination } = city;
  const anchor = useCallback((element: HTMLElement | null) => engine.follow(element), [engine]);
  return (
    <div className="pointer-events-none absolute inset-0 z-20 p-3 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col items-start gap-4">
          <div className="flex flex-wrap items-stretch gap-3"><Status progress={data.progress} purse={purse(save)} /><Clock /></div>
          <QuestList quests={data.quests} tracked={save.tracked} onTrack={moves.track} destination={destination && targetName(destination, data.companies)} onForget={() => setDestination(null)} />
        </div>
        <div className="flex flex-col items-end gap-3">
          <Minimap engine={engine} companies={data.companies} lots={data.plan.lots} size={save.minimap} keys={save.keys} nose={save.owned.includes('nose')} street={place === null ? street : null} onResize={(minimap) => change({ minimap })} onOpen={() => layers.push({ kind: 'map' })} />
          <Nose scent={save.scent} keys={save.keys} onNext={moves.nextScent} />
          {save.rockets > 0 && <Rockets count={save.rockets} keys={save.keys} onFire={moves.fire} />}
          <CornerButtons keys={save.keys} onMenu={() => layers.push({ kind: 'menu' })} onNew={() => moves.openPanel('new')} />
        </div>
      </div>
      {place && <div className="absolute inset-x-2 top-5 grid justify-items-center max-sm:top-auto max-sm:bottom-6"><PlaceBanner key={JSON.stringify(place)} icon={placeIcon(place)}>{placeName(place, data.companies)}</PlaceBanner></div>}
      {(riding !== null || flying || tour.step !== null) && (
        <div className="absolute inset-x-3 bottom-4 flex flex-col items-center gap-4 sm:bottom-6">
          {riding && <Dashboard icon={riding} speed={() => engine.speed} turbo={() => engine.turbo} keys={save.keys} onOut={() => engine.interact()} />}
          {flying && <FlightCard keys={save.keys} />}
          {tour.step !== null && <Tutorial key={tour.step} engine={engine} step={tour.step} keys={save.keys} state={{ place, closed: layers.closed }} onStep={tour.next} onQuit={tour.quit} />}
        </div>
      )}
      {action && <Prompt text={promptFor(action, data.companies, data.titleOf, data.labelOf)} keys={save.keys} onPress={() => engine.interact()} anchor={anchor} />}
    </div>
  );
}
