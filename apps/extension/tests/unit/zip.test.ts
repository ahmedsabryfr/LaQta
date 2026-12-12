import { describe, expect, it } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import {
  crc32,
  isSafeZipPath,
  readZip,
  ZipError,
  DEFAULT_ZIP_LIMITS,
} from '@/pages/update/lib/zip';
import { buildZip } from '../helpers/zipBuilder';

const text = (data: Uint8Array) => new TextDecoder().decode(data);

describe('readZip', () => {
  it('reads stored and deflate entries', async () => {
    const zip = buildZip([
      { path: 'a.txt', data: 'stored bytes', method: 'stored' },
      { path: 'sub/b.txt', data: 'deflated '.repeat(200), method: 'deflate' },
      { path: 'empty.txt', data: '' },
    ]);
    const files = await readZip(zip);
    expect(files.map((f) => f.path)).toEqual(['a.txt', 'sub/b.txt', 'empty.txt']);
    expect(text(files[0].data)).toBe('stored bytes');
    expect(text(files[1].data)).toBe('deflated '.repeat(200));
    expect(files[2].data.length).toBe(0);
  });

  it('reads binary data unchanged', async () => {
    const data = new Uint8Array(5000).map((_, i) => (i * 31) % 256);
    const [file] = await readZip(buildZip([{ path: 'font.ttf', data }]));
    expect(Array.from(file.data)).toEqual(Array.from(data));
  });

  it('matches zlib crc32', () => {
    expect(crc32(new TextEncoder().encode('hello'))).toBe(0x3610a686);
  });

  it.each([
    '../evil.js',
    'a/../../evil.js',
    '/etc/passwd',
    'a\\b.txt',
    'C:/windows/x',
    'a//b',
    './a',
    'a/./b',
    'bad\u0000name',
  ])('rejects the unsafe path %j', async (path) => {
    const zip = buildZip([{ path, data: 'x' }]);
    await expect(readZip(zip)).rejects.toThrow(ZipError);
    await expect(readZip(zip)).rejects.toThrow(/unsafe file path/);
  });

  it('isSafeZipPath accepts normal paths', () => {
    expect(isSafeZipPath('manifest.json')).toBe(true);
    expect(isSafeZipPath('fonts/a.b.ttf')).toBe(true);
    expect(isSafeZipPath('..hidden')).toBe(true);
    expect(isSafeZipPath('')).toBe(false);
  });

  it('rejects an entry over the per-file cap and a total over the total cap', async () => {
    const limits = { ...DEFAULT_ZIP_LIMITS, maxEntryBytes: 100, maxTotalBytes: 150 };
    await expect(
      readZip(buildZip([{ path: 'big', data: 'x'.repeat(101) }]), limits)
    ).rejects.toThrow(/too large/);
    const two = buildZip([
      { path: 'a', data: 'x'.repeat(90) },
      { path: 'b', data: 'x'.repeat(90) },
    ]);
    await expect(readZip(two, limits)).rejects.toThrow(/zip is too large/);
  });

  it('rejects too many entries', async () => {
    const zip = buildZip([
      { path: 'a', data: '1' },
      { path: 'b', data: '2' },
    ]);
    await expect(readZip(zip, { ...DEFAULT_ZIP_LIMITS, maxEntries: 1 })).rejects.toThrow(
      /too many files/
    );
  });

  it('stops a zip bomb that lies about the size', async () => {
    const payload = 'A'.repeat(100_000);
    const zip = buildZip([{ path: 'bomb', data: payload, declaredSize: 10 }]);
    await expect(readZip(zip)).rejects.toThrow(ZipError);
  });

  it('rejects data shorter than declared', async () => {
    const zip = buildZip([{ path: 'short', data: 'abc', declaredSize: 50 }]);
    await expect(readZip(zip)).rejects.toThrow(/shorter|checksum/);
  });

  it('rejects a CRC mismatch', async () => {
    const zip = buildZip([{ path: 'a', data: 'hello', crc: 123 }]);
    await expect(readZip(zip)).rejects.toThrow(/checksum/);
  });

  it('rejects duplicate paths', async () => {
    const zip = buildZip([
      { path: 'a', data: '1' },
      { path: 'a', data: '2' },
    ]);
    await expect(readZip(zip)).rejects.toThrow(/twice/);
  });

  it('rejects input that is not a zip', async () => {
    await expect(readZip(new Uint8Array(10))).rejects.toThrow(ZipError);
    await expect(readZip(new TextEncoder().encode('x'.repeat(200)))).rejects.toThrow(/not a zip/);
  });

  it('rejects a truncated zip', async () => {
    const zip = buildZip([{ path: 'a', data: 'hello world '.repeat(50) }]);
    await expect(readZip(zip.slice(0, zip.length - 30))).rejects.toThrow(ZipError);
    await expect(readZip(zip.slice(0, 40))).rejects.toThrow(ZipError);
  });

  it('rejects corrupt deflate data', async () => {
    const zip = buildZip([{ path: 'a', data: 'hello world '.repeat(50) }]);
    const bad = zip.slice();
    // The local header is 30 bytes plus the 1 byte name; corrupt the deflate stream after it.
    for (let i = 31; i < 45; i += 1) bad[i] = 0xff;
    await expect(readZip(bad)).rejects.toThrow(ZipError);
  });

  it('rejects an unsupported compression method', async () => {
    const zip = buildZip([{ path: 'a', data: 'x' }]);
    const patched = zip.slice();
    const view = new DataView(patched.buffer);
    // Central directory starts after the local entry; method is at +10.
    const centralAt = patched.findIndex(
      (_, i) => view.getUint32(i, true) === 0x02014b50 && i < patched.length - 4
    );
    view.setUint16(centralAt + 10, 12, true);
    await expect(readZip(patched)).rejects.toThrow(/not supported/);
  });

  it('keeps deflate output that zlib produced for large data', async () => {
    const data = new TextEncoder().encode('lorem ipsum '.repeat(50_000));
    expect(deflateRawSync(data).length).toBeLessThan(data.length);
    const [file] = await readZip(buildZip([{ path: 'big.txt', data }]));
    expect(file.data.length).toBe(data.length);
  });
});
