// The one-click updater's core: check a downloaded release zip, then replace LaQta's own files
// in the folder Chrome loads it from. Pure TypeScript over a small directory-handle interface, so
// the unit tests run it against an in-memory folder.
//
// Safety rules, in order:
//   1. The zip's SHA-256 must equal the digest GitHub reported for the release asset.
//   2. Every path in the zip must stay inside the folder (see zip.ts).
//   3. The new manifest must carry the same key (same extension ID) and a newer version.
//   4. New permissions need an explicit yes.
//   5. Old bytes are kept in memory. Any failed write restores them, so LaQta is never left
//      half-updated. manifest.json is written last, so Chrome never sees a new manifest next to
//      old files.

import { compareSemver } from '@/shared/semver';
import { isSafeZipPath, readZip, ZipError, type ZipEntry, type ZipLimits } from './zip';

export const MANIFEST_PATH = 'manifest.json';
export const FILE_LIST_PATH = 'laqta-files.json';

export type UpdateErrorCode =
  | 'digest-missing'
  | 'digest-mismatch'
  | 'zip-invalid'
  | 'manifest-invalid'
  | 'key-mismatch'
  | 'not-newer'
  | 'file-list-invalid'
  | 'permissions-declined'
  | 'write-failed';

export class UpdateError extends Error {
  readonly code: UpdateErrorCode;
  /** For `write-failed`: true when every change was undone. */
  readonly rolledBack: boolean;

  constructor(code: UpdateErrorCode, message: string, rolledBack = false) {
    super(message);
    this.name = 'UpdateError';
    this.code = code;
    this.rolledBack = rolledBack;
  }
}

// --- The directory interface ---------------------------------------------------------------------

export interface WritableLike {
  write(data: Uint8Array<ArrayBuffer>): Promise<void>;
  close(): Promise<void>;
  abort?(): Promise<void>;
}
export interface FileHandleLike {
  getFile(): Promise<{ arrayBuffer(): Promise<ArrayBuffer> }>;
  createWritable(): Promise<WritableLike>;
}
export interface DirHandleLike {
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirHandleLike>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
}

const isMissing = (error: unknown): boolean => {
  const name = (error as { name?: string } | null)?.name;
  return name === 'NotFoundError' || name === 'TypeMismatchError';
};

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const splitPath = (path: string): { dirs: string[]; name: string } => {
  const parts = path.split('/');
  return { dirs: parts.slice(0, -1), name: parts[parts.length - 1] };
};

/** The file's bytes, or null when it (or a folder above it) does not exist. */
const readBytes = async (root: DirHandleLike, path: string): Promise<Uint8Array | null> => {
  const { dirs, name } = splitPath(path);
  try {
    let dir = root;
    for (const part of dirs) dir = await dir.getDirectoryHandle(part);
    const file = await (await dir.getFileHandle(name)).getFile();
    return new Uint8Array(await file.arrayBuffer());
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
};

/**
 * Writes a file, creating folders as needed. Each folder it creates is added to `createdDirs` as
 * soon as it exists, so a failure further on still leaves a record for the rollback.
 */
const writeBytes = async (
  root: DirHandleLike,
  path: string,
  data: Uint8Array,
  createdDirs: string[] = []
): Promise<void> => {
  const { dirs, name } = splitPath(path);
  let dir = root;
  for (let i = 0; i < dirs.length; i += 1) {
    try {
      dir = await dir.getDirectoryHandle(dirs[i]);
    } catch (error) {
      if (!isMissing(error)) throw error;
      dir = await dir.getDirectoryHandle(dirs[i], { create: true });
      createdDirs.push(dirs.slice(0, i + 1).join('/'));
    }
  }
  const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
  try {
    await writable.write(data as Uint8Array<ArrayBuffer>);
    await writable.close();
  } catch (error) {
    await writable.abort?.().catch(() => undefined);
    throw error;
  }
};

const removeFile = async (root: DirHandleLike, path: string): Promise<void> => {
  const { dirs, name } = splitPath(path);
  try {
    let dir = root;
    for (const part of dirs) dir = await dir.getDirectoryHandle(part);
    await dir.removeEntry(name);
  } catch (error) {
    if (!isMissing(error)) throw error; // already gone is fine
  }
};

const removeDir = async (root: DirHandleLike, path: string): Promise<void> => {
  const { dirs, name } = splitPath(path);
  let dir = root;
  for (const part of dirs) dir = await dir.getDirectoryHandle(part);
  await dir.removeEntry(name); // not recursive: a folder with files in it stays
};

// --- Checking the release -----------------------------------------------------------------------

export const sha256Hex = async (bytes: Uint8Array): Promise<string> => {
  const hash = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
};

export interface RunningManifest {
  version: string;
  key?: string;
  permissions?: string[];
  host_permissions?: string[];
  optional_permissions?: string[];
  optional_host_permissions?: string[];
}

export interface PreparedUpdate {
  version: string;
  /** Every file in the zip, sorted by path. */
  files: ZipEntry[];
  /** Permissions the new version asks for that the running one does not, as readable lines. */
  addedPermissions: string[];
  /** The paths in the new laqta-files.json. */
  fileList: string[];
}

const PERMISSION_FIELDS: Array<[keyof RunningManifest, string]> = [
  ['permissions', 'Permission'],
  ['host_permissions', 'Site access'],
  ['optional_permissions', 'Optional permission'],
  ['optional_host_permissions', 'Optional site access'],
];

const asStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

export const findAddedPermissions = (
  running: RunningManifest,
  next: Record<string, unknown>
): string[] => {
  const added: string[] = [];
  for (const [field, label] of PERMISSION_FIELDS) {
    const before = new Set(asStrings(running[field]));
    for (const value of asStrings(next[field])) {
      if (!before.has(value)) added.push(`${label}: ${value}`);
    }
  }
  return added;
};

const parseJsonFile = (entry: ZipEntry | undefined): unknown => {
  if (!entry) return undefined;
  try {
    return JSON.parse(new TextDecoder().decode(entry.data));
  } catch {
    return undefined;
  }
};

/** Parses a laqta-files.json payload. Returns null for anything but a list of safe paths. */
export const parseFileList = (value: unknown): string[] | null => {
  if (typeof value !== 'object' || value === null) return null;
  const files = (value as { files?: unknown }).files;
  if (!Array.isArray(files)) return null;
  const list: string[] = [];
  for (const item of files) {
    if (typeof item !== 'string' || item.endsWith('/') || !isSafeZipPath(item)) return null;
    list.push(item);
  }
  return list;
};

export interface PrepareOptions {
  zip: Uint8Array;
  /** "sha256:<hex>" from the GitHub API, or null when GitHub gave none. */
  digest: string | null;
  running: RunningManifest;
  limits?: ZipLimits;
}

/** Runs every check that does not touch the folder. Throws UpdateError on the first failure. */
export const prepareUpdate = async ({
  zip,
  digest,
  running,
  limits,
}: PrepareOptions): Promise<PreparedUpdate> => {
  if (!digest) {
    throw new UpdateError(
      'digest-missing',
      'GitHub did not give a checksum for this release, so LaQta cannot check the download.'
    );
  }
  const expected = digest.replace(/^sha256:/i, '').toLowerCase();
  if ((await sha256Hex(zip)) !== expected) {
    throw new UpdateError(
      'digest-mismatch',
      'The download does not match the checksum GitHub reported. Nothing was changed.'
    );
  }

  let files: ZipEntry[];
  try {
    files = await readZip(zip, limits);
  } catch (error) {
    if (error instanceof ZipError) throw new UpdateError('zip-invalid', error.message);
    throw error;
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const byPath = new Map(files.map((file) => [file.path, file]));

  const manifest = parseJsonFile(byPath.get(MANIFEST_PATH));
  if (typeof manifest !== 'object' || manifest === null || Array.isArray(manifest)) {
    throw new UpdateError('manifest-invalid', 'The download has no readable manifest.json.');
  }
  const next = manifest as Record<string, unknown>;
  if (typeof next.version !== 'string' || compareSemver(next.version, next.version) === null) {
    throw new UpdateError('manifest-invalid', 'The download has no valid version number.');
  }
  if (typeof next.key !== 'string' || typeof running.key !== 'string' || next.key !== running.key) {
    throw new UpdateError(
      'key-mismatch',
      'This download has a different extension key, so Chrome would treat it as a different extension. Nothing was changed.'
    );
  }
  if (compareSemver(next.version, running.version) !== 1) {
    throw new UpdateError(
      'not-newer',
      `The download is version ${next.version}, which is not newer than the running ${running.version}.`
    );
  }

  const fileList = parseFileList(parseJsonFile(byPath.get(FILE_LIST_PATH)));
  const shipped = files.map((file) => file.path).filter((path) => path !== FILE_LIST_PATH);
  if (
    !fileList ||
    !fileList.includes(MANIFEST_PATH) ||
    fileList.length !== shipped.length ||
    !shipped.every((path) => fileList.includes(path))
  ) {
    throw new UpdateError(
      'file-list-invalid',
      'The download has no valid file list, so LaQta cannot tell which files it owns.'
    );
  }

  return {
    version: next.version,
    files,
    addedPermissions: findAddedPermissions(running, next),
    fileList,
  };
};

// --- Writing the files --------------------------------------------------------------------------

/** The old file list, from the installed folder. Null when it is missing or not valid. */
const readInstalledFileList = async (root: DirHandleLike): Promise<string[] | null> => {
  try {
    const bytes = await readBytes(root, FILE_LIST_PATH);
    if (!bytes) return null;
    return parseFileList(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
};

export interface InstallProgress {
  done: number;
  total: number;
}

/**
 * Replaces LaQta's files with the prepared release. Deletes only files that the old
 * laqta-files.json listed and the new one does not. On any failure it puts every file back and
 * throws `write-failed`.
 */
export const installUpdate = async (
  root: DirHandleLike,
  prepared: PreparedUpdate,
  onProgress?: (progress: InstallProgress) => void
): Promise<void> => {
  const oldList = await readInstalledFileList(root);
  const newList = new Set(prepared.fileList);
  const stale = (oldList ?? []).filter(
    (path) => !newList.has(path) && path !== MANIFEST_PATH && path !== FILE_LIST_PATH
  );

  const manifestFile = prepared.files.find((file) => file.path === MANIFEST_PATH);
  if (!manifestFile)
    throw new UpdateError('manifest-invalid', 'The download has no manifest.json.');
  const ordered = [...prepared.files.filter((file) => file.path !== MANIFEST_PATH), manifestFile];

  // Back up everything that is about to change, before the first write.
  const overwritten = new Map<string, Uint8Array>();
  const deleted = new Map<string, Uint8Array>();
  try {
    for (const file of ordered) {
      const old = await readBytes(root, file.path);
      if (old) overwritten.set(file.path, old);
    }
    for (const path of stale) {
      const old = await readBytes(root, path);
      if (old) deleted.set(path, old);
    }
  } catch (error) {
    throw new UpdateError(
      'write-failed',
      `Could not read the current files: ${errorText(error)}. Nothing was changed.`,
      true
    );
  }

  // A file whose write fails is left as it was (the browser writes to a swap file and swaps on
  // close), so only files whose write finished need restoring.
  const written = new Set<string>();
  const createdFiles: string[] = [];
  const createdDirs: string[] = [];
  const removed: string[] = [];
  const total = ordered.length + deleted.size;
  let done = 0;
  const tick = () => onProgress?.({ done: (done += 1), total });

  try {
    // Everything except manifest.json, then the stale files, then manifest.json last.
    for (const file of ordered.slice(0, -1)) {
      // Recorded before the write: creating the file succeeds even when the write then fails.
      if (!overwritten.has(file.path)) createdFiles.push(file.path);
      await writeBytes(root, file.path, file.data, createdDirs);
      written.add(file.path);
      tick();
    }
    for (const path of deleted.keys()) {
      await removeFile(root, path);
      removed.push(path);
      tick();
    }
    await writeBytes(root, MANIFEST_PATH, manifestFile.data, createdDirs);
    written.add(MANIFEST_PATH);
    tick();
  } catch (cause) {
    const problems: string[] = [];
    const attempt = async (what: string, action: () => Promise<unknown>) => {
      try {
        await action();
      } catch (error) {
        problems.push(`${what} (${errorText(error)})`);
      }
    };
    for (const [path, bytes] of overwritten) {
      if (written.has(path))
        await attempt(`restore ${path}`, () => writeBytes(root, path, bytes, createdDirs));
    }
    for (const path of removed) {
      await attempt(`restore ${path}`, () =>
        writeBytes(root, path, deleted.get(path)!, createdDirs)
      );
    }
    for (const path of createdFiles) {
      await attempt(`remove ${path}`, () => removeFile(root, path));
    }
    for (const dir of [...createdDirs].reverse()) {
      await attempt(`remove folder ${dir}`, () => removeDir(root, dir));
    }
    const rolledBack = problems.length === 0;
    throw new UpdateError(
      'write-failed',
      rolledBack
        ? `Could not write the new files: ${errorText(cause)}. LaQta was put back the way it was.`
        : `Could not write the new files: ${errorText(cause)}. Putting the old files back also failed for: ${problems.join('; ')}. Download the zip and unzip it over the folder by hand.`,
      rolledBack
    );
  }
};

export interface ApplyUpdateOptions extends PrepareOptions {
  root: DirHandleLike;
  /** Called with the added permissions when there are any. Return true to go on. */
  confirmPermissions: (added: string[]) => Promise<boolean>;
  onProgress?: (progress: InstallProgress) => void;
  /** Called once every file is written. In the extension this is chrome.runtime.reload. */
  reload: () => void;
}

/** Checks the zip, asks about new permissions, writes the files, then reloads. */
export const applyUpdate = async (options: ApplyUpdateOptions): Promise<{ version: string }> => {
  const prepared = await prepareUpdate(options);
  if (prepared.addedPermissions.length > 0) {
    if (!(await options.confirmPermissions(prepared.addedPermissions))) {
      throw new UpdateError('permissions-declined', 'The new permissions were not accepted.');
    }
  }
  await installUpdate(options.root, prepared, options.onProgress);
  options.reload();
  return { version: prepared.version };
};
