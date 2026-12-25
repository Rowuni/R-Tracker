const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex: string | undefined, decimal: string | undefined, name: string | undefined) => {
    if (name !== undefined) return ENTITIES[name] ?? whole;
    const code = hex === undefined ? Number(decimal) : Number.parseInt(hex, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
}

const TOKENS = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)(?:\s[^>]*)?\/>|<\/w:(p)>/g;

/** Plusieurs cellules sur une même ligne : le tableau sert de mise en page. */
function hasLayoutTable(xml: string): boolean {
  return xml.split('</w:tr>').some((row) => {
    const cells = row.split('</w:tc>').slice(0, -1);
    return cells.filter((cell) => /<w:t(?:\s[^>]*)?>[^<]*[^\s<]/.test(cell)).length > 1;
  });
}

/** Lit word/document.xml. L'en-tête et le pied de page n'y sont pas : beaucoup de logiciels les ignorent aussi. */
export function documentText(source: string): { text: string; columns: boolean } {
  // Une zone de texte y figure deux fois, la seconde pour les anciens Word.
  const xml = source.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');
  let text = '';
  for (const [, run, space, paragraph] of xml.matchAll(TOKENS)) {
    if (run !== undefined) text += decode(run);
    else if (paragraph !== undefined || space !== 'tab') text += '\n';
    else text += ' ';
  }
  const columns = /<w:cols\s[^>]*w:num="[2-9]"/.test(xml) || xml.includes('<w:txbxContent') || hasLayoutTable(xml);
  return { text, columns };
}
