// An in-memory directory that behaves like a FileSystemDirectoryHandle, for the updater tests.
import type { DirHandleLike, FileHandleLike, WritableLike } from '@/pages/update/lib/applyUpdate';

class FsError extends Error {
  constructor(name: string, message: string) {
    super(message);
    this.name = name;
  }
}

export interface MemoryFs {
  root: DirHandleLike;
  /** Every file path with its bytes. */
  files: Map<string, Uint8Array>;
  /** Folder paths that exist. */
  dirs: Set<string>;
  /** Called before each write finishes; throw to simulate a failure. */
  failWriteWhen?: (path: string, writeCount: number) => boolean;
  failRemoveWhen?: (path: string) => boolean;
  writeLog: string[];
  text: (path: string) => string | undefined;
}

export const createMemoryFs = (initial: Record<string, string | Uint8Array> = {}): MemoryFs => {
  const files = new Map<string, Uint8Array>();
  const dirs = new Set<string>(['']);
  const fs: MemoryFs = {
    root: undefined as unknown as DirHandleLike,
    files,
    dirs,
    writeLog: [],
    text: (path) => (files.has(path) ? new TextDecoder().decode(files.get(path)) : undefined),
  };
  let writeCount = 0;

  const ensureParents = (path: string) => {
    const parts = path.split('/').slice(0, -1);
    for (let i = 1; i <= parts.length; i += 1) dirs.add(parts.slice(0, i).join('/'));
  };
  for (const [path, data] of Object.entries(initial)) {
    ensureParents(path);
    files.set(path, typeof data === 'string' ? new TextEncoder().encode(data) : data);
  }

  const join = (base: string, name: string) => (base ? `${base}/${name}` : name);

  const fileHandle = (path: string): FileHandleLike => ({
    getFile: async () => {
      const data = files.get(path);
      if (!data) throw new FsError('NotFoundError', `${path} not found`);
      return { arrayBuffer: async () => data.slice().buffer as ArrayBuffer };
    },
    createWritable: async (): Promise<WritableLike> => {
      let pending: Uint8Array | null = null;
      return {
        write: async (data) => {
          pending =
            typeof data === 'string'
              ? new TextEncoder().encode(data)
              : (data as Uint8Array).slice();
        },
        close: async () => {
          writeCount += 1;
          if (fs.failWriteWhen?.(path, writeCount)) {
            throw new FsError('NotAllowedError', `disk error writing ${path}`);
          }
          if (pending) files.set(path, pending);
          fs.writeLog.push(path);
        },
        abort: async () => undefined,
      };
    },
  });

  const dirHandle = (path: string): DirHandleLike => ({
    getFileHandle: async (name, options) => {
      const full = join(path, name);
      if (dirs.has(full)) throw new FsError('TypeMismatchError', `${full} is a folder`);
      if (!files.has(full)) {
        if (!options?.create) throw new FsError('NotFoundError', `${full} not found`);
        files.set(full, new Uint8Array());
      }
      return fileHandle(full);
    },
    getDirectoryHandle: async (name, options) => {
      const full = join(path, name);
      if (files.has(full)) throw new FsError('TypeMismatchError', `${full} is a file`);
      if (!dirs.has(full)) {
        if (!options?.create) throw new FsError('NotFoundError', `${full} not found`);
        dirs.add(full);
      }
      return dirHandle(full);
    },
    removeEntry: async (name) => {
      const full = join(path, name);
      if (fs.failRemoveWhen?.(full)) throw new FsError('NotAllowedError', `cannot remove ${full}`);
      if (files.delete(full)) return;
      if (dirs.has(full)) {
        const hasChildren =
          [...files.keys()].some((file) => file.startsWith(`${full}/`)) ||
          [...dirs].some((dir) => dir.startsWith(`${full}/`));
        if (hasChildren) throw new FsError('InvalidModificationError', `${full} is not empty`);
        dirs.delete(full);
        return;
      }
      throw new FsError('NotFoundError', `${full} not found`);
    },
  });

  fs.root = dirHandle('');
  return fs;
};
