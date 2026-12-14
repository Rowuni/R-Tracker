const OPENER = /<(script|style)\b/gi;
const CLOSERS = { script: /<\/script/gi, style: /<\/style/gi } as const;

/** Pas de toLowerCase : « İ » change de longueur et décalerait les positions. */
function stripBlocks(html: string): string {
  let out = '';
  let from = 0;
  for (;;) {
    OPENER.lastIndex = from;
    const found = OPENER.exec(html);
    if (found === null) return out + html.slice(from);
    out += html.slice(from, found.index);
    const closer = CLOSERS[found[1]!.toLowerCase() as keyof typeof CLOSERS];
    closer.lastIndex = found.index;
    const close = closer.exec(html);
    if (close === null) return out;
    const end = html.indexOf('>', close.index);
    if (end === -1) return out;
    from = end + 1;
  }
}

const NAMED: Readonly<Record<string, string>> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function fromCode(point: number, entity: string): string {
  if (point > 0x10ffff) return entity;
  if (point === 0 || (point >= 0xd800 && point <= 0xdfff)) return '';
  return String.fromCodePoint(point);
}

/** Un seul passage : « &amp;lt; » donne « &lt; », pas « < ». */
function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(nbsp|amp|lt|gt|quot|apos));/gi, (entity, dec?: string, hex?: string, name?: string) => {
    if (dec !== undefined) return fromCode(Number(dec), entity);
    if (hex !== undefined) return fromCode(Number.parseInt(hex, 16), entity);
    return NAMED[name!.toLowerCase()] ?? entity;
  });
}

/** Chaque expression ne parcourt le texte qu'une fois (pas de ReDoS). */
export function htmlToText(html: string, { bullets = false } = {}): string {
  const text = stripBlocks(html).replace(/<\s*(br|\/p|\/div|\/h\d|\/li|\/tr)\s*\/?>/gi, '\n');
  return decodeEntities((bullets ? text.replace(/<li\b[^<>]*>/gi, '\n• ') : text).replace(/<[^<>]*>/g, ' ')).replace(/[ \t]+/g, ' ');
}
