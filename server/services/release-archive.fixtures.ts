// Fabriques d'archives pour les tests : les mêmes formats que ceux publiés par le workflow de release.
import { deflateRawSync, gzipSync } from 'node:zlib';

export interface ZipEntry {
  name: string;
  data: Buffer;
  /** Compression deflate (8) ou aucune (0). */
  method?: 0 | 8;
}

/** Archive zip minimale, comme celle de Compress-Archive : entrées locales, répertoire central, fin. */
export function zip(entries: ZipEntry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const { name, data, method = 8 } of entries) {
    const packed = method === 8 ? deflateRawSync(data) : data;
    const fileName = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(fileName.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(fileName.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, fileName, packed);
    centrals.push(central, fileName);
    offset += local.length + fileName.length + packed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

function tarHeader(name: string, size: number, type: string): Buffer {
  const header = Buffer.alloc(512);
  header.write(name.slice(0, 100), 0);
  header.write('0000755\0', 100);
  header.write(`${size.toString(8).padStart(11, '0')}\0`, 124);
  header.write(type, 156);
  header.write('ustar\0', 257);
  return header;
}

const padded = (data: Buffer) => Buffer.concat([data, Buffer.alloc((512 - (data.length % 512)) % 512)]);

/** Archive .tar.gz ; `type` x : en-tête étendu (pax) qui donne le nom de l'entrée suivante. */
export function tarGz(entries: { name: string; data: Buffer; type?: string }[]): Buffer {
  const blocks = entries.flatMap(({ name, data, type = '0' }) => [tarHeader(name, data.length, type), padded(data)]);
  return gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]));
}
