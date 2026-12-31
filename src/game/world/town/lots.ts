import { Group, Matrix4, type Object3D } from 'three';
import type { Phase } from '@shared/pipeline';
import type { Company } from '../../companies';
import type { Box } from '../../core/colliders';
import type { Job } from '../../core/job';
import { at, type KitOptions } from '../../core/kit';
import { hash, type Model } from '../../core/model';
import type { Point } from '../../core/nav';
import type { Copy } from '../../core/pool';
import type { Screen } from '../../core/see-through';
import type { Building } from '../../models/building-parts';
import { thresholdOf } from '../../models/building-finish';
import { ROOF_GARDEN } from '../../models/buildings';
import { TREES } from '../../models/nature';
import { greenery } from '../greens';
import { doorstep, type Lot } from '../layout';
import { PROP, TREE } from '../recipes';
import { lean, sectorAt, type Standing } from '../sectors';
import { nameplate, type Nameplate } from '../signs';
import { GRASS, RAISED, SIDEWALK } from '../surfaces';
import { PHASE_ICONS, TONE_COLORS } from '../tones';
import { BALLOONS, CARPET_DEPTH, DOORSTONE, FOR_RENT, boardOf, carpet, designOf, signatureOf, type Design } from './facade';
import type { Lamps } from './lamps';
import { BUILDING, type Site } from './site';

/** Un terrain bâti, dans un secteur visible. */
interface LotState {
  lot: Lot;
  company: Company;
  signature: string;
  building: Building;
  /** Place du bâtiment : son milieu au sol, façade vers `lot.yaw`. */
  place: Matrix4;
  smoke: readonly [number, number, number] | null;
  copies: Copy[];
  /** Pancarte au-dessus du toit : elle s'efface avec le bâtiment. */
  board: Copy;
  colliders: readonly Box[];
  screen: Screen;
  /** La pancarte elle-même, quand le renard est perché derrière. */
  boardScreen: Screen;
  sign: Nameplate | null;
  /** Bâtiment qui sort de terre : un objet à part, le temps de l'animation. */
  rising: { group: Group; growth: number } | null;
}

/** Un morceau du bâtiment, et sa place dans le monde. */
interface Part {
  model: Model;
  options: KitOptions;
  key: string;
  matrix: Matrix4;
}

/** Distance à partir de laquelle un nom se lit, puis celle où on l'oublie. */
const [LEGIBLE, FORGOTTEN] = [95, 150];
/** Ces étapes se fêtent : des ballons devant la porte. */
const FESTIVE: readonly Phase[] = ['interview', 'offer', 'accepted'];
/** Points d'un tapis où l'on vérifie qu'il ne s'enfonce pas. */
const CARPET = [-1.1, -0.55, 0, 0.55, 1.1].flatMap((along) => [-1.25, -0.6, 0, 0.6, 1.25].map((across) => [along, across] as const));

const beside = (place: Matrix4, x: number, y: number, z: number): Matrix4 => new Matrix4().multiplyMatrices(place, new Matrix4().makeTranslation(x, y, z));
const pointOf = ({ elements: e }: Matrix4): readonly [number, number, number] => [e[12], e[13], e[14]];

/** Les terrains : un bâtiment par entreprise, de la verdure ailleurs. Seuls ceux des secteurs visibles existent. */
export class Lots {
  private readonly site: Site;
  private readonly lamps: Lamps;
  private readonly tenants = new Map<number, Company>();
  private readonly addresses = new Map<string, number>();
  private readonly built = new Map<number, LotState>();
  /** Espaces verts, là où aucune entreprise n'est installée. */
  private readonly greens = new Map<number, readonly Standing[]>();
  private readonly rising = new Set<LotState>();
  private twins: Object3D[] = [];

  constructor(site: Site, lamps: Lamps) {
    this.site = site;
    this.lamps = lamps;
  }

  /** Terrains occupés ou plantés en ce moment. */
  get size(): number {
    return this.built.size + this.greens.size;
  }

  lotOf(company: string): Lot | null {
    const index = this.addresses.get(company);
    return index === undefined ? null : this.site.lotsByIndex.get(index) ?? null;
  }

  /** Terrain de chaque entreprise, et le lieu qui donne son nom à la rue. */
  *places(): Generator<readonly [Lot, string]> {
    for (const [index, { place }] of this.tenants) yield [this.site.lotsByIndex.get(index)!, place.label];
  }

  /** Attribue les terrains, sans rien construire ; rend les entreprises nouvelles. */
  assign(companies: readonly Company[], addresses: Readonly<Record<string, number>>): string[] {
    const fresh = companies.filter(({ key }) => !this.addresses.has(key)).map(({ key }) => key);
    this.tenants.clear();
    this.addresses.clear();
    for (const [index, company] of new Map(companies.map((company) => [addresses[company.key], company]))) {
      if (!this.site.lotsByIndex.has(index)) continue;
      this.tenants.set(index, company);
      this.addresses.set(company.key, index);
    }
    return fresh;
  }

  /** Refait ce qui a changé parmi les terrains visibles : les autres naîtront à jour. `animate` : les nouveaux bâtiments sortent de terre. */
  rebuild(animate: boolean): Lot[] {
    const changed: Lot[] = [];
    for (const state of [...this.built.values()]) {
      const company = this.tenants.get(state.lot.index);
      if (company && state.signature === signatureOf(company)) {
        state.company = company;
        continue;
      }
      this.clearLot(state);
      this.fill(state.lot, animate && state.company.key !== company?.key);
      changed.push(state.lot);
    }
    for (const index of [...this.greens.keys()]) {
      if (!this.tenants.has(index)) continue;
      const lot = this.site.lotsByIndex.get(index)!;
      this.clearGreen(index);
      this.fill(lot, animate);
      changed.push(lot);
    }
    return changed;
  }

  /** Bâtit les terrains d'un secteur, étape par étape. */
  *open(sector: number): Job {
    for (const lot of this.site.lotsBySector.get(sector) ?? []) {
      const company = this.tenants.get(lot.index);
      if (company) {
        const design = designOf(lot, company);
        yield;
        yield* this.site.kit.prepare(design.building.model, design.options, design.key);
        // Le temps de le dessiner, l'entreprise a pu changer.
        if (this.tenants.get(lot.index) === company) this.build(lot, company, false, design);
        else this.fill(lot, false);
      } else this.fill(lot, false);
      yield;
    }
    this.lamps.haloes(sector);
  }

  close(sector: number): void {
    for (const lot of this.site.lotsBySector.get(sector) ?? []) {
      const state = this.built.get(lot.index);
      if (state) this.clearLot(state);
      this.clearGreen(lot.index);
    }
  }

  /** Pose les noms que l'on peut déjà lire de ce point. */
  *labelAround(p: Point): Job {
    for (const state of this.built.values()) {
      if (state.sign || Math.hypot(state.screen.x - p.x, state.screen.z - p.z) > LEGIBLE) continue;
      this.label(state);
      yield;
    }
  }

  /** Bouches des cheminées qui fument. */
  *chimneys(): Generator<readonly [number, number, number]> {
    for (const { smoke, rising } of this.built.values()) if (smoke && !rising) yield smoke;
  }

  update(dt: number, player: Point): void {
    this.relabel(player);
    for (const state of this.rising) this.grow(state, dt);
  }

  /** Montre un bâtiment et un arbre transparents, le temps de préparer leur dessin : sinon la première transparence saccade. */
  ghosts(on: boolean): void {
    const { kit, root } = this.site;
    if (on) {
      const [state] = this.built.values();
      this.twins = [kit.object(TREES[0], TREE, 'tree:0'), ...(state ? [kit.object(state.building.model, BUILDING, `company:${state.building.key}`)] : [])];
      this.twins.forEach((twin) => {
        kit.fade(twin, 0.5);
        root.add(twin);
      });
      return;
    }
    this.twins.forEach((twin) => {
      root.remove(twin);
      kit.fade(twin, 1);
    });
    this.twins = [];
  }

  /** Un bâtiment pour l'entreprise de ce terrain ; de la verdure s'il n'y en a pas. */
  private fill(lot: Lot, rising: boolean): void {
    const company = this.tenants.get(lot.index);
    if (company) this.build(lot, company, rising);
    else this.plant(lot);
  }

  private plant(lot: Lot): void {
    const { site } = this;
    const items = greenery(lot, { ground: (x, z) => site.ground(x, z), grove: (x, z) => site.grove(x, z) });
    if (hash(lot.index, 3) < 0.35) {
      const p = doorstep(lot.x, lot.z, lot.yaw, 0.35);
      const post = { x: p.x + Math.cos(lot.yaw) * 3.4, z: p.z - Math.sin(lot.yaw) * 3.4 };
      const y = site.ground(post.x, post.z);
      items.push({ ...post, y, yaw: lot.yaw, recipe: FOR_RENT });
      site.setPassing(`lot-${lot.index}`, { id: `lot-${lot.index}`, ...doorstep(post.x, post.z, lot.yaw, 1), y, radius: 1.7, action: { type: 'plot' } });
    }
    const sector = sectorAt(lot.x, lot.z);
    this.greens.set(lot.index, items.map((item) => site.sectors.stand(sector, item)));
  }

  private clearGreen(index: number): void {
    this.greens.get(index)?.forEach((standing) => this.site.sectors.lift(standing));
    if (this.greens.delete(index)) this.site.setPassing(`lot-${index}`, null);
  }

  private build(lot: Lot, company: Company, rising: boolean, design: Design = designOf(lot, company)): void {
    const { site } = this;
    const { building, options, key } = design;
    const sector = sectorAt(lot.x, lot.z);
    const middle = doorstep(lot.x, lot.z, lot.yaw, -building.depth / 2);
    // Le seuil est de plain-pied avec le trottoir ; derrière, la colline monte ou descend autour des murs.
    const step = doorstep(lot.x, lot.z, lot.yaw, 1);
    const base = site.terrain.relief(step.x, step.z);
    const place = at(middle.x, base, middle.z, lot.yaw);
    const parts = this.partsOf(lot, company, design, place);
    const copies = parts.map((part) => site.sectors.pools.add(part.key, sector, part.matrix, 4, () => site.kit.piece(part.model, part.options, part.key)));
    const colliders = site.colliders.addFootings(site.kit.footings(building.model, options, key), middle.x, middle.z, lot.yaw, 1, base);
    const over = building.board ? pointOf(beside(place, ...building.board)) : [middle.x, base + building.height + 0.9, middle.z] as const;
    const twin = () => this.twinOf(parts);
    const fade = site.sectors.fading(copies, twin);
    const board = this.raiseBoard(company, sector, over);
    const state: LotState = {
      lot, company, signature: signatureOf(company), building, place, copies, colliders, board, sign: null, rising: null,
      smoke: building.chimney ? pointOf(beside(place, ...building.chimney)) : null,
      screen: { parts: colliders, x: middle.x, z: middle.z, hx: building.width / 2, hz: building.depth / 2, yaw: lot.yaw, bottom: base, top: base + building.height, show: (opacity, order) => {
        if (state.rising) return;
        fade(opacity, order);
        if (state.sign) site.kit.fade(state.sign.object, opacity, order);
        site.sectors.pools.show(board, opacity > 0.6);
      } },
      boardScreen: { x: over[0], z: over[2], hx: 1.7, hz: 1.7, bottom: over[1], top: over[1] + 4.3, show: (opacity) => { if (!state.rising) site.sectors.pools.show(board, opacity > 0.6); } },
    };
    site.screens.add(state.screen);
    site.screens.add(state.boardScreen);
    this.built.set(lot.index, state);
    site.setPassing(`lot-${lot.index}`, {
      id: `lot-${lot.index}`, ...doorstep(lot.x, lot.z, lot.yaw, 1.5), y: base, radius: 2.3, action: { type: 'enter', place: { company: company.key } }, marker: 3.1,
    });
    if (rising) this.emerge(state, twin());
  }

  /** Le bâtiment, son tapis, et selon l'étape son jardin ou ses ballons. */
  private partsOf(lot: Lot, { tone, phase }: Company, { building, options, key }: Design, place: Matrix4): Part[] {
    const color = TONE_COLORS[tone];
    const parts: Part[] = [{ model: building.model, options, key, matrix: place }];
    if (building.garden) parts.push({ model: ROOF_GARDEN, options: BUILDING, key: 'roof-garden', matrix: beside(place, ...building.garden) });
    parts.push({ model: DOORSTONE, options: PROP, key: 'doorstone', matrix: beside(place, 0, 0, building.depth / 2) });
    parts.push({ model: carpet(color), options: PROP, key: `carpet:${color}`, matrix: this.carpetAt(lot, building) });
    if (FESTIVE.includes(phase)) parts.push({ model: BALLOONS, options: { ...PROP, motion: 'bob' }, key: 'balloons', matrix: beside(place, -building.width / 2 - 0.3, 0.4, building.depth / 2 + 0.9) });
    return parts;
  }

  /** Un double isolé, que l'on peut effacer ou faire grandir. */
  private twinOf(parts: readonly Part[]): Group {
    const group = new Group();
    for (const { model, options, key, matrix } of parts) {
      const object = this.site.kit.object(model, options, key);
      object.applyMatrix4(matrix);
      group.add(object);
    }
    return group;
  }

  private raiseBoard({ phase, tone }: Company, sector: number, [x, y, z]: readonly [number, number, number]): Copy {
    const { kit, sectors } = this.site;
    const [icon, color] = [PHASE_ICONS[phase], TONE_COLORS[tone]];
    const key = `board:${icon}:${color}`;
    return sectors.pools.add(key, sector, at(x, y, z), 4, () => kit.piece(boardOf(icon, color), { voxel: 0.1875, motion: 'face' }, key, false));
  }

  /** Tapis posé sur le trottoir, juste après le seuil, couché comme lui sur la pente : il ne s'y enfonce nulle part. */
  private carpetAt(lot: Lot, building: Building): Matrix4 {
    const { terrain } = this.site;
    const { x, z } = doorstep(lot.x, lot.z, lot.yaw, thresholdOf(building) + CARPET_DEPTH / 2);
    const slope = this.site.slopeAt(x, z);
    const middle = terrain.relief(x, z);
    const [sin, cos] = [Math.sin(lot.yaw), Math.cos(lot.yaw)];
    let lift = 0;
    for (const [along, across] of CARPET) {
      const [dx, dz] = [across * cos + along * sin, along * cos - across * sin];
      const [px, pz] = [x + dx, z + dz];
      const floor = this.grassy(px, pz) ? Math.max(this.site.height(px, pz), terrain.height(px, pz)) : this.site.height(px, pz);
      lift = Math.max(lift, floor - (middle + slope[0] * dx + slope[1] * dz) - RAISED[SIDEWALK]);
    }
    return lean(at(x, middle + lift, z, lot.yaw), slope);
  }

  /** Vrai si l'herbe se dessine dans ce mètre carré, même un peu sous le bord du trottoir. */
  private grassy(x: number, z: number): boolean {
    const [i, j] = [Math.floor(x), Math.floor(z)];
    return [0.25, 0.75].some((dx) => [0.25, 0.75].some((dz) => this.site.surfaces.at(i + dx, j + dz) === GRASS));
  }

  /** Il sort de terre : un double grandit, puis laisse la place au dessin commun. */
  private emerge(state: LotState, twin: Group): void {
    const { root, sectors: { pools } } = this.site;
    const [x, y, z] = pointOf(state.place);
    const inner = new Group();
    inner.add(...twin.children);
    inner.position.set(-x, -y, -z);
    const pivot = new Group();
    pivot.add(inner);
    pivot.position.set(x, y, z);
    pivot.scale.setScalar(0.001);
    root.add(pivot);
    state.copies.forEach((copy) => pools.show(copy, false));
    pools.show(state.board, false);
    state.rising = { group: pivot, growth: 0 };
    this.rising.add(state);
  }

  private grow(state: LotState, dt: number): void {
    const { rising, screen } = state;
    const { effects } = this.site;
    if (!rising) return;
    rising.growth = Math.min(1, rising.growth + dt / 1.1);
    const t = rising.growth;
    // Rebond à l'arrivée, comme un ressort.
    const spring = 1 - Math.cos(t * Math.PI * 2.5) * (1 - t) ** 2;
    rising.group.scale.set(1 / Math.max(0.5, spring), Math.max(0.001, spring), 1 / Math.max(0.5, spring));
    if (Math.random() < 0.6) effects.puff(screen.x + (Math.random() - 0.5) * screen.hx * 2.4, screen.bottom, screen.z + (Math.random() - 0.5) * screen.hz * 2.4, 0xe8dcc4, 2);
    if (t < 1) return;
    this.finish(state);
    effects.confetti(screen.x, screen.top, screen.z, 120);
  }

  private finish(state: LotState): void {
    if (!state.rising) return;
    const { root, sectors: { pools } } = this.site;
    root.remove(state.rising.group);
    state.rising = null;
    this.rising.delete(state);
    state.copies.forEach((copy) => pools.show(copy, true));
    pools.show(state.board, true);
  }

  /** Oublie les noms trop loin, et pose le plus proche de ceux qui manquent : un par image. */
  private relabel(player: Point): void {
    let unnamed: LotState | null = null;
    let nearest = LEGIBLE;
    for (const state of this.built.values()) {
      const away = Math.hypot(state.screen.x - player.x, state.screen.z - player.z);
      if (state.sign) {
        if (away > FORGOTTEN) this.unlabel(state);
      } else if (away < nearest && !state.rising) {
        nearest = away;
        unnamed = state;
      }
    }
    if (unnamed) this.label(unnamed);
  }

  /** Le nom sur la façade, posé seulement quand on peut le lire : une grande ville en a des milliers. */
  private label(state: LotState): void {
    const { kit, root, screens } = this.site;
    const { company, building, lot } = state;
    const { y, z, width } = building.sign;
    state.sign = nameplate(kit, company.name, width + 0.6, building.accent);
    const { object } = state.sign;
    object.position.set(0, y, z - 0.12);
    object.applyMatrix4(state.place);
    object.rotation.set(0, lot.yaw, 0);
    root.add(object);
    // Posé sur une façade déjà transparente, il le devient avec elle à la prochaine image.
    screens.refresh(state.screen);
  }

  private unlabel(state: LotState): void {
    if (!state.sign) return;
    this.site.kit.fade(state.sign.object, 1);
    this.site.root.remove(state.sign.object);
    state.sign.dispose();
    state.sign = null;
  }

  private clearLot(state: LotState): void {
    const { screens, colliders, sectors: { pools } } = this.site;
    this.finish(state);
    screens.remove(state.screen);
    screens.remove(state.boardScreen);
    this.unlabel(state);
    state.copies.forEach((copy) => pools.show(copy, false));
    pools.show(state.board, false);
    state.colliders.forEach((box) => colliders.remove(box));
    this.site.setPassing(`lot-${state.lot.index}`, null);
    this.built.delete(state.lot.index);
  }
}
