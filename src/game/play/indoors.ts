import type { Company } from '../companies';
import { Kit } from '../core/kit';
import { Room, type RoomData } from '../world/room';
import type { Place } from '../world/zone';
import type { CameraRig } from './camera-rig';
import type { Curtain } from './curtain';
import type { Ducklings } from './ducklings';
import type { Fox } from './fox';
import type { Guide } from './guide';
import type { Prompter } from './prompter';
import type { Scenery } from './scenery';

interface Crew {
  fox: Fox;
  scenery: Scenery;
  rig: CameraRig;
  curtain: Curtain;
  guide: Guide;
  ducklings: Ducklings;
  prompter: Prompter;
}

/** Les pièces : on entre, on ressort, et leur décor suit les candidatures. */
export class Indoors {
  companies: readonly Company[] = [];
  private readonly crew: Crew;
  private data: RoomData;
  /** Les cubes de la pièce, rendus à la carte graphique en sortant. */
  private kit: Kit | null = null;
  private stale = false;

  constructor(crew: Crew, data: RoomData) {
    this.crew = crew;
    this.data = data;
  }

  enter(place: Place): void {
    const { fox, scenery, rig, curtain } = this.crew;
    scenery.audio.play('open');
    scenery.door = scenery.doorOf(place);
    curtain.fade(() => {
      this.open(place);
      if (!scenery.room) return;
      const { x, z } = scenery.room.entrance;
      fox.position.set(x, 0, z);
      fox.heading = Math.PI;
      fox.velocity.set(0, 0, 0);
      rig.enterRoom();
      scenery.events.onPlace(place);
    });
  }

  leave(): void {
    const { fox, scenery, rig, curtain, ducklings } = this.crew;
    if (!scenery.place) return;
    const { door } = scenery;
    scenery.audio.play('close');
    curtain.fade(() => {
      this.close();
      fox.position.set(door?.x ?? 0, 0, door?.z ?? 13);
      fox.heading = door?.yaw ?? 0;
      rig.behind();
      rig.settle();
      ducklings.forgetTrail();
    });
  }

  close(): void {
    const { scenery, guide } = this.crew;
    if (!scenery.room) return;
    scenery.scene.remove(scenery.room.root);
    scenery.room.dispose();
    this.kit?.dispose();
    this.kit = null;
    scenery.room = null;
    scenery.place = null;
    scenery.door = null;
    scenery.audio.enter(null);
    guide.forgetScent();
    scenery.showTown(true);
    this.clearView();
    scenery.events.onPlace(null);
  }

  /** La pièce suit le suivi ; `reading` : elle attend que la page soit refermée. */
  refresh(data: RoomData, reading: boolean): void {
    this.data = data;
    if (reading) this.stale = true;
    else this.rebuild();
  }

  /** La page est refermée : les changements en attente se montrent. */
  catchUp(): void {
    if (this.stale) this.rebuild();
  }

  update(dt: number): void {
    const { scenery: { room, time }, fox } = this.crew;
    if (!room) return;
    if (this.kit) this.kit.time.value = time;
    room.update(dt, time, fox.position);
  }

  dispose(): void {
    this.crew.scenery.room?.dispose();
    this.kit?.dispose();
  }

  private rebuild(): void {
    const { fox, scenery, rig } = this.crew;
    const { place, room } = scenery;
    this.stale = false;
    if (!place) return;
    if ('company' in place && !this.companies.some((c) => c.key === place.company)) {
      this.leave();
      return;
    }
    const { x, z } = fox.position;
    const desks = room?.desks;
    this.open(place);
    fox.position.set(x, 0, z);
    // Un dossier refusé ou abandonné part à l'accueil : son bureau disparaît dans un nuage de poussière.
    desks?.forEach((desk, id) => { if (!scenery.room?.desks.has(id)) scenery.effects.puff(desk.x, 0.6, desk.z, 0xe8dcc4, 26); });
    rig.settle();
  }

  private open(place: Place): void {
    const { fox, scenery } = this.crew;
    const company = 'company' in place ? this.companies.find((c) => c.key === place.company) : undefined;
    if ('company' in place && !company) return;
    const { door } = scenery;
    fox.setFlying(false);
    this.close();
    scenery.door = door ?? scenery.doorOf(place);
    this.kit = new Kit();
    scenery.room = new Room(this.kit, 'service' in place ? place : { company: company! }, this.data);
    scenery.place = place;
    scenery.audio.enter('service' in place ? place.service : null);
    scenery.scene.add(scenery.room.root);
    scenery.showTown(false);
    this.clearView();
  }

  private clearView(): void {
    const { scenery, guide, prompter } = this.crew;
    scenery.effects.clear();
    prompter.clear();
    guide.leavePlace();
  }
}
