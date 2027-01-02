import { DynamicDrawUsage, Group, InstancedMesh, BoxGeometry, Matrix4, MeshLambertMaterial, type Object3D } from 'three';
import type { Kit } from '../core/kit';
import { hash } from '../core/model';
import { PIGEON, PIGEON_FLYING, POOLS } from '../models/plaza';
import type { Point } from './layout';

/** Une goutte part de `from` et retombe en `to`, après avoir pris `lift` mètres. */
interface Jet {
  from: readonly [number, number];
  to: readonly [number, number];
  lift: number;
  angle: number;
}
const [RIM, MIDDLE, TOP] = POOLS;
const DROPS = 9;
const JETS: readonly Jet[] = [
  ...Array.from({ length: 8 }, (_, i): Jet => ({ from: [RIM.radius + 0.25, 1.5], to: [MIDDLE.radius - 0.35, MIDDLE.water], lift: 1.5, angle: (i / 8) * Math.PI * 2 + Math.PI / 8 })),
  ...Array.from({ length: 12 }, (_, i): Jet => ({ from: [TOP.radius, TOP.water], to: [MIDDLE.radius - 0.15, MIDDLE.water], lift: 0.12, angle: (i / 12) * Math.PI * 2 })),
  ...Array.from({ length: 16 }, (_, i): Jet => ({ from: [MIDDLE.radius + 0.1, MIDDLE.water + 0.1], to: [MIDDLE.radius + 0.75, RIM.water], lift: 0.1, angle: ((i + 0.5) / 16) * Math.PI * 2 })),
];

/** L'eau de la fontaine : des gouttes qui suivent toujours les mêmes arcs, en un seul dessin. */
class Jets {
  readonly mesh = new InstancedMesh(new BoxGeometry(0.13, 0.13, 0.13), new MeshLambertMaterial({ color: 0xbdeefa, emissive: 0x4fb6d0, emissiveIntensity: 0.35, transparent: true, opacity: 0.85 }), JETS.length * DROPS);
  private readonly matrix = new Matrix4();

  constructor() {
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
  }

  update(time: number): void {
    let n = 0;
    JETS.forEach(({ from, to, lift, angle }, jet) => {
      for (let k = 0; k < DROPS; k++) {
        const t = (time * 0.85 + k / DROPS + hash(jet) * 0.4) % 1;
        const radius = from[0] + (to[0] - from[0]) * t;
        const y = from[1] + (to[1] - from[1]) * t * t + lift * 4 * t * (1 - t);
        const size = 0.75 + hash(k, jet) * 0.7;
        this.matrix.makeScale(size, size * (1 + t * 0.6), size).setPosition(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
        this.mesh.setMatrixAt(n++, this.matrix);
      }
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

interface Pigeon {
  root: Group;
  resting: Object3D;
  flying: Object3D;
  home: Point;
  from: Point;
  /** De 0 à 1 pendant un vol ; 1 : posé. */
  flight: number;
  wait: number;
}
const FLOCK = 9;
/** Un pigeon s'envole si l'on vient plus près que cela. */
const SHY = 3.2;
/** Au-delà, personne ne les voit bouger. */
const WATCHED = 95;

/** Ce qui bouge sur la place : l'eau de la fontaine, et des pigeons qui picorent puis s'envolent. */
export class PlazaLife {
  readonly root = new Group();
  private readonly jets = new Jets();
  private readonly pigeons: Pigeon[];
  private readonly free: (p: Point) => boolean;

  private readonly frozen: boolean;

  /** `free` : vrai si l'on peut se poser là. `frozen` : les jets de la fontaine restent pris dans la glace. */
  constructor(kit: Kit, free: (p: Point) => boolean, frozen = false) {
    this.free = free;
    this.frozen = frozen;
    this.jets.update(0);
    this.root.add(this.jets.mesh);
    this.pigeons = Array.from({ length: FLOCK }, (_, i) => {
      const [root, resting, flying] = [new Group(), kit.object(PIGEON, { voxel: 0.0625, sheltered: true }, 'pigeon:0'), kit.object(PIGEON_FLYING, { voxel: 0.0625, sheltered: true }, 'pigeon:1')];
      const home = this.perch(i);
      root.add(resting, flying);
      flying.visible = false;
      root.position.set(home.x, FLOOR, home.z);
      root.rotation.y = hash(i, 8) * 6;
      this.root.add(root);
      return { root, resting, flying, home, from: home, flight: 1, wait: hash(i) * 3 };
    });
  }

  /** Un endroit dégagé de la place, par groupes. */
  private perch(seed: number): Point {
    for (let k = 0; k < 24; k++) {
      const flock = Math.floor(hash(seed, k, 5) * 4) * (Math.PI / 2);
      const angle = flock + (hash(k, seed) - 0.5) * 0.9;
      const radius = 6 + hash(seed, k) * 8;
      const p = { x: Math.sin(angle) * radius, z: Math.cos(angle) * radius };
      if (this.free(p)) return p;
    }
    return { x: 0, z: 7 };
  }

  update(dt: number, time: number, player: { x: number; y: number; z: number }): void {
    const watched = Math.hypot(player.x, player.z) < WATCHED;
    this.root.visible = watched;
    if (!watched) return;
    if (!this.frozen) this.jets.update(time);
    this.pigeons.forEach((pigeon, i) => {
      const { root, resting, flying } = pigeon;
      if (pigeon.flight >= 1) {
        const { x, z } = root.position;
        // Picore, puis fait un petit pas de côté.
        resting.rotation.x = Math.max(0, Math.sin(time * 5 + i * 1.9)) * Math.max(0, Math.sin(time * 0.7 + i * 2.3)) * 0.9;
        pigeon.wait -= dt;
        if (pigeon.wait < 0) {
          pigeon.wait = 1 + Math.random() * 3;
          root.rotation.y += (Math.random() - 0.5) * 1.6;
        }
        if (Math.hypot(player.x - x, player.z - z) > SHY || player.y > 3) return;
        pigeon.from = { x, z };
        pigeon.home = this.perch(i + Math.floor(time * 10));
        pigeon.flight = 0;
        resting.rotation.x = 0;
      }
      const { from, home } = pigeon;
      const distance = Math.hypot(home.x - from.x, home.z - from.z);
      pigeon.flight = Math.min(1, pigeon.flight + dt / Math.max(1.1, distance / 7));
      const t = pigeon.flight;
      const landed = t >= 1;
      root.position.set(from.x + (home.x - from.x) * t, FLOOR + Math.sin(t * Math.PI) * (2 + distance * 0.16), from.z + (home.z - from.z) * t);
      root.rotation.y = Math.atan2(home.x - from.x, home.z - from.z);
      flying.scale.y = 1;
      flying.rotation.z = landed ? 0 : Math.sin(time * 26 + i) * 0.35;
      flying.visible = !landed;
      resting.visible = landed;
    });
  }

  dispose(): void {
    this.jets.mesh.geometry.dispose();
    this.jets.mesh.material.dispose();
    this.jets.mesh.dispose();
    this.root.clear();
  }
}
/** Les pattes sur la mosaïque. */
const FLOOR = 0.12;
