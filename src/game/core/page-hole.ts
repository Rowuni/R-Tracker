import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, NoBlending, PlaneGeometry } from 'three';

const between = (from: number, to: number, t: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));

/**
 * Feuille qui se déroule, puis devient transparente jusqu'à la page HTML placée sous le canevas.
 * Ce qui passe devant dans le décor (une oreille, une patte) reste devant la page.
 */
export class PageHole {
  readonly object = new Group();
  private readonly sheet: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly roll: Mesh<BoxGeometry, MeshLambertMaterial>;

  constructor() {
    this.sheet = new Mesh(new PlaneGeometry(1, 1).translate(0, -0.5, 0), new MeshBasicMaterial({ color: 0xfdf3df, blending: NoBlending, premultipliedAlpha: true, fog: false }));
    this.roll = new Mesh(new BoxGeometry(1, 0.09, 0.09), new MeshLambertMaterial({ color: 0xf0e2c2 }));
    this.object.add(this.sheet, this.roll);
    this.object.visible = false;
  }

  /** `progress` : avancement de l'arrivée, de 0 à 1 ; `live` : la page est prête derrière. */
  update(width: number, height: number, progress: number, live: boolean): void {
    const open = between(0.4, 0.82, progress);
    this.object.visible = open > 0;
    this.sheet.scale.set(width, Math.max(0.001, height * open), 1);
    this.roll.position.set(0, -height * open, 0.045);
    this.roll.scale.x = width + 0.08;
    this.roll.visible = open < 1;
    this.sheet.material.opacity = live ? 1 - between(0.82, 1, progress) : 1;
  }

  dispose(): void {
    this.sheet.geometry.dispose();
    this.sheet.material.dispose();
    this.roll.geometry.dispose();
    this.roll.material.dispose();
  }
}
