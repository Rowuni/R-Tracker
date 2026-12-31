import type { WebGLRenderer } from 'three';
import { Notebook, notebookRect } from '../core/notebook';
import { PageHole } from '../core/page-hole';
import { aside, distanceOf, ease, facing, readable, screenRect, turnBetween, type Surface } from '../core/shot';
import type { PanelId, Spot } from '../world/zone';
import { FOV, type CameraRig } from './camera-rig';
import type { Fox } from './fox';
import type { Scenery } from './scenery';
import type { View } from './types';

/** Pages qui partagent un même tableau. */
const SAME_PLACE: Partial<Record<PanelId, PanelId>> = { export: 'import', backup: 'import' };
/** À partir de cette largeur, un tableau laisse au renard la place de s'asseoir à côté. */
const WIDE = 2.5;
/** Plus loin, on n'y va pas : le carnet est plus rapide. */
const HANDY = 26;

/** Ce que l'on montre au joueur : une page sur son tableau ou dans le carnet, un visage, une vitrine. */
export class Reader {
  view: View | null = null;
  /** Page en place : de 0 (rangée) à 1 (lisible). */
  shown = 0;
  private readonly fox: Fox;
  private readonly scenery: Scenery;
  private readonly rig: CameraRig;
  private readonly screen: () => { width: number; height: number };
  private readonly notebook: Notebook;
  private readonly hole = new PageHole();
  private surface: Surface | null = null;
  /** Tableau ou vitrine à côté duquel le renard s'assoit. */
  private beside: Surface | null = null;
  private booked = false;
  /** Page encore à l'écran pendant qu'elle se range. */
  private wall: Surface | null = null;
  private shelving = false;

  constructor(fox: Fox, scenery: Scenery, rig: CameraRig, screen: () => { width: number; height: number }) {
    this.fox = fox;
    this.scenery = scenery;
    this.rig = rig;
    this.screen = screen;
    this.notebook = new Notebook(scenery.kit);
    scenery.scene.add(this.hole.object);
  }

  /** La personne à qui l'on parle. */
  get speaker(): Spot | null {
    const { view } = this;
    return view?.kind === 'talk' ? this.scenery.zone.spots.find((s) => s.id === view.spot) ?? null : null;
  }

  /** Écran ou dossier : lu de trop près pour que le renard tienne à côté. */
  get tooClose(): boolean {
    return this.surface !== null && this.surface.width < WIDE && this.rig.glide > 0.35;
  }

  /** Change de sujet : la caméra glisse vers lui, le monde continue. Faux si l'on y était déjà. */
  show(view: View | null): boolean {
    if (JSON.stringify(view) === JSON.stringify(this.view)) return false;
    const wasPage = this.view?.kind === 'page';
    this.view = view;
    if (!this.scenery.world) return false;
    const { surface, booked } = this;
    const page = view?.kind === 'page';
    this.rig.cut();
    this.scenery.audio.soften(page);
    if (page && !wasPage) this.scenery.audio.play('paper');
    this.stage();
    // Une autre surface : la page s'y déroule à nouveau.
    if (page && (booked !== this.booked || surface?.x !== this.surface?.x || surface?.z !== this.surface?.z)) this.shown = 0;
    return true;
  }

  /** Cherche où montrer la vue demandée, et l'annonce. */
  stage(): void {
    const { view, rig } = this;
    this.surface = null;
    this.beside = null;
    this.booked = false;
    rig.framed = null;
    if (view?.kind === 'page') {
      this.stagePage(view);
      this.wall = this.surface;
      this.shelving = this.booked;
      return;
    }
    this.scenery.events.onStage(null);
    const { speaker } = this;
    if (speaker) rig.framed = rig.talk(speaker);
    else if (view?.kind === 'self') rig.framed = rig.portrait();
    else if (view?.kind === 'shelf') this.stageShelf();
  }

  update(dt: number): void {
    const { wall, hole, rig, shelving } = this;
    const page = this.view?.kind === 'page';
    this.shown = page ? Math.max(this.shown, Math.min(1, rig.glide)) : Math.max(0, this.shown - dt * 4);
    if (wall) {
      hole.object.position.set(wall.x, wall.y + wall.height / 2, wall.z);
      hole.object.rotation.y = wall.yaw;
      hole.update(wall.width, wall.height, this.shown, page);
    } else hole.object.visible = false;
    if (shelving) this.notebook.update(this.shown, this.scenery.time, page);
    if (page || this.shown > 0) return;
    this.wall = null;
    this.shelving = false;
  }

  /** Le carnet se dessine par-dessus la ville. */
  render(renderer: WebGLRenderer): void {
    if (!this.shelving) return;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.notebook.scene, this.notebook.camera);
    renderer.autoClear = true;
  }

  /** Pendant une lecture sur un grand tableau, le renard s'assoit au bord, sans gêner la page. */
  seat(): void {
    const { beside: surface, rig: { framed, glide }, fox: { actor: { root } } } = this;
    if (!surface || !framed) return;
    const far = distanceOf(framed);
    const from = 0.75;
    const side = (surface.width / 2 + 0.1) / (far / (far - from)) + 0.85;
    const t = ease(glide);
    const [nx, nz] = [Math.sin(surface.yaw), Math.cos(surface.yaw)];
    root.position.x += (surface.x + nx * from - nz * side - root.position.x) * t;
    root.position.z += (surface.z + nz * from + nx * side - root.position.z) * t;
    root.rotation.y += turnBetween(root.rotation.y, surface.yaw + Math.PI - 0.7) * t;
  }

  dispose(): void {
    this.notebook.dispose();
    this.hole.dispose();
  }

  private stagePage(view: Extract<View, { kind: 'page' }>): void {
    const { rig, scenery: { events } } = this;
    const screen = this.screen();
    const surface = this.surfaceOf(view);
    if (surface) {
      const shot = facing(surface, rig.aspect, FOV);
      const rect = screenRect(surface, shot.height, screen);
      if (readable(rect)) {
        this.surface = surface;
        this.beside = surface.width < WIDE ? null : surface;
        rig.framed = shot;
        events.onStage(rect);
        return;
      }
    }
    const rect = notebookRect(screen);
    this.booked = true;
    this.notebook.place(rect, screen);
    events.onStage(rect);
  }

  private stageShelf(): void {
    const { rig } = this;
    const surface = this.scenery.zone.spots.find((s) => s.action.type === 'panel' && s.action.panel === 'trophies')?.surface;
    if (!surface) return;
    this.beside = surface;
    rig.framed = aside({ ...facing(surface, Math.max(rig.aspect, 1), FOV), height: surface.height * 1.3 }, rig.aspect);
  }

  private surfaceOf({ panel, application }: Extract<View, { kind: 'page' }>): Surface | null {
    const { x, z } = this.fox.position;
    const wanted = panel && (SAME_PLACE[panel] ?? panel);
    const away = (spot: Spot) => Math.hypot(spot.x - x, spot.z - z);
    const [near] = this.scenery.zone.spots
      .filter(({ surface, action }) => surface && ((action.type === 'panel' && action.panel === wanted) || (action.type === 'application' && action.id === application)))
      .sort((a, b) => away(a) - away(b));
    return near && away(near) < HANDY ? near.surface! : null;
  }
}
