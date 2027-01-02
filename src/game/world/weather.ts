import { BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Vector2, Vector3 } from 'three';
import type { Season } from '../season';

interface Fall {
  count: number;
  /** Côté d'un flocon ou d'un pétale, en mètres. */
  size: number;
  /** Vitesse de chute, en m/s ; négative : ça monte. */
  speed: number;
  /** Largeur du balancement, en mètres. */
  sway: number;
  /** Dérive du vent, en m/s. */
  wind: number;
  colors: readonly number[];
  /** Des lucioles : elles ne sortent que la nuit, et brillent. */
  nocturnal?: boolean;
}

const FALLS: Readonly<Record<Season, Fall>> = {
  winter: { count: 1500, size: 0.09, speed: 1.7, sway: 0.5, wind: 0.6, colors: [0xffffff, 0xeaf3fb] },
  spring: { count: 170, size: 0.11, speed: 0.75, sway: 1.1, wind: 1.1, colors: [0xffc2d4, 0xf6a5bf, 0xffe3ec] },
  summer: { count: 110, size: 0.1, speed: -0.12, sway: 1.6, wind: 0.05, colors: [0xffe27a, 0xd8ff8a], nocturnal: true },
  autumn: { count: 200, size: 0.15, speed: 1.05, sway: 1.5, wind: 1.3, colors: [0xd9772b, 0xe8a33a, 0xb8472c] },
};

/** Volume où ça tombe, autour du renard, en mètres. */
const [WIDE, TALL] = [56, 22];
/** Secondes entre deux averses de neige. */
const SPELL = 150;

/** Part de ce qui tombe en ce moment, de 0 à 1 : la neige vient par averses, le reste ne s'arrête jamais. */
export function strengthOf(season: Season, time: number, night: number): number {
  if (season === 'summer') return Math.min(1, Math.max(0, night * 1.6 - 0.6));
  return season === 'winter' ? Math.min(1, Math.max(0, 0.45 + Math.cos((time / SPELL) * Math.PI * 2))) : 1;
}

/** Flocons, pétales, lucioles ou feuilles mortes : la carte graphique les fait tomber autour du renard. */
export class Weather {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly season: Season;
  private readonly fall: Fall;

  constructor(season: Season) {
    this.season = season;
    const { count, size, speed, sway, wind, colors, nocturnal = false } = this.fall = FALLS[season];
    const [seeds, tints] = [new Float32Array(count * 3), new Float32Array(count * 3)];
    for (let i = 0; i < count; i++) {
      seeds.set([Math.random(), Math.random(), Math.random()], i * 3);
      new Color(colors[i % colors.length]).toArray(tints, i * 3);
    }
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(seeds, 3)).setAttribute('tint', new BufferAttribute(tints, 3));
    this.points = new Points(geometry, new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uCenter: { value: new Vector3() }, uHeight: { value: 1 }, uLight: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform vec3 uCenter; uniform float uHeight; attribute vec3 tint; varying vec3 vTint; varying float vFade;
        const vec3 box = vec3(${WIDE.toFixed(1)}, ${TALL.toFixed(1)}, ${WIDE.toFixed(1)});
        void main() {
          float own = fract(position.x * 7.0 + position.z * 13.0) * 6.283;
          vec3 at = position * box + vec3(uTime * ${wind.toFixed(2)}, -uTime * ${speed.toFixed(2)} * (0.8 + 0.4 * position.x), uTime * ${(wind * 0.4).toFixed(2)});
          at.xz += vec2(sin(uTime * 0.9 + own), cos(uTime * 0.7 + own)) * ${(sway / 2).toFixed(2)};
          // Ce qui sort d'un côté rentre de l'autre : les flocons ne suivent pas le renard.
          vec3 low = uCenter - vec3(box.x * 0.5, 2.0, box.z * 0.5);
          at = low + mod(at - low, box);
          vec4 seen = viewMatrix * vec4(at, 1.0);
          gl_Position = projectionMatrix * seen;
          // Contre la caméra, un flocon serait un gros carré.
          float near = smoothstep(2.5, 6.0, gl_Position.w);
          gl_PointSize = max(1.0, ${size.toFixed(3)} * (0.7 + 0.6 * position.y) * uHeight * projectionMatrix[1][1] / gl_Position.w);
          vTint = tint;
          vFade = near * smoothstep(box.x * 0.5, box.x * 0.36, distance(at.xz, uCenter.xz))${nocturnal ? ' * (0.35 + 0.65 * max(0.0, sin(uTime * 1.7 + own * 3.0)))' : ''};
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLight; varying vec3 vTint; varying float vFade;
        void main() {
          if (vFade < 0.02) discard;
          gl_FragColor = vec4(vTint * uLight, vFade);
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false;
    const size2 = new Vector2();
    this.points.onBeforeRender = (renderer) => { this.points.material.uniforms.uHeight.value = renderer.getDrawingBufferSize(size2).y / 2; };
  }

  update(time: number, center: Vector3, night: number): void {
    const { uniforms } = this.points.material;
    uniforms.uTime.value = time;
    (uniforms.uCenter.value as Vector3).copy(center);
    uniforms.uLight.value = this.fall.nocturnal ? 1 : 1 - night * 0.55;
    const shown = Math.round(this.fall.count * strengthOf(this.season, time, night));
    this.points.visible = shown > 0;
    this.points.geometry.setDrawRange(0, shown);
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
