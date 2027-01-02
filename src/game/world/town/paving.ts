import { Mesh, type BufferGeometry } from 'three';
import { toGeometry } from '../../core/kit';
import { box, cyl, type Model, type Prim } from '../../core/model';
import type { Point } from '../../core/nav';
import { buildPlain } from '../../core/plain';
import { mosaicGeometry } from '../hub/mosaic';
import { DECKS, DECK_TOP, ESPLANADE, QUAYS, ROAD, within, type Rect } from '../layout';
import { RAISED, SIDEWALK, STREET } from '../surfaces';
import type { Crew } from './crew';
import type { Site } from './site';

const LIGHT_WOOD = 0xb5835a;
const DARK_WOOD = 0xa87750;
/** Mètres entre deux pieux d'un ponton. */
const PILES = 6;

/** Vrai au bord d'un ponton ou d'un quai qui en touche un autre. */
const crowdedDeck = ({ x, z }: Point): boolean => [...DECKS, ...QUAYS].filter((r) => within(r, x, z, 0.6)).length > 1;
const slab = ({ x, z, w, d }: Rect, height: number, color: number, deep = 0.4): Prim => box(x, -deep, z, w, deep + height, d, color);

/** Un ponton : des planches en travers, et des pieux de chaque côté. */
function planks({ x, z, w, d }: Rect): Prim[] {
  const along = d >= w;
  const [length, width] = along ? [d, w] : [w, d];
  const spans = Math.ceil(length / PILES);
  const boards = Array.from({ length: Math.floor(length) }, (_, i) => {
    const k = i + 0.5 - length / 2;
    const wood = i % 2 ? LIGHT_WOOD : DARK_WOOD;
    return along ? box(x, -0.2, z + k, width, 0.2 + DECK_TOP, 0.94, wood) : box(x + k, -0.2, z, 0.94, 0.2 + DECK_TOP, width, wood);
  });
  const piles = Array.from({ length: spans }, (_, i) => (i + 0.5) * (length / spans) - length / 2)
    .flatMap((k) => [-1, 1].map((s) => (along ? { x: x + s * (width / 2 - 0.2), z: z + k } : { x: x + k, z: z + s * (width / 2 - 0.2) })))
    // Là où deux pontons se rejoignent, un pieu barrerait le passage.
    .filter((p) => !crowdedDeck(p)).map((p) => cyl(p.x, -4, p.z, 0.5, 4.5, 0.5, 0x7a5236));
  return [...boards, ...piles];
}

/** De plain-pied avec la rue qui le prolonge : une chaussée, et un trottoir de chaque côté. */
function crossing(bridge: Rect): { paths: Rect[]; model: Model } {
  // Un bon centimètre entre deux couches : en dessous, elles clignotent.
  const dashes = Array.from({ length: Math.floor(bridge.w / 3.6) }, (_, i) => box(bridge.x - bridge.w / 2 + 1.8 + i * 3.6, 0, bridge.z, 1.6, RAISED[STREET] + 0.025, 0.18, 0xf3efe2));
  const path = (bridge.d - ROAD) / 2;
  const paths = [-1, 1].map((s): Rect => ({ ...bridge, z: bridge.z + s * ((ROAD + path) / 2), d: path }));
  return { paths, model: [...paths.map((r) => slab(r, RAISED[SIDEWALK], 0xd8d0c0, 0.9)), slab({ ...bridge, d: ROAD }, RAISED[STREET], 0x6d7280, 0.9), ...dashes] };
}

/** Pontons, quais, pont et mosaïque de la place. */
export function buildPaving({ site }: Pick<Crew, 'site'>): void {
  const { colliders, layout: { bridge } } = site;
  const { paths, model } = crossing(bridge);
  const layers: Model[] = [
    [-3.75, 3.75].map((x) => slab({ ...ESPLANADE, x, w: 0.5 }, 0.11, 0xc98d6a)),
    // Quais : la dalle, puis un bord plus sombre au ras de l'eau.
    QUAYS.flatMap((r) => [slab(r, DECK_TOP, 0xcfc8ba, 4.2), slab({ ...r, w: r.w + 0.5, d: r.d + 0.5 }, DECK_TOP - 0.03, 0x9a958c, 4.2)]),
    DECKS.flatMap(planks),
    model,
  ];
  for (const layer of layers) cover(site, toGeometry(buildPlain(layer)), 0.5);
  cover(site, mosaicGeometry(), 0.25);
  // Quais et pontons portent le renard, au-dessus de l'eau.
  for (const { x, z, w, d } of [...QUAYS, ...DECKS]) colliders.add(x, z, w, d, DECK_TOP);
  for (const { x, z, w, d } of paths) colliders.add(x, z, w, d, RAISED[SIDEWALK]);
  colliders.add(bridge.x, bridge.z, bridge.w, ROAD, RAISED[STREET]);
}

function cover({ kit, root, owned }: Site, geometry: BufferGeometry, voxel: number): void {
  owned.push(geometry);
  const mesh = new Mesh(geometry, kit.material({ voxel, sheltered: true }));
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  root.add(mesh);
}
