import {
  BackSide, Color, DataTexture, DirectionalLight, Fog, Group, HemisphereLight, LinearFilter, Mesh, PlaneGeometry, RedFormat, ShaderMaterial, SphereGeometry, Vector3, type Scene,
} from 'three';
import { advance, finish, type Job } from '../core/job';
import type { Kit } from '../core/kit';
import { hash } from '../core/model';
import type { Point } from '../core/nav';
import { CLOUD } from '../models/nature';
import type { Season } from '../season';
import { WATER_LEVEL } from './layout';
import type { Terrain } from './terrain';

interface Mood {
  hour: number;
  top: number;
  horizon: number;
  sun: number;
  power: number;
  ambient: number;
  night: number;
}

const MOODS: readonly Mood[] = [
  { hour: 0, top: 0x0f1a3a, horizon: 0x2b3f6b, sun: 0x8fa8e8, power: 0.7, ambient: 0.85, night: 1 },
  { hour: 5, top: 0x1c2b57, horizon: 0x57608f, sun: 0x9fb2ea, power: 0.7, ambient: 0.9, night: 1 },
  { hour: 6.8, top: 0x6f95d2, horizon: 0xffc7a1, sun: 0xffc08a, power: 1.7, ambient: 1.25, night: 0.4 },
  { hour: 9, top: 0x4aa3e8, horizon: 0xcdeaf5, sun: 0xfff0d2, power: 2.6, ambient: 1.6, night: 0 },
  { hour: 15, top: 0x3f9be6, horizon: 0xd3eef6, sun: 0xfff3da, power: 2.8, ambient: 1.65, night: 0 },
  { hour: 18, top: 0x5a8fd0, horizon: 0xffdba0, sun: 0xffd08a, power: 2.5, ambient: 1.4, night: 0.1 },
  { hour: 19.6, top: 0x5a5a9e, horizon: 0xff9a76, sun: 0xff9a5c, power: 1.9, ambient: 1.15, night: 0.6 },
  { hour: 21.2, top: 0x18264f, horizon: 0x4a5488, sun: 0x8fa8e8, power: 0.75, ambient: 0.9, night: 1 },
  { hour: 24, top: 0x0f1a3a, horizon: 0x2b3f6b, sun: 0x8fa8e8, power: 0.7, ambient: 0.85, night: 1 },
];

/** Lumière de chaque saison : la couleur de l'horizon s'en rapproche un peu, et le soleil chauffe plus ou moins. */
const AIR: Readonly<Record<Season, { tint: number; amount: number; power: number }>> = {
  summer: { tint: 0xffffff, amount: 0, power: 1 }, spring: { tint: 0xffe6ee, amount: 0.12, power: 0.98 },
  autumn: { tint: 0xffc98f, amount: 0.2, power: 0.94 }, winter: { tint: 0xe4ecf5, amount: 0.3, power: 0.72 },
};

const SHADOW_RANGE = 58;
/** Les nuages suivent le renard : ceux qui sortent d'un côté rentrent de l'autre. */
const CLOUDS = 420;
const around = (value: number, center: number): number => value - Math.round((value - center) / (CLOUDS * 2)) * CLOUDS * 2;

/** Ciel, soleil, brouillard et nuages, selon l'heure de la ville. */
export class Sky {
  readonly root = new Group();
  readonly sun = new DirectionalLight(0xffffff, 2);
  private readonly ambient = new HemisphereLight(0xffffff, 0x8a9a6a, 1.4);
  private readonly dome: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly clouds: { object: Group; speed: number }[] = [];
  private readonly fog = new Fog(0xffffff, 70, 330);
  private readonly kit: Kit;
  private readonly air: (typeof AIR)[Season];
  private readonly tint: Color;
  readonly horizon = new Color();
  readonly direction = new Vector3();
  night = 0;
  /** Recul de la caméra : la vue isométrique se prend de très loin, sans brouillard pour autant. */
  back = 0;

  constructor(kit: Kit, season: Season = 'summer') {
    this.kit = kit;
    this.air = AIR[season];
    this.tint = new Color(this.air.tint);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    const camera = this.sun.shadow.camera;
    camera.left = camera.bottom = -SHADOW_RANGE;
    camera.right = camera.top = SHADOW_RANGE;
    camera.far = 260;
    this.dome = new Mesh(new SphereGeometry(700, 24, 16), new ShaderMaterial({
      side: BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new Color() }, horizon: { value: new Color() }, sun: { value: new Color() }, direction: { value: new Vector3() }, night: { value: 0 } },
      vertexShader: 'varying vec3 vDirection; void main() { vDirection = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 top; uniform vec3 horizon; uniform vec3 sun; uniform vec3 direction; uniform float night;
        varying vec3 vDirection;
        void main() {
          vec3 d = normalize(vDirection);
          vec3 color = mix(horizon, top, pow(clamp(d.y * 1.5, 0.0, 1.0), 0.65));
          float glow = max(dot(d, direction), 0.0);
          color += sun * (pow(glow, 24.0) * 0.28 + smoothstep(0.9978, 0.9986, glow) * 1.4);
          vec3 cell = floor(d * 130.0);
          float star = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          color += vec3(0.9, 0.95, 1.0) * step(0.9975, star) * night * smoothstep(0.05, 0.3, d.y) * 0.8;
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.frustumCulled = false;
    this.root.add(this.dome, this.ambient, this.sun, this.sun.target);
    for (let i = 0; i < 22; i++) {
      const object = kit.object(CLOUD, { voxel: 0.8 }, 'cloud');
      object.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
      object.position.set((hash(i, 1) - 0.5) * CLOUDS * 2, 46 + hash(i, 2) * 24, (hash(i, 3) - 0.5) * CLOUDS * 2);
      object.scale.setScalar(0.8 + hash(i, 4) * 1.1);
      this.clouds.push({ object, speed: 0.8 + hash(i, 5) });
      this.root.add(object);
    }
  }

  attach(scene: Scene): void {
    scene.fog = this.fog;
  }

  shadows(on: boolean): void {
    this.sun.castShadow = on;
  }

  update(dt: number, hour: number, focus: Vector3): void {
    const next = MOODS.findIndex((m) => m.hour > hour);
    const [a, b] = [MOODS[Math.max(0, next - 1)], MOODS[next === -1 ? MOODS.length - 1 : next]];
    const t = b.hour === a.hour ? 0 : (hour - a.hour) / (b.hour - a.hour);
    const blend = (from: number, to: number) => from + (to - from) * t;
    const uniforms = this.dome.material.uniforms;
    (uniforms.top.value as Color).setHex(a.top).lerp(new Color(b.top), t);
    this.night = blend(a.night, b.night);
    this.horizon.setHex(a.horizon).lerp(new Color(b.horizon), t).lerp(this.tint, this.air.amount * (1 - this.night));
    (uniforms.horizon.value as Color).copy(this.horizon);
    this.sun.color.setHex(a.sun).lerp(new Color(b.sun), t);
    (uniforms.sun.value as Color).copy(this.sun.color);
    // Sur la neige, un plein soleil brûlerait l'image.
    this.sun.intensity = blend(a.power, b.power) * this.air.power;
    this.ambient.intensity = blend(a.ambient, b.ambient);
    this.ambient.color.copy(this.horizon).lerp(new Color(0xffffff), 0.45);
    uniforms.night.value = this.night;
    this.kit.night.value = this.night;
    this.fog.color.copy(this.horizon);
    this.fog.near = 70 + this.back;
    this.fog.far = 330 + this.back;

    // Le soleil traverse le ciel d'est en ouest ; la nuit, la lune prend sa place.
    const day = hour >= 5.8 && hour < 20.4;
    const course = day ? (hour - 5.8) / 14.6 : ((hour < 12 ? hour + 24 : hour) - 20.4) / 9.4;
    const angle = 0.28 + course * (Math.PI - 0.56);
    this.direction.set(Math.cos(angle) * 0.85, Math.sin(angle), 0.5).normalize();
    (uniforms.direction.value as Vector3).copy(this.direction);
    this.dome.position.copy(focus);
    // Par pas entiers : sinon les ombres tremblent quand on marche.
    const [x, z] = [Math.round(focus.x / 2) * 2, Math.round(focus.z / 2) * 2];
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x, 0, z).addScaledVector(this.direction, 120);

    for (const { object, speed } of this.clouds) {
      object.position.x = around(object.position.x + speed * dt, focus.x);
      object.position.z = around(object.position.z, focus.z);
    }
  }

  dispose(): void {
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.sun.dispose();
  }
}

/** Carte des profondeurs, autour du renard seulement : points par côté, et mètres couverts. */
const MAP = 320;
const SPAN = 640;
/** Écart avant de la redessiner ailleurs, et temps accordé par image, en millisecondes. */
const [DRIFT, PATIENCE] = [90, 1.2];

/** Mer : la profondeur sous chaque point donne la couleur et l'écume du rivage. */
export class Water {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly terrain: Terrain;
  private depth: DataTexture;
  private spare: DataTexture;
  private center: Point;
  private work: { job: Job; center: Point } | null = null;

  constructor(terrain: Terrain, at: Point) {
    this.terrain = terrain;
    const texture = () => {
      const map = new DataTexture(new Uint8Array(MAP * MAP), MAP, MAP, RedFormat);
      map.minFilter = map.magFilter = LinearFilter;
      return map;
    };
    this.depth = texture();
    this.spare = texture();
    this.center = { x: at.x, z: at.z };
    finish(this.sound(this.depth, this.center));
    const half = SPAN / 2;
    const { x: cx, z: cz } = this.center;
    const size = 1500;
    this.mesh = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uDepth: { value: this.depth }, uCenter: { value: new Vector3(cx, half, cz) }, uHorizon: { value: new Color() },
        uSun: { value: new Color() }, uDirection: { value: new Vector3() }, uLight: { value: 1 }, uBack: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime; varying vec3 vWorld;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform sampler2D uDepth; uniform vec3 uCenter; uniform vec3 uHorizon; uniform vec3 uSun; uniform vec3 uDirection; uniform float uLight; uniform float uBack;
        varying vec3 vWorld;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          vec2 at = (floor(vWorld.xz * 2.0) + 0.5) / 2.0;
          vec2 uv = (at - uCenter.xz) / (2.0 * uCenter.y) + 0.5;
          float ground = -4.0;
          if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) ground = texture2D(uDepth, uv).r * 5.0 - 4.0;
          float depth = ${WATER_LEVEL.toFixed(2)} - ground;
          vec3 color = mix(vec3(0.13, 0.58, 0.66), vec3(0.03, 0.27, 0.47), smoothstep(0.2, 2.6, depth));
          vec3 view = normalize(cameraPosition - vWorld);
          vec3 normal = vec3(0.0, 1.0, 0.0);
          float ripple = hash(floor(at) + floor(uTime * 1.6 + hash(floor(at)) * 7.0));
          color += step(0.965, ripple) * 0.16;
          color *= uLight;
          color = mix(color, uHorizon, 0.42 * pow(1.0 - max(dot(view, normal), 0.0), 3.0));
          color += uSun * pow(max(dot(reflect(-uDirection, normal), view), 0.0), 60.0) * 0.5;
          float wave = sin(uTime * 1.4 + (at.x + at.y) * 0.35) * 0.07;
          float foam = 1.0 - step(0.2 + wave, depth);
          foam = max(foam, (step(0.45 + wave, depth) - step(0.53 + wave, depth)) * 0.55);
          color = mix(color, vec3(1.0) * uLight, foam * 0.85);
          float haze = smoothstep(90.0, 340.0, distance(cameraPosition, vWorld) - uBack);
          gl_FragColor = vec4(mix(color, uHorizon, haze), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.position.set(cx, WATER_LEVEL, cz);
  }

  /** Relève les profondeurs, une rangée à la fois. */
  private *sound(map: DataTexture, { x, z }: Point): Job {
    const data = map.image.data as Uint8Array;
    for (let j = 0; j < MAP; j++) {
      for (let i = 0; i < MAP; i++) {
        const h = this.terrain.height(x + ((i + 0.5) / MAP - 0.5) * SPAN, z + ((j + 0.5) / MAP - 0.5) * SPAN);
        data[i + j * MAP] = Math.max(0, Math.min(255, ((h + 4) / 5) * 255));
      }
      yield;
    }
    map.needsUpdate = true;
  }

  private follow({ x, z }: Point): void {
    this.mesh.position.x = x;
    this.mesh.position.z = z;
    if (!this.work && Math.max(Math.abs(x - this.center.x), Math.abs(z - this.center.z)) > DRIFT) {
      const center = { x, z };
      this.work = { job: this.sound(this.spare, center), center };
    }
    if (!this.work || !advance(this.work.job, PATIENCE)) return;
    this.center = this.work.center;
    this.work = null;
    [this.depth, this.spare] = [this.spare, this.depth];
    const { uDepth, uCenter } = this.mesh.material.uniforms;
    uDepth.value = this.depth;
    (uCenter.value as Vector3).set(this.center.x, SPAN / 2, this.center.z);
  }

  update(time: number, sky: Sky, player: Point): void {
    this.follow(player);
    const { uniforms } = this.mesh.material;
    uniforms.uBack.value = sky.back;
    uniforms.uTime.value = time;
    (uniforms.uHorizon.value as Color).copy(sky.horizon);
    (uniforms.uSun.value as Color).copy(sky.sun.color);
    (uniforms.uDirection.value as Vector3).copy(sky.direction);
    uniforms.uLight.value = 1 - sky.night * 0.58;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.depth.dispose();
    this.spare.dispose();
  }
}
