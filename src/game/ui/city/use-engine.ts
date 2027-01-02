import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react';
import { todayISO } from '@shared/dates';
import type { ScreenRect } from '../../core/shot';
import { Engine } from '../../engine';
import type { EngineEvents } from '../../play/types';
import { keepWhereabouts, loadSave, type Save } from '../../save';
import { currentSeason } from '../../season';
import type { Action, Place } from '../../world/zone';
import { takePad } from '../device';
import { readKeyboard } from '../keys';
import { pressPad } from '../pad';
import type { CityData } from './use-city-data';

/** Ce que l'interface fait quand le moteur annonce quelque chose. */
export type CityEvents = Pick<EngineEvents, 'onAction' | 'onCommand' | 'onGrapes' | 'onDuckling' | 'onStar' | 'onShuffle' | 'onLost' | 'onFar' | 'onArrive' | 'onOpened' | 'onGarage'> & { onVisit: (place: Place) => void };

/** Ce qui entoure le renard en ce moment. */
export interface Surroundings {
  action: Action | null;
  place: Place | null;
  street: string | null;
  riding: 'car' | 'bike' | null;
  flying: boolean;
  /** Où dessiner la page demandée. */
  stage: ScreenRect | null;
}

interface CityEngine extends Surroundings {
  engine: Engine | null;
  /** Avancée de la construction, de 0 à 1. */
  built: number;
}

interface EngineProps {
  container: RefObject<HTMLDivElement | null>;
  data: CityData;
  save: Save;
  /** Une partie d'essai ne s'enregistre pas. */
  trial: boolean;
  events: (engine: Engine) => CityEvents;
}

const NOWHERE: Surroundings = { action: null, place: null, street: null, riding: null, flying: false, stage: null };

/** Bâtit la ville quand le suivi est prêt, la referme en partant, et garde les réglages à jour. */
export function useEngine({ container, data, save, trial, events }: EngineProps): CityEngine {
  const [engine, setEngine] = useState<Engine | null>(null);
  const [built, setBuilt] = useState(0);
  const [around, setAround] = useState(NOWHERE);
  const eventsOf = useEffectEvent((city: Engine) => events(city));
  const latest = useRef(data);
  useEffect(() => { latest.current = data; });

  const { ready } = data;
  const season = currentSeason(todayISO(), save.season);
  useEffect(() => {
    if (!ready || !container.current) return undefined;
    const host = container.current;
    let created: Engine | null = null;
    let cancelled = false;
    const see = (patch: Partial<Surroundings>) => setAround((now) => ({ ...now, ...patch }));
    const tell = (what: (events: CityEvents) => void) => { if (created) what(eventsOf(created)); };
    // Laisse l'écran-titre s'afficher avant de construire la ville, et sa police se charger.
    const start = async () => {
      await Promise.all([document.fonts.load("700 40px 'Bricolage Grotesque Variable'").catch(() => undefined), readKeyboard(), new Promise((done) => setTimeout(done, 60))]);
      if (cancelled) return;
      const { rooms, companies, plan } = latest.current;
      const city = new Engine(host, {
        save: loadSave(), day: todayISO(), season, data: rooms,
        events: {
          onPrompt: (action) => see({ action }), onPlace: (place) => {
            see({ place });
            if (place) tell((e) => e.onVisit(place));
          }, onStage: (stage) => see({ stage }), onStreet: (street) => see({ street }), onRide: (riding) => see({ riding }), onFly: (flying) => see({ flying }),
          onPad: pressPad, onPadUsed: takePad,
          onAction: (action, spot) => tell((e) => e.onAction(action, spot)), onCommand: (command) => tell((e) => e.onCommand(command)), onGrapes: (index) => tell((e) => e.onGrapes(index)), onDuckling: (index) => tell((e) => e.onDuckling(index)), onStar: () => tell((e) => e.onStar()), onShuffle: () => tell((e) => e.onShuffle()), onLost: (scent) => tell((e) => e.onLost(scent)),
          onFar: (why) => tell((e) => e.onFar(why)), onArrive: () => tell((e) => e.onArrive()), onOpened: (company) => tell((e) => e.onOpened(company)), onGarage: (kind) => tell((e) => e.onGarage(kind)),
        },
      });
      created = city;
      if (await city.load(companies, plan, setBuilt)) setEngine(city);
    };
    void start();
    return () => {
      cancelled = true;
      // Une ville inachevée n'a pas encore de position.
      if (created?.ready && !trial) keepWhereabouts(created);
      created?.dispose();
      setEngine(null);
      setAround(NOWHERE);
    };
  }, [ready, trial, container, season]);

  useEffect(() => {
    if (!engine) return undefined;
    const timer = setInterval(() => keepWhereabouts(engine), 4000);
    return () => clearInterval(timer);
  }, [engine]);

  useEffect(() => engine?.configure(save), [engine, save]);
  useEffect(() => engine?.wear({ hat: save.hat, coat: save.coat, scarf: save.scarf }), [engine, save.hat, save.coat, save.scarf]);
  useEffect(() => engine?.setMode(save.view), [engine, save.view]);
  return { engine, built, ...around };
}
