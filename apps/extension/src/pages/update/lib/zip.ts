// A small zip reader for the one-click updater. It reads the central directory and supports
// stored (0) and deflate (8) entries, and nothing else: no zip64, no encryption, no spanning.
// It rejects any entry whose path could leave the target folder, and anything over a size cap.
// No dependency: `DecompressionStream('deflate-raw')` does the inflating.

export interface ZipLimits {
  maxEntries: number;
  /** Largest allowed size of one file after unzipping. */
  maxEntryBytes: number;
  /** Largest allowed size of all files together after unzipping. */
  maxTotalBytes: number;
}

export const DEFAULT_ZIP_LIMITS: ZipLimits = {
  maxEntries: 600,
  maxEntryBytes: 16 * 1024 * 1024,
  maxTotalBytes: 40 * 1024 * 1024,
};

export interface ZipEntry {
  /** Forward-slash path relative to the zip root. Always passes `isSafeZipPath`. */
  path: string;
  data: Uint8Array;
}

export class ZipError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZipError';
  }
}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const EOCD_MIN_SIZE = 22;
const MAX_COMMENT_SIZE = 0xffff;

/**
 * True for a relative path that stays inside the folder: no absolute path, no drive letter, no
 * backslash, no empty, "." or ".." segment, no control character.
 */
export const isSafeZipPath = (path: string): boolean => {
  if (path.length === 0 || path.length > 512) return false;
  if (path.startsWith('/') || path.includes('\\') || /^[A-Za-z]:/.test(path)) return false;
  // eslint-disable-next-line no-control-regex -- control characters are exactly what we reject.
  if (/[\u0000-\u001f\u007f]/.test(path)) return false;
  const segments = (path.endsWith('/') ? path.slice(0, -1) : path).split('/');
  return segments.every((segment) => segment !== '' && segment !== '.' && segment !== '..');
};

let crcTable: Uint32Array | null = null;

export const crc32 = (data: Uint8Array): number => {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};

interface CentralEntry {
  path: string;
  method: number;
  crc: number;
  compressedSize: number;
  size: number;
  localOffset: number;
}

const findEndOfCentralDirectory = (view: DataView): number => {
  const earliest = Math.max(0, view.byteLength - EOCD_MIN_SIZE - MAX_COMMENT_SIZE);
  for (let at = view.byteLength - EOCD_MIN_SIZE; at >= earliest; at -= 1) {
    if (view.getUint32(at, true) === EOCD_SIGNATURE) return at;
  }
  throw new ZipError('This is not a zip file (no end-of-archive record).');
};

const decodeName = (bytes: Uint8Array): string => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new ZipError('The zip has a file name that is not valid UTF-8.');
  }
};

const readCentralDirectory = (bytes: Uint8Array, limits: ZipLimits): CentralEntry[] => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEndOfCentralDirectory(view);
  const disk = view.getUint16(eocd + 4, true);
  const centralDisk = view.getUint16(eocd + 6, true);
  const count = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);

  if (disk !== 0 || centralDisk !== 0) throw new ZipError('Split zip files are not supported.');
  if (count === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) {
    throw new ZipError('Zip64 files are not supported.');
  }
  if (count > limits.maxEntries) throw new ZipError(`The zip has too many files (${count}).`);
  if (centralOffset + centralSize > eocd) throw new ZipError('The zip directory is damaged.');

  const entries: CentralEntry[] = [];
  let at = centralOffset;
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== CENTRAL_SIGNATURE) {
      throw new ZipError('The zip directory is damaged.');
    }
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const compressedSize = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const localOffset = view.getUint32(at + 42, true);
    const next = at + 46 + nameLength + extraLength + commentLength;
    if (next > bytes.length) throw new ZipError('The zip directory is damaged.');
    if (flags & 0x1) throw new ZipError('Encrypted zip files are not supported.');
    if (compressedSize === 0xffffffff || size === 0xffffffff || localOffset === 0xffffffff) {
      throw new ZipError('Zip64 files are not supported.');
    }
    const path = decodeName(bytes.subarray(at + 46, at + 46 + nameLength));
    if (!isSafeZipPath(path)) throw new ZipError(`The zip has an unsafe file path: "${path}".`);
    entries.push({ path, method, crc, compressedSize, size, localOffset });
    at = next;
  }
  return entries;
};

const inflateRaw = async (compressed: Uint8Array, expectedSize: number): Promise<Uint8Array> => {
  const stream = new Blob([compressed as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const out = new Uint8Array(expectedSize);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      // Stop as soon as the data is larger than the directory says: a zip bomb lies about size.
      if (length + value.length > expectedSize) {
        throw new ZipError('A file in the zip is larger than the zip says it is.');
      }
      out.set(value, length);
      length += value.length;
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    if (error instanceof ZipError) throw error;
    throw new ZipError('A file in the zip is damaged and could not be unpacked.');
  }
  if (length !== expectedSize) {
    throw new ZipError('A file in the zip is shorter than the zip says it is.');
  }
  return out;
};

/**
 * Reads every file in a zip. Directory entries are skipped. Throws ZipError for a damaged zip,
 * an unsupported feature, an unsafe path, a duplicate path, a CRC mismatch or a size over the cap.
 */
export const readZip = async (
  bytes: Uint8Array,
  limits: ZipLimits = DEFAULT_ZIP_LIMITS
): Promise<ZipEntry[]> => {
  if (bytes.length < EOCD_MIN_SIZE) throw new ZipError('This is not a zip file.');
  const central = readCentralDirectory(bytes, limits);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Check every size from the directory before inflating anything.
  let total = 0;
  for (const entry of central) {
    if (entry.path.endsWith('/')) continue;
    if (entry.size > limits.maxEntryBytes) {
      throw new ZipError(`"${entry.path}" is too large to unpack.`);
    }
    total += entry.size;
    if (total > limits.maxTotalBytes) throw new ZipError('The zip is too large to unpack.');
  }

  const seen = new Set<string>();
  const files: ZipEntry[] = [];
  for (const entry of central) {
    if (entry.path.endsWith('/')) continue;
    if (seen.has(entry.path)) throw new ZipError(`The zip lists "${entry.path}" twice.`);
    seen.add(entry.path);

    const at = entry.localOffset;
    if (at + 30 > bytes.length || view.getUint32(at, true) !== LOCAL_SIGNATURE) {
      throw new ZipError(`The zip entry for "${entry.path}" is damaged.`);
    }
    const start = at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true);
    if (start + entry.compressedSize > bytes.length) {
      throw new ZipError(`The zip entry for "${entry.path}" is cut short.`);
    }
    const raw = bytes.subarray(start, start + entry.compressedSize);

    let data: Uint8Array;
    if (entry.method === 0) {
      if (entry.compressedSize !== entry.size) {
        throw new ZipError(`The zip entry for "${entry.path}" is damaged.`);
      }
      data = raw.slice();
    } else if (entry.method === 8) {
      data = await inflateRaw(raw, entry.size);
    } else {
      throw new ZipError(
        `"${entry.path}" uses compression method ${entry.method}, which is not supported.`
      );
    }
    if (crc32(data) !== entry.crc) {
      throw new ZipError(`"${entry.path}" failed its checksum; the zip is damaged.`);
    }
    files.push({ path: entry.path, data });
  }
  return files;
};
