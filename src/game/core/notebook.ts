import { DirectionalLight, Group, HemisphereLight, PerspectiveCamera, Scene } from 'three';
import { PAW } from '../models/characters';
import type { Kit } from './kit';
import { box, type Model } from './model';
import { PageHole } from './page-hole';
import { ease, heightAt, type ScreenRect } from './shot';

const FOV = 40;
const AWAY = 2;
const VOXEL = 0.025;

/** Place du carnet à l'écran : presque tout, avec de quoi voir la ville autour. */
export function notebookRect(screen: { width: number; height: number }): ScreenRect {
  const height = Math.min(screen.height * 0.85, screen.height - 84);
  const width = Math.min(screen.width * 0.94 - 8, height * 1.62);
  const beside = (screen.width - width) / 2 > 60;
  return { left: (screen.width - width) / 2, top: beside ? (screen.height - height) / 2 : 50, width, height };
}

const cover = (w: number, h: number): Model => [
  box(0, -h / 2 - 0.05, -0.07, w + 0.12, h + 0.1, 0.05, 0x7a4b2c),
  box(0, -h / 2 - 0.025, -0.045, w + 0.05, h + 0.05, 0.025, 0xe9d9b8),
  ...[-1, 1].flatMap((x) => [-1, 1].map((y) => box(x * (w / 2 + 0.01), y * (h / 2 + 0.01) - 0.05, -0.04, 0.1, 0.1, 0.05, 0xf2c14e))),
  ...Array.from({ length: Math.floor(w / 0.25) }, (_, i) => box((i - (Math.floor(w / 0.25) - 1) / 2) * 0.25, h / 2 - 0.02, 0, 0.05, 0.1, 0.1, 0xc3c9d0)),
];

/** Le carnet du renard : la page qu'il tient devant lui quand aucun tableau n'est à portée. */
export class Notebook {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 10);
  private readonly kit: Kit;
  private readonly held = new Group();
  private readonly hole = new PageHole();
  private frame: Group | null = null;
  private paws: Group[] = [];
  private size = { w: 0, h: 0 };
  private y = 0;

  constructor(kit: Kit) {
    this.kit = kit;
    const sun = new DirectionalLight(0xfff3dc, 2);
    sun.position.set(-1, 2, 3);
    this.held.add(this.hole.object);
    this.scene.add(new HemisphereLight(0xffffff, 0xc9b9a0, 1.7), sun, this.held);
  }

  place(rect: ScreenRect, screen: { width: number; height: number }): void {
    const scale = heightAt(AWAY, FOV) / screen.height;
    this.camera.aspect = screen.width / screen.height;
    this.camera.updateProjectionMatrix();
    const size = { w: rect.width * scale, h: rect.height * scale };
    this.y = (screen.height / 2 - rect.top - rect.height / 2) * scale;
    if (Math.abs(size.w - this.size.w) < 1e-3 && Math.abs(size.h - this.size.h) < 1e-3 && this.frame) return;
    this.size = size;
    this.clear();
    this.frame = this.kit.object(cover(size.w, size.h), { voxel: VOXEL, sheltered: true }, `cover:${size.w.toFixed(2)}:${size.h.toFixed(2)}`);
    this.held.add(this.frame);
    this.paws = [-1, 1].map((side) => {
      const paw = this.kit.object(PAW, { voxel: 0.02, sheltered: true }, 'paw');
      paw.position.set(side * size.w * 0.37, -size.h / 2 - 0.18, 0.03);
      this.held.add(paw);
      return paw;
    });
  }

  /** `progress` : 0 rangé, 1 ouvert. */
  update(progress: number, time: number, live: boolean): void {
    const up = ease(Math.min(1, progress * 1.8));
    this.held.position.set(0, this.y - (1 - up) * 2, -AWAY);
    this.held.rotation.x = (1 - up) * -0.7;
    this.hole.object.position.set(0, this.size.h / 2, 0);
    this.hole.update(this.size.w, this.size.h, progress, live);
    this.paws.forEach((paw, i) => { paw.rotation.z = Math.sin(time * 1.7 + i * 2) * 0.05; });
  }

  private clear(): void {
    for (const part of [this.frame, ...this.paws]) if (part) this.held.remove(part);
    this.paws = [];
    this.frame = null;
  }

  dispose(): void {
    this.clear();
    this.hole.dispose();
  }
}
