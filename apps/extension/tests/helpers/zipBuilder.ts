// Builds zip files for tests with node's zlib, independently of the reader under test.
import { crc32, deflateRawSync } from 'node:zlib';

export interface TestZipEntry {
  path: string;
  data: string | Uint8Array;
  /** Default 'deflate'. 'stored' writes the bytes as they are. */
  method?: 'stored' | 'deflate';
  /** Override the CRC to build a corrupt entry. */
  crc?: number;
  /** Override the size written in the directory (a zip bomb lies about it). */
  declaredSize?: number;
}

const u16 = (value: number): Buffer => {
  const buffer = Buffer.alloc(2);
  buffer.writeUInt16LE(value);
  return buffer;
};
const u32 = (value: number): Buffer => {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32LE(value >>> 0);
  return buffer;
};

export const buildZip = (entries: TestZipEntry[]): Uint8Array => {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.path, 'utf8');
    const raw = Buffer.from(typeof entry.data === 'string' ? entry.data : entry.data);
    const method = entry.method === 'stored' ? 0 : 8;
    const body = method === 0 ? raw : deflateRawSync(raw);
    const crc = entry.crc ?? crc32(raw);
    const size = entry.declaredSize ?? raw.length;

    const local = Buffer.concat([
      u32(0x04034b50),
      u16(20),
      u16(0x0800),
      u16(method),
      u16(0),
      u16(0x21),
      u32(crc),
      u32(body.length),
      u32(size),
      u16(name.length),
      u16(0),
      name,
      body,
    ]);
    central.push(
      Buffer.concat([
        u32(0x02014b50),
        u16(20),
        u16(20),
        u16(0x0800),
        u16(method),
        u16(0),
        u16(0x21),
        u32(crc),
        u32(body.length),
        u32(size),
        u16(name.length),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32(0),
        u32(offset),
        name,
      ])
    );
    parts.push(local);
    offset += local.length;
  }

  const centralBuffer = Buffer.concat(central);
  const end = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(entries.length),
    u16(entries.length),
    u32(centralBuffer.length),
    u32(offset),
    u16(0),
  ]);
  const all = Buffer.concat([...parts, centralBuffer, end]);
  return new Uint8Array(all.buffer, all.byteOffset, all.length);
};
