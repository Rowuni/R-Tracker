import { hasEmail, hasPhone } from './contact';
import type { CvLayout } from './model';

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex: string | undefined, decimal: string | undefined, name: string | undefined) => {
    if (name !== undefined) return ENTITIES[name] ?? whole;
    const code = hex === undefined ? Number(decimal) : Number.parseInt(hex, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
}

const TOKENS = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)(?:\s[^>]*)?\/>|<\/w:(p)>|<w:rPr>([\s\S]*?)<\/w:rPr>|<w:(r)(?:\s[^>]*)?>|<(\/?w:(?:tc|tbl|txbxContent))(?:\s[^<>]*)?>|<w:(?:shd\s[^<>]*w:fill="([0-9A-Fa-f]{6})"|tblStyle\s[^<>]*w:val="([^"<>]*)")[^<>]*>/g;

/** Plusieurs cellules sur une même ligne : le tableau sert de mise en page. */
function hasLayoutTable(xml: string): boolean {
  return xml.split('</w:tr>').some((row) => {
    const cells = row.split('</w:tc>').slice(0, -1);
    return cells.filter((cell) => /<w:t(?:\s[^>]*)?>[^<]*[^\s<]/.test(cell)).length > 1;
  });
}

/** Masqué, blanc sans fond de couleur, ou de trois points au plus : présent dans le fichier, absent à l'œil. */
function isHiddenRun(properties: string, shaded: boolean): boolean {
  if (/<w:vanish(?:\s*\/>|\s+w:val="(?:1|true|on)")/.test(properties)) return true;
  const size = /<w:sz\s+w:val="(\d+)"/.exec(properties)?.[1];
  if (size !== undefined && Number(size) <= 6) return true;
  return !shaded && /<w:color\s[^<>]*w:val="F[C-F]F[C-F]F[C-F]"/i.test(properties) && !/<w:(?:shd|highlight)\s/.test(properties);
}

/** Une ligne dont une bonne part est cachée : un mot blanc isolé peut être une maladresse. */
const MIN_HIDDEN_CHARS = 8;

/** Lit word/document.xml. L'en-tête et le pied de page n'y sont pas : beaucoup de logiciels les ignorent aussi. */
export function documentText(source: string): { text: string; columns: boolean; hidden: number[] } {
  // Une zone de texte y figure deux fois, la seconde pour les anciens Word.
  const xml = source.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');
  // Du texte blanc se lit très bien sur une page, une cellule, un paragraphe ou une zone de texte de couleur.
  const coloredPage = /<w:background\s/.test(xml);
  const containers: { tag: string; colored: boolean }[] = [];
  let coloredParagraph = false;
  const isColored = (): boolean => coloredPage || coloredParagraph || containers.some((container) => container.colored);
  let text = '';
  let line = 0;
  let invisible = false;
  const hiddenChars = new Map<number, number>();
  for (const [, run, space, paragraph, properties, start, container, fill, tableStyle] of xml.matchAll(TOKENS)) {
    if (start !== undefined) invisible = false;
    else if (properties !== undefined) invisible = isHiddenRun(properties, isColored());
    else if (container !== undefined) {
      if (container.startsWith('/')) containers.pop();
      else containers.push({ tag: container, colored: container === 'w:txbxContent' });
      coloredParagraph = false;
    } else if (fill !== undefined) {
      if (/^F[C-F]F[C-F]F[C-F]$/i.test(fill)) continue;
      const cell = containers.at(-1);
      // Dans un paragraphe déjà commencé, ou hors d'un tableau : ce paragraphe seul.
      if (cell?.tag === 'w:tc') cell.colored = true;
      else coloredParagraph = true;
    } else if (tableStyle !== undefined) {
      // Un style de tableau peut colorer ses lignes : sa couleur n'est pas dans ce fichier.
      const table = containers.at(-1);
      if (table && !/^(?:TableGrid|Grilledutableau|TableNormal|TableauNormal)$/i.test(tableStyle)) table.colored = true;
    }
    else if (run !== undefined) {
      text += decode(run);
      if (invisible) hiddenChars.set(line, (hiddenChars.get(line) ?? 0) + run.trim().length);
    } else if (paragraph !== undefined || space !== 'tab') {
      text += '\n';
      line += 1;
    } else text += ' ';
    if (paragraph !== undefined) {
      invisible = false;
      coloredParagraph = false;
    }
  }
  const columns = /<w:cols\s[^>]*w:num="[2-9]"/.test(xml) || xml.includes('<w:txbxContent') || hasLayoutTable(xml);
  return { text, columns, hidden: [...hiddenChars].filter(([, chars]) => chars >= MIN_HIDDEN_CHARS).map(([index]) => index) };
}

const TWIPS = 20;

/** Ce qui se mesure sans dessiner la page. `headers` : en-têtes et pieds de page. */
export function documentLayout(xml: string, headers: readonly string[], hidden: number[]): CvLayout {
  const size = /<w:pgSz\s[^>]*>/.exec(xml)?.[0] ?? '';
  const side = (name: string): number => Number(new RegExp(`w:${name}="(\\d+)"`).exec(size)?.[1] ?? 0) / TWIPS;
  const [width, height] = [side('w'), side('h')];
  const around = headers.map((header) => documentText(header).text).join('\n');
  return {
    pages: width > 0 && height > 0 ? [{ width: Math.min(width, 20_000), height: Math.min(height, 20_000), dark: false, image: 0, fill: 1 }] : [],
    boxes: [], measured: true, hidden, faint: [], grid: [], columnStart: null, smallText: false, tightMargins: false,
    headerContact: hasEmail(around) || hasPhone(around),
  };
}
