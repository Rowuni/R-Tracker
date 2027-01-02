import type { Camera, Group } from 'three';
import type { Company } from '../companies';
import { gap, type Colliders } from '../core/colliders';
import type { Effects } from '../core/effects';
import type { Job } from '../core/job';
import type { Kit } from '../core/kit';
import type { Point } from '../core/nav';
import type { SeeThrough } from '../core/see-through';
import type { Scent } from '../save';
import type { BusStop } from './buses';
import type { Layout, Lot, Street } from './layout';
import type { PlazaLife } from './plaza-life';
import { footOf } from './roads';
import { HORIZON, type Sectors } from './sectors';
import type { Terrain } from './terrain';
import { Bridge } from './town/bridge';
import { buildEsplanade, buildHome, buildPlaza, buildSquare } from './town/center';
import { buildCamp, buildPark, wild } from './town/countryside';
import type { Crew } from './town/crew';
import { Finds, type Find } from './town/finds';
import { buildGaps, buildYards } from './town/gardens';
import { Lamps } from './town/lamps';
import { Lots } from './town/lots';
import { Machinery } from './town/machinery';
import { Offers } from './town/offers';
import { Parking, type Parked } from './town/parking';
import { buildPaving } from './town/paving';
import { Plaques } from './town/plaques';
import { buildPort } from './town/port';
import { Routes } from './town/routes';
import { buildBeach, buildPromenade } from './town/seaside';
import { buildServices } from './town/services';
import { Site } from './town/site';
import { buildStreets } from './town/streets';
import { buildLab } from './town/trial-island';
import { Villagers } from './town/villagers';
import type { RouteUse, Spot, Zone } from './zone';

/** Temps accordé aux travaux pendant que l'on joue, par image, en millisecondes. */
const STREAM = 2.5;

/** La ville : décor du centre, un bâtiment par entreprise, habitants et trouvailles. Le reste se bâtit autour du renard. */
export class Town implements Zone {
  private readonly site: Site;
  readonly crew: Crew;
  private readonly bridge: Bridge;
  private readonly finds: Finds;
  private readonly lots: Lots;
  private readonly routes: Routes;
  private life: PlazaLife | null = null;

  constructor(kit: Kit, layout: Layout, terrain: Terrain, effects: Effects, day = '', open = true) {
    const site = this.site = new Site({ kit, layout, terrain, effects, day, open }, {
      wild: (x0, z0) => wild(this.site, x0, z0), open: (key) => this.lots.open(key), close: (key) => this.lots.close(key),
    });
    const lamps = new Lamps(site);
    this.routes = new Routes(site);
    this.lots = new Lots(site, lamps);
    this.bridge = new Bridge(site, lamps);
    this.finds = new Finds(site);
    this.crew = { site, lamps, machinery: new Machinery(site), parking: new Parking(site), offers: new Offers(site), plaques: new Plaques(site), villagers: new Villagers(site, this.routes) };
  }

  get root(): Group {
    return this.site.root;
  }

  get layout(): Layout {
    return this.site.layout;
  }

  get colliders(): Colliders {
    return this.site.colliders;
  }

  get sectors(): Sectors {
    return this.site.sectors;
  }

  /** Ce qui s'efface entre la caméra et le renard. */
  get screens(): SeeThrough {
    return this.site.screens;
  }

  get spots(): readonly Spot[] {
    return this.site.spots;
  }

  get stops(): readonly BusStop[] {
    return this.site.stops;
  }

  /** Heure de la ville, pour l'horloge de la mairie. */
  set hour(hour: number) {
    this.crew.machinery.hour = hour;
  }

  /** Dresse le plan et le décor du centre, étape par étape : l'écran se redessine entre deux. */
  *build(): Job {
    const { crew } = this;
    const steps: readonly (() => void)[] = [
      () => buildPaving(crew), () => buildServices(crew), () => { this.life = buildPlaza(crew); }, () => buildHome(crew), () => buildSquare(crew), () => buildEsplanade(crew), () => buildPromenade(crew), () => buildBeach(crew), () => buildPort(crew),
      () => buildPark(crew), () => this.bridge.build(), () => buildCamp(crew), () => this.finds.reserve(), () => crew.offers.reserve(), () => buildStreets(crew), () => buildGaps(crew), () => buildYards(crew), () => buildLab(crew), () => crew.villagers.settle(),
    ];
    for (const step of steps) {
      step();
      yield;
    }
  }

  /** Bâtit ce qui se voit autour de ce point, puis les promenades des habitants proches. */
  *raise(p: Point, onProgress?: (done: number) => void): Job {
    yield* this.sectors.around(p, HORIZON, onProgress);
    this.site.version++;
    yield* this.crew.villagers.planAround(p);
    yield* this.lots.labelAround(p);
  }

  /** Sol sous les pattes : la pente des rues, ou les marches de l'herbe. */
  height(x: number, z: number): number {
    return this.site.height(x, z);
  }

  /** Sol sous ce point, ou le quai qui le recouvre. */
  ground(x: number, z: number): number {
    return this.site.ground(x, z);
  }

  leg(from: Point, to: Point, use?: RouteUse): Point {
    return this.routes.leg(from, to, use);
  }

  route(from: Point, to: Point, budget?: number, use?: RouteUse): Point[] | null | undefined {
    return this.routes.route(from, to, budget, use);
  }

  /** Là où une voiture s'arrête pour ce but : au milieu de la rue la plus proche. */
  kerb(p: Point): Point {
    return footOf(this.site.planAt(p.x), p);
  }

  /** Nom de la rue où l'on est ; null hors des rues, ou dans une rue où personne n'habite encore. */
  streetAt(x: number, z: number): string | null {
    return this.crew.plaques.streetAt(x, z);
  }

  get named(): { name: string; street: Street }[] {
    return this.crew.plaques.named;
  }

  /** `animate` : les nouveaux bâtiments sortent de terre. Rend alors les entreprises nouvelles. */
  setCompanies(companies: readonly Company[], addresses: Readonly<Record<string, number>>, animate: boolean): string[] {
    const { lots, crew: { plaques, villagers } } = this;
    const fresh = lots.assign(companies, addresses);
    plaques.rename(lots.places());
    const changed = lots.rebuild(animate);
    if (changed.length > 0) {
      this.site.version++;
      villagers.disturb(changed);
    }
    return animate ? fresh : [];
  }

  lotOf(company: string): Lot | null {
    return this.lots.lotOf(company);
  }

  /** Ouvre ou ferme le pont ; `animate` : la barrière part dans un nuage de poussière. */
  setBridge(open: boolean, animate: boolean): void {
    this.bridge.set(open, animate);
  }

  setGarage(kind: number | null): void {
    this.crew.parking.setGarage(kind);
  }

  garageSpot(riding: boolean): Spot {
    return this.crew.parking.garageSpot(riding);
  }

  park(car: Parked, fresh?: boolean): string {
    return this.crew.parking.park(car, fresh);
  }

  unpark(id: string): Parked | null {
    return this.crew.parking.unpark(id);
  }

  /** Le renard court ici : les tas de feuilles s'envolent. */
  stir(x: number, z: number): boolean {
    return this.site.stir(x, z, 1.15);
  }

  /** Vrai sur la glace d'un lac, ou d'un petit bassin gelé. */
  icy(x: number, y: number, z: number): boolean {
    const { terrain, colliders } = this.site;
    if (terrain.season !== 'winter') return false;
    return terrain.frozen(x, z) || colliders.near(x, z).some((box) => box.ice && Math.abs(box.top - y) < 0.2 && gap(box, x, z) <= 0);
  }

  trample(x: number, y: number, z: number, radius: number): number {
    return this.crew.parking.trample(x, y, z, radius);
  }

  hideGrapes(found: readonly number[]): void {
    this.finds.hideGrapes(found);
  }

  hideDucklings(found: readonly number[]): void {
    this.finds.hideDucklings(found);
  }

  takeGrapes(x: number, y: number, z: number): number | null {
    return this.finds.takeGrapes(x, y, z);
  }

  takeDuckling(index: number): Point | null {
    return this.finds.takeDuckling(index);
  }

  /** Ce qui se trouve en flairant : raisins, canetons et offres à trier. */
  get hidden(): readonly Find[] {
    return [...this.finds.finds, ...this.crew.offers.list.map(({ x, z }): Find => ({ icon: 'triage', x, z }))];
  }

  /** La trouvaille la plus proche, pour le flair du renard. */
  nearestFind(x: number, z: number, scent: Scent = 'all'): Find | null {
    const away = (p: Point) => Math.hypot(p.x - x, p.z - z);
    return this.hidden.filter(({ icon }) => scent === 'all' || icon === scent).sort((a, b) => away(a) - away(b))[0] ?? null;
  }

  ghosts(on: boolean): void {
    this.lots.ghosts(on);
  }

  /** Prépare ce qui se dessine, une fois la caméra placée. */
  frame(camera: Camera, player: Point, yaw: number, all = false): void {
    this.site.kit.view.value = yaw;
    this.sectors.frame(camera, player, all);
  }

  update(dt: number, time: number, player: { x: number; y: number; z: number }, driving = 0): void {
    const { site, lots, finds, life, crew: { machinery, lamps, offers, plaques, villagers } } = this;
    const before = lots.size;
    this.sectors.stream(player, STREAM);
    this.sectors.regrow(dt, (x, z) => Math.hypot(x - player.x, z - player.z) > (driving === 0 ? 1.8 : 3.4));
    if (lots.size !== before) site.version++;
    lots.update(dt, player);
    plaques.update(time, player);
    villagers.update(dt, time, player, driving);
    finds.update(dt, time);
    offers.update(dt, time, player);
    machinery.update(dt, time, player, () => lots.chimneys());
    life?.update(dt, time, player);
    lamps.shine(dt, time, player);
  }

  dispose(): void {
    this.crew.plaques.dispose();
    this.life?.dispose();
    this.site.dispose();
  }
}
