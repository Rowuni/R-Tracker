import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Euler, Vector3, type Object3D } from 'three';

interface Particle {
  position: Vector3;
  velocity: Vector3;
  spin: Vector3;
  turn: Vector3;
  size: number;
  life: number;
  age: number;
  gravity: number;
  drag: number;
  color: Color;
  rise: boolean;
}

const MAX = 1800;
const PARTY = [0xff6b6b, 0xffd166, 0x5bd1b0, 0x6fa8ff, 0xff8fab, 0xb28dff, 0xffffff];

/** Confettis, poussière, fumée et feux d'artifice : un seul objet pour toutes les particules. */
export class Effects {
  private readonly mesh: InstancedMesh;
  private readonly particles: Particle[] = [];
  private readonly matrix = new Matrix4();
  private readonly rotation = new Quaternion();
  private readonly scale = new Vector3();
  private show: { at: Vector3; left: number; next: number; spread: number } | null = null;
  private readonly rockets: { position: Vector3; velocity: Vector3; fuse: number; color: number }[] = [];
  /** Appelé au départ d'une fusée, quand elle éclate, et quand une étoile tombe. */
  onRocket: ((what: 'whistle' | 'boom' | 'star') => void) | null = null;
  private time = 0;

  constructor() {
    this.mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ transparent: true, opacity: 0.95 }), MAX);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.setColorAt(0, new Color(0xffffff));
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  get object(): Object3D {
    return this.mesh;
  }

  private emit(at: Vector3, speed: Vector3, color: number, options: Partial<Pick<Particle, 'size' | 'life' | 'gravity' | 'drag' | 'rise'>> = {}): void {
    if (this.particles.length >= MAX) this.particles.shift();
    const r = () => Math.random() - 0.5;
    this.particles.push({
      position: at.clone(), velocity: speed, spin: new Vector3(r() * 12, r() * 12, r() * 12), turn: new Vector3(r() * 6, r() * 6, r() * 6),
      size: 0.14, life: 1.6, gravity: 9, drag: 1.2, rise: false, age: 0, color: new Color(color), ...options,
    });
  }

  confetti(x: number, y: number, z: number, count = 90): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 5;
      this.emit(new Vector3(x, y, z), new Vector3(Math.cos(a) * speed, 5 + Math.random() * 6, Math.sin(a) * speed), PARTY[i % PARTY.length], { life: 1.8 + Math.random(), gravity: 7, size: 0.1 + Math.random() * 0.1 });
    }
  }

  sparkle(x: number, y: number, z: number, color = 0xffc04d): void {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      this.emit(new Vector3(x, y, z), new Vector3(Math.cos(a) * 2.6, 2 + Math.random() * 3, Math.sin(a) * 2.6), i % 3 ? color : 0xffffff, { life: 0.7, size: 0.1 });
    }
  }

  scent(x: number, y: number, z: number, color: number): void {
    for (let i = 0; i < 3; i++) this.emit(new Vector3(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3), new Vector3(0, 0.25 + Math.random() * 0.2, 0), i ? color : 0xffffff, { life: 2.2, size: 0.17 - i * 0.03, gravity: 0, drag: 0.4 });
  }

  /** Sillage d'une étoile filante ; `size` : à l'échelle de l'étoile. */
  comet(x: number, y: number, z: number, color: number, size = 1): void {
    const near = (value: number) => value + (Math.random() - 0.5) * 0.9 * size;
    for (let i = 0; i < 4; i++) this.emit(new Vector3(near(x), near(y), near(z)), new Vector3(0, -0.4, 0), i % 2 ? color : 0xffffff, { life: 1.1 + Math.random() * 0.7, size: (0.5 - i * 0.08) * size, gravity: 0, drag: 0.3 });
  }

  puff(x: number, y: number, z: number, color = 0xe8dcc4, count = 2): void {
    for (let i = 0; i < count; i++) {
      this.emit(new Vector3(x + (Math.random() - 0.5) * 0.4, y + 0.08, z + (Math.random() - 0.5) * 0.4), new Vector3((Math.random() - 0.5) * 0.9, 0.7 + Math.random() * 0.5, (Math.random() - 0.5) * 0.9), color, { life: 0.55, size: 0.14, gravity: 0.4 });
    }
  }

  smoke(x: number, y: number, z: number, color = 0xf4f1ec): void {
    this.emit(new Vector3(x, y, z), new Vector3(0.35 + Math.random() * 0.2, 1.1, (Math.random() - 0.5) * 0.3), color, { life: 3.2, size: 0.42, gravity: -0.12, drag: 0.3, rise: true });
  }

  /** Un tas de feuilles qui explose. */
  leaves(x: number, y: number, z: number): void {
    for (let i = 0; i < 46; i++) {
      const [a, speed] = [Math.random() * Math.PI * 2, 1 + Math.random() * 3];
      this.emit(new Vector3(x, y, z), new Vector3(Math.cos(a) * speed, 2.5 + Math.random() * 4, Math.sin(a) * speed), [0xd9772b, 0xe8a33a, 0xb8472c][i % 3], { life: 1.6 + Math.random() * 1.2, gravity: 3, drag: 1.6, size: 0.17 });
    }
  }

  splash(x: number, y: number, z: number): void {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      this.emit(new Vector3(x, y, z), new Vector3(Math.cos(a) * 2, 2.5 + Math.random() * 2.5, Math.sin(a) * 2), i % 2 ? 0xffffff : 0x9fe0f0, { life: 0.8, size: 0.13 });
    }
  }

  /** Des fusées, l'une après l'autre ; `spread` : largeur d'où elles partent. */
  fireworks(x: number, y: number, z: number, count: number, spread = 14): void {
    this.show = { at: new Vector3(x, y, z), left: count, next: this.time, spread };
  }

  private launch({ at, spread }: { at: Vector3; spread: number }): void {
    const r = () => Math.random() - 0.5;
    const position = new Vector3(at.x + r() * spread, at.y + 0.3, at.z + r() * spread);
    this.rockets.push({ position, velocity: new Vector3(r() * 3, 19 + Math.random() * 4, r() * 3), fuse: 0.85 + Math.random() * 0.3, color: PARTY[Math.floor(Math.random() * PARTY.length)] });
    this.puff(position.x, position.y, position.z, 0xf4f1ec, 6);
    this.onRocket?.('whistle');
  }

  private burst(at: Vector3, color: number): void {
    for (let i = 0; i < 110; i++) {
      const direction = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(7 + Math.random() * 4);
      this.emit(at, direction, i % 5 ? color : 0xffffff, { life: 1.5 + Math.random() * 0.8, size: 0.3, gravity: 2.6, drag: 1.5 });
    }
    this.onRocket?.('boom');
  }

  update(dt: number): void {
    this.time += dt;
    if (this.show && this.time >= this.show.next) {
      this.launch(this.show);
      this.show.next = this.time + 0.3 + Math.random() * 0.45;
      if (--this.show.left <= 0) this.show = null;
    }
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const { position, velocity, color } = this.rockets[i];
      position.addScaledVector(velocity, dt);
      velocity.y -= 9 * dt;
      this.emit(position, new Vector3((Math.random() - 0.5) * 0.8, -1.5, (Math.random() - 0.5) * 0.8), Math.random() < 0.5 ? 0xffd166 : 0xffffff, { life: 0.4, size: 0.16, gravity: 1 });
      this.rockets[i].fuse -= dt;
      if (this.rockets[i].fuse > 0) continue;
      this.rockets.splice(i, 1);
      this.burst(position, color);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.velocity.y -= p.gravity * dt;
      p.velocity.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.position.addScaledVector(p.velocity, dt);
      p.turn.addScaledVector(p.spin, dt * (p.rise ? 0.05 : 1));
    }
    this.particles.forEach((p, i) => {
      const t = p.age / p.life;
      const size = p.size * (p.rise ? (0.5 + t * 1.6) * (1 - t * t) : Math.min(1, (1 - t) * 2.5));
      this.rotation.setFromEuler(new Euler(p.turn.x, p.turn.y, p.turn.z));
      this.matrix.compose(p.position, this.rotation, this.scale.setScalar(Math.max(size, 0.001)));
      this.mesh.setMatrixAt(i, this.matrix);
      this.mesh.setColorAt(i, p.color);
    });
    this.mesh.count = this.particles.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  clear(): void {
    this.particles.length = 0;
    this.rockets.length = 0;
    this.show = null;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.mesh.dispose();
  }
}
