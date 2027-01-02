import {
  BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Sphere, Vector3, type IUniform, type Material, type Object3D, type WebGLProgramParametersWithUniforms,
} from 'three';
import type { Footing } from './colliders';
import { footingsOf, type Precision } from './footing';
import type { Job } from './job';
import { MeshData } from './mesh-data';
import type { Model } from './model';
import type { Piece } from './pool';
import { meshJob, meshVoxels, shellOf, voxelize, type Shell } from './voxel';

/** `precise` et `blocks` : finesse des obstacles. */
export interface KitOptions extends Precision {
  /** Taille d'un cube, en mètres. */
  voxel: number;
  /** Taille des cubes au loin, pour ce qui se répète des centaines de fois. */
  distant?: number;
  /** Mouvement calculé par la carte graphique. */
  motion?: Motion;
  /** La neige n'y tient pas : ce qui bouge, ce qui se lit, ce que l'on déneige. */
  sheltered?: boolean;
}

/** Ce que la saison change aux modèles. */
export interface Dress {
  /** 1 : tout ce qui est à ciel ouvert blanchit. */
  snow: number;
  /** Couleurs remplacées, dans tous les modèles. */
  colors: ReadonlyMap<number, number>;
  /** Modèles remplacés, d'après leur clé. */
  models: Readonly<Record<string, Model>>;
}
const SNOW = 0xf4f8fc;
const PLAIN: Dress = { snow: 0, colors: new Map(), models: {} };

/** sway : feuillage dans le vent. face : tourné vers la caméra. bob : monte et descend doucement. flat : posé au ras du sol, sans clignoter. */
type Motion = 'sway' | 'face' | 'bob' | 'flat';

interface Shape {
  /** Absente si le modèle est vide : pas de chapeau. */
  geometry: BufferGeometry | null;
  /** Version allégée, pour les exemplaires éloignés. */
  light: BufferGeometry | null;
  /** De quoi tirer la version allégée, tant qu'elle n'existe pas. */
  shell: Shell | null;
  footings: readonly Footing[];
}

type Recipe = Pick<KitOptions, 'voxel' | 'motion' | 'sheltered'>;

/** Objet rendu transparent : de quoi le remettre comme avant. */
interface Ghost {
  meshes: { mesh: Mesh; plain: Material; veil: Mesh; shadow: boolean }[];
  veils: ReadonlyMap<Material, Veil>;
}
/** Les deux matières d'un objet transparent : ce qu'on voit, et sa profondeur. */
interface Veil {
  clear: Material;
  depth: Material;
}

/** Une couche sur les toits en pente, dont on ne voit sinon que la tranche des tuiles. Posée avant le reste : la cheminée la traverse. */
const snowOn = (model: Model, voxel: number): Model =>
  model.filter(({ kind, size, cut }) => kind === 'prism' && !cut && size[1] >= 0.75).map((roof) => ({ ...roof, at: [roof.at[0], roof.at[1] + voxel, roof.at[2]], color: SNOW }));

export function toGeometry(data: MeshData): BufferGeometry {
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(data.positions, 3))
    .setAttribute('normal', new BufferAttribute(data.normals, 4, true))
    .setAttribute('color', new BufferAttribute(data.colors, 4, true))
    .setIndex(new BufferAttribute(data.indices, 1));
}

const sampleCube = (): BufferGeometry => {
  const data = new MeshData();
  data.quad([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], [0, 0, 1], 0xffffff);
  return toGeometry(data);
};

/** Donne d'avance la taille de l'objet : three.js parcourrait tous ses points la première fois qu'on le voit. */
function sized(geometry: BufferGeometry, { bordered: { size }, origin }: Shell, voxel: number): BufferGeometry {
  const middle = new Vector3(...origin.map((from, axis) => (from + size[axis] / 2) * voxel));
  geometry.boundingSphere = new Sphere(middle, (Math.hypot(...size) / 2) * voxel);
  return geometry;
}

const PLACE = /* glsl */ `
  #ifdef USE_INSTANCING
    vec2 placedAt = instanceMatrix[3].xz;
  #else
    vec2 placedAt = modelMatrix[3].xz;
  #endif
`;
const BOB = 'transformed.y += sin(uTime * 1.6 + placedAt.x) * 0.16;';
const MOTIONS: Readonly<Record<Motion, string>> = {
  sway: /* glsl */ `${PLACE}
    float swayBy = max(0.0, position.y - 0.6) * 0.022;
    transformed.x += sin(uTime * 1.3 + placedAt.x * 0.35 + position.y * 0.4) * swayBy;
    transformed.z += cos(uTime * 1.1 + placedAt.y * 0.35 + position.y * 0.3) * swayBy;`,
  face: /* glsl */ `${PLACE}
    transformed.xz = vec2(transformed.x * cos(uView) + transformed.z * sin(uView), transformed.z * cos(uView) - transformed.x * sin(uView));
    ${BOB}`,
  bob: `${PLACE}${BOB}`,
  flat: '',
};

/** Nuance chaque cube et souligne ses arêtes de près, sans géométrie de plus. */
const VOXEL_FRAGMENT = /* glsl */ `
  vec3 cellPosition = (vLocal - vLocalNormal * uVoxel * 0.5) / uVoxel;
  vec3 cellIndex = floor(cellPosition + 0.0001);
  float cellNoise = fract(sin(dot(cellIndex, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  vec3 cellEdge = abs(fract(cellPosition + 0.0001) - 0.5) * 2.0;
  cellEdge *= 1.0 - abs(vLocalNormal);
  float edge = max(cellEdge.x, max(cellEdge.y, cellEdge.z));
  float detail = 1.0 - smoothstep(0.08, 0.35, length(fwidth(vLocal)) / uVoxel);
  diffuseColor.rgb *= mix(1.0, 0.93 + 0.12 * cellNoise, 0.35 + 0.65 * detail);
  if (vLocalNormal.y > 0.5 && vColor.a > 0.95) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97), uSnow * (0.86 + 0.14 * cellNoise));
  diffuseColor.rgb *= 1.0 - 0.13 * smoothstep(0.84, 0.98, edge) * detail;
`;

/** Matière dans `vColor.a` : le jour, une vitre reflète le ciel ; la nuit, elle s'éclaire. */
const COLORS = /* glsl */ `
  diffuseColor.rgb *= vColor.rgb;
  if (vColor.a > 0.8) {${VOXEL_FRAGMENT}}
  else if (vColor.a > 0.5) diffuseColor.rgb = mix(vec3(0.32, 0.55, 0.68), diffuseColor.rgb * 0.5, uNight);
`;
const GLOW = /* glsl */ `
  if (vColor.a < 0.5) totalEmissiveRadiance += vColor.rgb * mix(0.35, 0.95, uNight);
  else if (vColor.a < 0.8) totalEmissiveRadiance += vColor.rgb * uNight * 0.85;
`;

/** Transforme les modèles en objets 3D faits de cubes, et partage leurs géométries. */
export class Kit {
  readonly time: IUniform<number> = { value: 0 };
  /** 0 : plein jour, 1 : nuit. */
  readonly night: IUniform<number> = { value: 0 };
  /** Direction de la caméra : les pancartes lui font face. */
  readonly view: IUniform<number> = { value: 0 };
  readonly dress: Dress;
  private readonly cache = new Map<string, Shape>();
  private readonly materials = new Map<string, MeshLambertMaterial>();
  private readonly ghosts = new WeakMap<Object3D, Ghost>();
  /** Déjà servies : jetées, la carte graphique devrait les refaire en pleine partie, et l'image se figerait. */
  private readonly spares = new Map<Material, Veil[]>();

  constructor(dress: Dress = PLAIN) {
    this.dress = dress;
  }

  private get snowy(): boolean {
    return this.dress.snow > 0;
  }

  /** Le modèle tel que la saison le montre. */
  private dressed(model: Model, { voxel, sheltered = false }: KitOptions, key?: string): Model {
    const { snow, colors, models } = this.dress;
    const own = key === undefined ? undefined : models[key];
    if (own) return own;
    const painted = colors.size === 0 || !model.some(({ color }) => colors.has(color)) ? model : model.map((prim) => ({ ...prim, color: colors.get(prim.color) ?? prim.color }));
    return snow > 0 && !sheltered ? [...snowOn(painted, voxel), ...painted] : painted;
  }

  /** Le même modèle en plus gros cubes : quatre fois moins de triangles, et de loin rien ne se voit. */
  private coarse(model: Model, options: KitOptions, voxel: number, key: string): BufferGeometry {
    const shell = shellOf(voxelize(this.dressed(model, { ...options, voxel }, key), voxel));
    return sized(toGeometry(meshVoxels(shell, voxel, { shaded: false, weathered: this.snowy })), shell, voxel);
  }

  private shape(model: Model, options: KitOptions, key?: string): Shape {
    const { voxel, precise, blocks } = options;
    const known = key === undefined ? undefined : this.cache.get(key);
    if (known) return known;
    let geometry: BufferGeometry | null = null;
    let shell: Shell | null = null;
    let footings: Footing[] = [];
    if (model.length > 0) {
      const grid = voxelize(this.dressed(model, options, key), voxel);
      shell = shellOf(grid);
      geometry = sized(toGeometry(meshVoxels(shell, voxel, { weathered: this.snowy })), shell, voxel);
      footings = footingsOf(grid, voxel, { precise, blocks });
    }
    const shape: Shape = { geometry, light: null, shell, footings };
    this.cache.set(key ?? `#${this.cache.size}`, shape);
    return shape;
  }

  /** Prépare un modèle par petites étapes : le poser ensuite ne coûte presque rien. */
  *prepare(model: Model, options: KitOptions, key: string): Job {
    const { voxel, distant, precise, blocks } = options;
    if (model.length === 0 || this.cache.has(key)) return;
    const grid = voxelize(this.dressed(model, options, key), voxel);
    yield;
    const shell = shellOf(grid);
    yield;
    const geometry = sized(toGeometry(yield* meshJob(shell, voxel, { weathered: this.snowy })), shell, voxel);
    const light = distant ? this.coarse(model, options, distant, key) : sized(toGeometry(yield* meshJob(shell, voxel, { shaded: false, weathered: this.snowy })), shell, voxel);
    const footings = footingsOf(grid, voxel, { precise, blocks });
    // Posé d'un coup entre-temps : cette version-là sert déjà.
    if (this.cache.has(key)) return;
    this.cache.set(key, { geometry, light, shell: null, footings });
  }

  footings(model: Model, options: KitOptions, key: string): readonly Footing[] {
    return this.shape(model, options, key).footings;
  }

  material({ voxel, motion, sheltered = false }: KitOptions): MeshLambertMaterial {
    const key = `${voxel}:${motion}:${sheltered}`;
    let material = this.materials.get(key);
    if (!material) {
      material = this.create({ voxel, motion, sheltered });
      this.materials.set(key, material);
    }
    return material;
  }

  private create({ voxel, motion, sheltered }: Recipe): MeshLambertMaterial {
    const flat = motion === 'flat';
    const material = new MeshLambertMaterial({ vertexColors: true, polygonOffset: flat, polygonOffsetFactor: flat ? -2 : 0, polygonOffsetUnits: flat ? -4 : 0 });
    material.onBeforeCompile = (shader) => this.compile(shader, { voxel, motion, sheltered });
    material.customProgramCacheKey = () => `cubes:${motion}`;
    material.userData.recipe = { voxel, motion, sheltered } satisfies Recipe;
    return material;
  }

  private copy(material: Material): Material {
    const recipe = material.userData.recipe as Recipe | undefined;
    return recipe ? this.create(recipe) : material.clone();
  }

  /** Un cube de chaque sorte, à dessiner une fois au chargement : plus aucun effet ne se prépare en pleine partie. */
  samples(): Group {
    const group = new Group();
    const cube = sampleCube();
    for (const motion of [undefined, 'sway', 'face', 'bob', 'flat'] as const) {
      const plain = this.material({ voxel: 1, motion });
      const veil = this.veil(plain);
      for (const material of [plain, veil.clear, veil.depth]) {
        for (const shadow of [true, false]) {
          for (const mesh of [new Mesh(cube, material), new InstancedMesh(cube, material, 1)]) {
            mesh.receiveShadow = shadow;
            mesh.castShadow = shadow;
            group.add(mesh);
          }
        }
      }
      this.keep(plain, veil);
    }
    return group;
  }

  private veil(plain: Material): Veil {
    const spare = this.spares.get(plain)?.pop();
    if (spare) return spare;
    const [clear, depth] = [this.copy(plain), this.copy(plain)];
    clear.transparent = depth.transparent = true;
    depth.colorWrite = false;
    return { clear, depth };
  }

  private keep(plain: Material, veil: Veil): void {
    // Une enseigne a sa propre matière : elle ne resservirait à rien d'autre.
    if (!plain.userData.recipe) {
      veil.clear.dispose();
      veil.depth.dispose();
      return;
    }
    const spares = this.spares.get(plain);
    if (spares) spares.push(veil);
    else this.spares.set(plain, [veil]);
  }

  /** Sa profondeur est dessinée d'abord : on voit à travers l'objet, pas ses faces cachées. `order` : du plus loin au plus proche. */
  fade(object: Object3D, opacity: number, order = 0): void {
    let ghost = this.ghosts.get(object);
    if (opacity >= 1) {
      if (!ghost) return;
      for (const { mesh, plain, veil, shadow } of ghost.meshes) {
        mesh.material = plain;
        mesh.renderOrder = 0;
        mesh.receiveShadow = shadow;
        mesh.remove(veil);
      }
      ghost.veils.forEach((veil, plain) => this.keep(plain, veil));
      this.ghosts.delete(object);
      return;
    }
    if (!ghost) {
      const veils = new Map<Material, Veil>();
      ghost = { meshes: [], veils };
      const meshes: Mesh[] = [];
      object.traverse((o) => { if (o instanceof Mesh) meshes.push(o); });
      for (const mesh of meshes) {
        const plain = mesh.material as Material;
        const pair = veils.get(plain) ?? this.veil(plain);
        veils.set(plain, pair);
        const veil = new Mesh(mesh.geometry, pair.depth);
        ghost.meshes.push({ mesh, plain, veil, shadow: mesh.receiveShadow });
        mesh.material = pair.clear;
        mesh.add(veil);
      }
      this.ghosts.set(object, ghost);
    }
    for (const { mesh, veil } of ghost.meshes) {
      (mesh.material as Material).opacity = opacity;
      veil.renderOrder = order * 2 + 1;
      mesh.renderOrder = order * 2 + 2;
    }
  }

  private compile(shader: WebGLProgramParametersWithUniforms, { voxel, motion, sheltered }: Recipe): void {
    shader.uniforms.uTime = this.time;
    shader.uniforms.uNight = this.night;
    shader.uniforms.uView = this.view;
    shader.uniforms.uVoxel = { value: voxel };
    // Une pancarte tournée vers la caméra n'a pas de dessus.
    shader.uniforms.uSnow = { value: sheltered || motion === 'face' ? 0 : this.dress.snow };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uView;\nvarying vec3 vLocal;\nvarying vec3 vLocalNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLocal = position;\nvLocalNormal = normal;\n${motion ? MOTIONS[motion] : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nuniform float uVoxel;\nuniform float uSnow;\nvarying vec3 vLocal;\nvarying vec3 vLocalNormal;')
      .replace('#include <color_fragment>', COLORS)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${GLOW}`);
  }

  /** `key` : même clé, même géométrie. */
  object(model: Model, options: KitOptions, key?: string): Group {
    const group = new Group();
    const { geometry } = this.shape(model, options, key);
    if (geometry) {
      const mesh = new Mesh(geometry, this.material(options));
      mesh.castShadow = mesh.receiveShadow = true;
      // La matière ne bouge jamais seule : c'est l'objet entier que l'on déplace.
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    return group;
  }

  /** De quoi dessiner beaucoup d'exemplaires d'un modèle d'un coup. */
  piece(model: Model, options: KitOptions, key: string, shadow = true): Piece {
    const shape = this.shape(model, options, key);
    if (shape.shell) {
      shape.light = options.distant ? this.coarse(model, options, options.distant, key) : sized(toGeometry(meshVoxels(shape.shell, options.voxel, { shaded: false, weathered: this.snowy })), shape.shell, options.voxel);
      // Elle a servi : quelques centaines de modèles en garderaient des dizaines de Mo.
      shape.shell = null;
    }
    const geometry = shape.geometry ?? new BufferGeometry();
    return { geometry, light: shape.light ?? geometry, material: this.material(options), shadow };
  }

  dispose(): void {
    for (const { geometry, light } of this.cache.values()) {
      geometry?.dispose();
      light?.dispose();
    }
    for (const material of this.materials.values()) material.dispose();
    for (const { clear, depth } of [...this.spares.values()].flat()) {
      clear.dispose();
      depth.dispose();
    }
    this.spares.clear();
    this.cache.clear();
    this.materials.clear();
  }
}

export function at(x: number, y: number, z: number, yaw = 0, scale = 1): Matrix4 {
  return new Matrix4().makeRotationY(yaw).scale({ x: scale, y: scale, z: scale } as never).setPosition(x, y, z);
}
