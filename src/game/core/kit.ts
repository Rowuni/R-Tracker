import {
  BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, MeshLambertMaterial, type IUniform, type Material, type Object3D, type WebGLProgramParametersWithUniforms,
} from 'three';
import type { MeshData } from './mesh-data';
import type { Footing } from './colliders';
import { footingsOf, type Precision } from './footing';
import type { Job } from './job';
import type { Model } from './model';
import type { Piece } from './pool';
import { meshJob, meshVoxels, voxelize, type Grid } from './voxel';

/** `precise` et `blocks` : finesse des obstacles. */
export interface KitOptions extends Precision {
  /** Taille d'un cube, en mètres. */
  voxel: number;
  /** Mouvement calculé par la carte graphique. */
  motion?: Motion;
}

/** sway : feuillage dans le vent. face : tourné vers la caméra. bob : monte et descend doucement. flat : posé au ras du sol, sans clignoter. */
export type Motion = 'sway' | 'face' | 'bob' | 'flat';

interface Shape {
  /** Absente si le modèle est vide : pas de chapeau. */
  geometry: BufferGeometry | null;
  /** Version allégée, pour les exemplaires éloignés. */
  light: BufferGeometry | null;
  grid: Grid | null;
  footings: readonly Footing[];
}

interface Recipe {
  voxel: number;
  motion?: Motion;
}

/** Objet rendu transparent : de quoi le remettre comme avant. */
interface Ghost {
  meshes: { mesh: Mesh; plain: Material; veil: Mesh; shadow: boolean }[];
  materials: Material[];
}

export function toGeometry(data: MeshData): BufferGeometry {
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(data.positions, 3))
    .setAttribute('normal', new BufferAttribute(data.normals, 4, true))
    .setAttribute('color', new BufferAttribute(data.colors, 4, true))
    .setIndex(new BufferAttribute(data.indices, 1));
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
  diffuseColor.rgb *= 1.0 - 0.13 * smoothstep(0.84, 0.98, edge) * detail;
`;

/** La matière de chaque cube est dans `vColor.a`. Le jour, une vitre reflète le ciel ; la nuit, elle prend la couleur de la pièce. */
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
  private readonly cache = new Map<string, Shape>();
  private readonly materials = new Map<string, MeshLambertMaterial>();
  private readonly ghosts = new WeakMap<Object3D, Ghost>();

  private shape(model: Model, { voxel, precise, blocks }: KitOptions, key?: string): Shape {
    const known = key === undefined ? undefined : this.cache.get(key);
    if (known) return known;
    let geometry: BufferGeometry | null = null;
    let grid: Grid | null = null;
    let footings: Footing[] = [];
    if (model.length > 0) {
      grid = voxelize(model, voxel);
      geometry = toGeometry(meshVoxels(grid, voxel));
      footings = footingsOf(grid, voxel, { precise, blocks });
    }
    const shape: Shape = { geometry, light: null, grid, footings };
    this.cache.set(key ?? `#${this.cache.size}`, shape);
    return shape;
  }

  /** Prépare un modèle par petites étapes : le poser ensuite ne coûte presque rien. */
  *prepare(model: Model, { voxel, precise, blocks }: KitOptions, key: string): Job {
    if (model.length === 0 || this.cache.has(key)) return;
    const grid = voxelize(model, voxel);
    yield;
    const geometry = toGeometry(yield* meshJob(grid, voxel));
    const light = toGeometry(yield* meshJob(grid, voxel, false));
    const footings = footingsOf(grid, voxel, { precise, blocks });
    // Posé d'un coup entre-temps : cette version-là sert déjà.
    if (this.cache.has(key)) return;
    this.cache.set(key, { geometry, light, grid: null, footings });
  }

  /** Emprise au sol d'un modèle, tirée de ses cubes. */
  footings(model: Model, options: KitOptions, key: string): readonly Footing[] {
    return this.shape(model, options, key).footings;
  }

  material({ voxel, motion }: KitOptions): MeshLambertMaterial {
    const key = `${voxel}:${motion}`;
    let material = this.materials.get(key);
    if (!material) {
      material = this.create({ voxel, motion });
      this.materials.set(key, material);
    }
    return material;
  }

  private create({ voxel, motion }: Recipe): MeshLambertMaterial {
    const flat = motion === 'flat';
    const material = new MeshLambertMaterial({ vertexColors: true, polygonOffset: flat, polygonOffsetFactor: flat ? -2 : 0, polygonOffsetUnits: flat ? -4 : 0 });
    material.onBeforeCompile = (shader) => this.compile(shader, voxel, motion);
    material.customProgramCacheKey = () => `cubes:${motion}`;
    material.userData.recipe = { voxel, motion } satisfies Recipe;
    return material;
  }

  private copy(material: Material): Material {
    const recipe = material.userData.recipe as Recipe | undefined;
    return recipe ? this.create(recipe) : material.clone();
  }

  /**
   * Rend un objet entier plus ou moins transparent. Sa profondeur est dessinée d'abord :
   * on voit à travers lui, pas ses faces cachées. `order` : du plus loin au plus proche, sinon la
   * profondeur du premier effacerait d'un coup ce qui se trouve derrière.
   */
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
      ghost.materials.forEach((material) => material.dispose());
      this.ghosts.delete(object);
      return;
    }
    if (!ghost) {
      ghost = { meshes: [], materials: [] };
      const copies = new Map<Material, { clear: Material; depth: Material }>();
      const meshes: Mesh[] = [];
      object.traverse((o) => { if (o instanceof Mesh) meshes.push(o); });
      for (const mesh of meshes) {
        const plain = mesh.material as Material;
        let pair = copies.get(plain);
        if (!pair) {
          const [clear, depth] = [this.copy(plain), this.copy(plain)];
          clear.transparent = depth.transparent = true;
          depth.colorWrite = false;
          pair = { clear, depth };
          copies.set(plain, pair);
          ghost.materials.push(clear, depth);
        }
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

  private compile(shader: WebGLProgramParametersWithUniforms, voxel: number, motion?: Motion): void {
    shader.uniforms.uTime = this.time;
    shader.uniforms.uNight = this.night;
    shader.uniforms.uView = this.view;
    shader.uniforms.uVoxel = { value: voxel };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uView;\nvarying vec3 vLocal;\nvarying vec3 vLocalNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLocal = position;\nvLocalNormal = normal;\n${motion ? MOTIONS[motion] : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nuniform float uVoxel;\nvarying vec3 vLocal;\nvarying vec3 vLocalNormal;')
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
    if (shape.grid) {
      shape.light = toGeometry(meshVoxels(shape.grid, options.voxel, false));
      // La grille a servi : quelques centaines de modèles en garderaient des dizaines de Mo.
      shape.grid = null;
    }
    const geometry = shape.geometry ?? new BufferGeometry();
    return { geometry, light: shape.light ?? geometry, material: this.material(options), shadow };
  }

  /** Libère un modèle qui ne servira plus : le nom d'une entreprise, par exemple. */
  forget(key: string): void {
    const shape = this.cache.get(key);
    if (!shape) return;
    shape.geometry?.dispose();
    shape.light?.dispose();
    this.cache.delete(key);
  }

  dispose(): void {
    for (const { geometry, light } of this.cache.values()) {
      geometry?.dispose();
      light?.dispose();
    }
    for (const material of this.materials.values()) material.dispose();
    this.cache.clear();
    this.materials.clear();
  }
}

export function at(x: number, y: number, z: number, yaw = 0, scale = 1): Matrix4 {
  return new Matrix4().makeRotationY(yaw).scale({ x: scale, y: scale, z: scale } as never).setPosition(x, y, z);
}
