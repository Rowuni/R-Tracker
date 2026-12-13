import { createHash } from 'node:crypto';
import { gunzipSync, inflateRawSync } from 'node:zlib';

/** Bien au-delà de la taille d'un exécutable (environ 120 Mo) : une archive piégée ne remplit pas la mémoire. */
export const MAX_EXTRACTED_BYTES = 512 * 1024 * 1024;

const ZIP_END = 0x06054b50;
const ZIP_CENTRAL = 0x02014b50;
const ZIP_LOCAL = 0x04034b50;
const ZIP64 = 0xffffffff;

/** Nom d'une entrée sans « ./ » ni séparateur Windows. */
const entryName = (name: string): string => name.replaceAll('\\', '/').replace(/^\.\//, '');

export function sha256(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

/** Empreinte attendue d'un fichier d'après un SHA256SUMS (sortie de sha256sum) ; null s'il n'y figure pas. */
export function expectedHash(sums: string, file: string): string | null {
  for (const line of sums.split(/\r?\n/)) {
    const match = /^([0-9a-f]{64}) [ *](.+)$/i.exec(line.trim());
    if (match && match[2] === file) return match[1]!.toLowerCase();
  }
  return null;
}

/** Un fichier d'une archive zip, stocké ou compressé (deflate), lu depuis le répertoire central. */
export function unzipFile(zip: Buffer, name: string): Buffer {
  let end = -1;
  for (let at = zip.length - 22; at >= Math.max(0, zip.length - 22 - 0xffff); at--) {
    if (zip.readUInt32LE(at) === ZIP_END) {
      end = at;
      break;
    }
  }
  if (end < 0) throw new Error('Archive zip illisible');
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  for (let n = 0; n < count; n++) {
    if (zip.readUInt32LE(at) !== ZIP_CENTRAL) throw new Error('Répertoire de l’archive illisible');
    const method = zip.readUInt16LE(at + 10);
    const packed = zip.readUInt32LE(at + 20);
    const size = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const entry = zip.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    if (entryName(entry) !== name) continue;

    if (packed === ZIP64 || size === ZIP64 || local === ZIP64) throw new Error('Archive zip64 non prise en charge');
    if (size > MAX_EXTRACTED_BYTES) throw new Error('Fichier trop gros');
    if (zip.readUInt32LE(local) !== ZIP_LOCAL) throw new Error('Entrée de l’archive illisible');
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + packed);
    if (data.length !== packed) throw new Error('Archive tronquée');
    let file: Buffer;
    if (method === 0) file = Buffer.from(data);
    else if (method === 8) file = inflateRawSync(data, { maxOutputLength: MAX_EXTRACTED_BYTES });
    else throw new Error(`Compression ${method} non prise en charge`);
    if (file.length !== size) throw new Error('Taille inattendue après décompression');
    return file;
  }
  throw new Error(`${name} absent de l’archive`);
}

/** Valeur d'un champ texte d'un en-tête tar, jusqu'au premier octet nul. */
function field(header: Buffer, from: number, length: number): string {
  const raw = header.subarray(from, from + length);
  const zero = raw.indexOf(0);
  return raw.toString('utf8', 0, zero < 0 ? raw.length : zero);
}

/** Chemin donné par un en-tête étendu (pax) : des lignes « longueur clé=valeur ». */
function paxPath(records: string): string | null {
  return /(?:^|\n)\d+ path=([^\n]*)\n/.exec(records)?.[1] ?? null;
}

/** Un fichier d'une archive .tar.gz (formats ustar, pax et GNU). */
export function untarFile(tgz: Buffer, name: string): Buffer {
  const tar = gunzipSync(tgz, { maxOutputLength: MAX_EXTRACTED_BYTES + 1024 * 1024 });
  let at = 0;
  let longName: string | null = null;
  while (at + 512 <= tar.length) {
    const header = tar.subarray(at, at + 512);
    if (header.every((byte) => byte === 0)) break;
    const size = Number.parseInt(field(header, 124, 12).trim() || '0', 8);
    if (!Number.isFinite(size) || size < 0) throw new Error('En-tête tar illisible');
    const type = String.fromCharCode(header[156]!);
    const prefix = field(header, 345, 155);
    const entry = longName ?? (prefix ? `${prefix}/${field(header, 0, 100)}` : field(header, 0, 100));
    const start = at + 512;
    at = start + Math.ceil(size / 512) * 512;
    const content = tar.subarray(start, start + size);

    if (type === 'x') {
      longName = paxPath(content.toString('utf8'));
      continue;
    }
    if (type === 'L') {
      longName = field(content, 0, content.length);
      continue;
    }
    longName = null;
    if ((type === '0' || type === '\0') && entryName(entry) === name) {
      if (content.length !== size) throw new Error('Archive tronquée');
      return Buffer.from(content);
    }
  }
  throw new Error(`${name} absent de l’archive`);
}
