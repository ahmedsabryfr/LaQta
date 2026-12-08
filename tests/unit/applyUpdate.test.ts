import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  applyUpdate,
  findAddedPermissions,
  installUpdate,
  prepareUpdate,
  UpdateError,
  type RunningManifest,
} from '@/pages/update/lib/applyUpdate';
import { buildZip } from '../helpers/zipBuilder';
import { createMemoryFs } from '../helpers/memoryDir';

const KEY = 'MIIBIjANBgkq-test-key';
const RUNNING: RunningManifest = {
  version: '2.1.0',
  key: KEY,
  permissions: ['storage', 'downloads'],
  host_permissions: ['https://github.com/*'],
};

const sha = (zip: Uint8Array) => `sha256:${createHash('sha256').update(zip).digest('hex')}`;

interface ReleaseOptions {
  manifest?: Record<string, unknown>;
  files?: Record<string, string>;
  /** Overrides the paths written in laqta-files.json. */
  list?: string[];
  omitList?: boolean;
}

const release = ({ manifest = {}, files = {}, list, omitList }: ReleaseOptions = {}) => {
  const all: Record<string, string> = {
    'manifest.json': JSON.stringify({ version: '2.2.0', key: KEY, ...RUNNING_PERMS, ...manifest }),
    'popup.new.js': 'new popup',
    'sub/data.json': '{"n":2}',
    ...files,
  };
  const entries = Object.entries(all).map(([path, data]) => ({ path, data }));
  if (!omitList) {
    entries.push({
      path: 'laqta-files.json',
      data: JSON.stringify({ version: '2.2.0', files: list ?? Object.keys(all) }),
    });
  }
  const zip = buildZip(entries);
  return { zip, digest: sha(zip) };
};
const RUNNING_PERMS = {
  permissions: ['storage', 'downloads'],
  host_permissions: ['https://github.com/*'],
};

const installed = () =>
  createMemoryFs({
    'manifest.json': JSON.stringify({ version: '2.1.0', key: KEY }),
    'popup.old.js': 'old popup',
    'sub/data.json': '{"n":1}',
    'laqta-files.json': JSON.stringify({
      version: '2.1.0',
      files: ['manifest.json', 'popup.old.js', 'sub/data.json', 'gone.css'],
    }),
    'gone.css': 'old css',
    'user-notes.txt': 'not LaQta',
  });

const run = (fs: ReturnType<typeof installed>, r: ReturnType<typeof release>, extra = {}) =>
  applyUpdate({
    zip: r.zip,
    digest: r.digest,
    running: RUNNING,
    root: fs.root,
    confirmPermissions: async () => true,
    reload: () => undefined,
    ...extra,
  });

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return (error as UpdateError).code;
  }
  return 'no error';
};

describe('prepareUpdate checks', () => {
  it('refuses when GitHub gave no digest', async () => {
    const r = release();
    expect(await codeOf(prepareUpdate({ zip: r.zip, digest: null, running: RUNNING }))).toBe(
      'digest-missing'
    );
  });

  it('rejects a digest mismatch before reading the zip', async () => {
    const r = release();
    const wrong = `sha256:${'0'.repeat(64)}`;
    expect(await codeOf(prepareUpdate({ zip: r.zip, digest: wrong, running: RUNNING }))).toBe(
      'digest-mismatch'
    );
  });

  it('rejects a different key', async () => {
    const r = release({ manifest: { key: 'someone-elses-key' } });
    expect(await codeOf(prepareUpdate({ ...r, running: RUNNING }))).toBe('key-mismatch');
  });

  it('rejects a manifest with no key, and a running manifest with no key', async () => {
    const noKey = release({ manifest: { key: undefined } });
    expect(await codeOf(prepareUpdate({ ...noKey, running: RUNNING }))).toBe('key-mismatch');
    const r = release();
    expect(await codeOf(prepareUpdate({ ...r, running: { version: '2.1.0' } }))).toBe(
      'key-mismatch'
    );
  });

  it('rejects an older or equal version', async () => {
    const older = release({ manifest: { version: '2.0.9' } });
    expect(await codeOf(prepareUpdate({ ...older, running: RUNNING }))).toBe('not-newer');
    const equal = release({ manifest: { version: '2.1.0' } });
    expect(await codeOf(prepareUpdate({ ...equal, running: RUNNING }))).toBe('not-newer');
  });

  it('rejects a manifest that is missing or not JSON', async () => {
    const zip = buildZip([{ path: 'x.js', data: '1' }]);
    expect(await codeOf(prepareUpdate({ zip, digest: sha(zip), running: RUNNING }))).toBe(
      'manifest-invalid'
    );
    const bad = buildZip([{ path: 'manifest.json', data: '{nope' }]);
    expect(await codeOf(prepareUpdate({ zip: bad, digest: sha(bad), running: RUNNING }))).toBe(
      'manifest-invalid'
    );
  });

  it('rejects a zip with an unsafe path as zip-invalid', async () => {
    const zip = buildZip([{ path: '../x', data: '1' }]);
    expect(await codeOf(prepareUpdate({ zip, digest: sha(zip), running: RUNNING }))).toBe(
      'zip-invalid'
    );
  });

  it('rejects a missing, wrong or unsafe file list', async () => {
    for (const r of [
      release({ omitList: true }),
      release({ list: ['manifest.json'] }),
      release({ list: ['manifest.json', 'popup.new.js', 'sub/data.json', '../x'] }),
      release({ list: ['popup.new.js', 'sub/data.json'] }),
    ]) {
      expect(await codeOf(prepareUpdate({ ...r, running: RUNNING }))).toBe('file-list-invalid');
    }
  });

  it('reports no added permissions when nothing changed', async () => {
    const r = release();
    const prepared = await prepareUpdate({ ...r, running: RUNNING });
    expect(prepared.version).toBe('2.2.0');
    expect(prepared.addedPermissions).toEqual([]);
  });
});

describe('findAddedPermissions', () => {
  it('lists added permissions and host permissions only', () => {
    expect(
      findAddedPermissions(RUNNING, {
        permissions: ['storage', 'tabs'],
        host_permissions: ['https://github.com/*', 'https://example.com/*'],
        optional_permissions: ['history'],
      })
    ).toEqual([
      'Permission: tabs',
      'Site access: https://example.com/*',
      'Optional permission: history',
    ]);
  });
});

describe('applyUpdate', () => {
  it('writes the new files, writes manifest.json last, and reloads', async () => {
    const fs = installed();
    const reload = vi.fn();
    const r = release();
    const result = await run(fs, r, { reload });

    expect(result.version).toBe('2.2.0');
    expect(reload).toHaveBeenCalledOnce();
    expect(fs.writeLog.at(-1)).toBe('manifest.json');
    expect(fs.writeLog.indexOf('manifest.json')).toBe(fs.writeLog.length - 1);
    expect(fs.text('popup.new.js')).toBe('new popup');
    expect(fs.text('sub/data.json')).toBe('{"n":2}');
    expect(JSON.parse(fs.text('manifest.json')!).version).toBe('2.2.0');
    expect(fs.text('laqta-files.json')).toContain('popup.new.js');
  });

  it('deletes only files the old list had and the new list lacks', async () => {
    const fs = installed();
    await run(fs, release());
    expect(fs.files.has('gone.css')).toBe(false); // listed before, not now
    expect(fs.files.has('popup.old.js')).toBe(false); // listed before, not now
    expect(fs.text('user-notes.txt')).toBe('not LaQta'); // never listed: untouched
  });

  it('deletes nothing when the old list is missing', async () => {
    const fs = installed();
    fs.files.delete('laqta-files.json');
    await run(fs, release());
    expect(fs.files.has('gone.css')).toBe(true);
    expect(fs.files.has('popup.old.js')).toBe(true);
  });

  it('ignores unsafe paths in a tampered old list', async () => {
    const fs = installed();
    fs.files.set(
      'laqta-files.json',
      new TextEncoder().encode(JSON.stringify({ files: ['../../etc/passwd', 'gone.css'] }))
    );
    await run(fs, release());
    expect(fs.files.has('gone.css')).toBe(true); // the whole tampered list is dropped
  });

  it('rolls back every change when a write fails midway', async () => {
    const fs = installed();
    const before = new Map([...fs.files].map(([k, v]) => [k, Array.from(v)]));
    fs.failWriteWhen = (path) => path === 'sub/data.json';
    const error = await run(fs, release()).catch((e: UpdateError) => e);

    expect(error).toBeInstanceOf(UpdateError);
    expect((error as UpdateError).code).toBe('write-failed');
    expect((error as UpdateError).rolledBack).toBe(true);
    const after = new Map([...fs.files].map(([k, v]) => [k, Array.from(v)]));
    expect(after).toEqual(before);
    expect(fs.files.has('popup.new.js')).toBe(false);
  });

  it('rolls back when the manifest write itself fails, including deleted files', async () => {
    const fs = installed();
    const before = new Map([...fs.files].map(([k, v]) => [k, Array.from(v)]));
    fs.failWriteWhen = (path) => path === 'manifest.json' && fs.files.has('popup.new.js');
    const reload = vi.fn();
    const error = await run(fs, release(), { reload }).catch((e: UpdateError) => e);

    expect((error as UpdateError).code).toBe('write-failed');
    expect(reload).not.toHaveBeenCalled();
    const after = new Map([...fs.files].map(([k, v]) => [k, Array.from(v)]));
    expect(after).toEqual(before);
    expect(fs.files.has('gone.css')).toBe(true);
  });

  it('removes folders it created when it rolls back', async () => {
    const fs = installed();
    fs.failWriteWhen = (path) => path === 'manifest.json' && fs.files.has('deep/er/file.js');
    const r = release({ files: { 'deep/er/file.js': 'x' } });
    await run(fs, r).catch(() => undefined);
    expect(fs.dirs.has('deep')).toBe(false);
    expect(fs.dirs.has('deep/er')).toBe(false);
  });

  it('leaves no empty file behind when creating a new file fails', async () => {
    const fs = installed();
    fs.failWriteWhen = (path) => path === 'deep/new.js';
    await run(fs, release({ files: { 'deep/new.js': 'x' } })).catch(() => undefined);
    expect(fs.files.has('deep/new.js')).toBe(false);
    expect(fs.dirs.has('deep')).toBe(false);
  });

  it('says so when rolling back also fails', async () => {
    const fs = installed();
    fs.failWriteWhen = (path) => path === 'manifest.json';
    fs.failRemoveWhen = (path) => path === 'popup.new.js';
    const error = (await run(fs, release()).catch((e: UpdateError) => e)) as UpdateError;
    expect(error.rolledBack).toBe(false);
    expect(error.message).toMatch(/by hand/);
    expect(error.message).toMatch(/popup\.new\.js/);
  });

  it('asks for confirmation on new permissions and stops when declined', async () => {
    const fs = installed();
    const confirm = vi.fn(async () => false);
    const r = release({ manifest: { permissions: ['storage', 'downloads', 'tabs'] } });
    const error = await run(fs, r, { confirmPermissions: confirm }).catch((e: UpdateError) => e);

    expect(confirm).toHaveBeenCalledWith(['Permission: tabs']);
    expect((error as UpdateError).code).toBe('permissions-declined');
    expect(fs.text('popup.old.js')).toBe('old popup'); // nothing written
    expect(fs.writeLog).toEqual([]);
  });

  it('goes ahead when the new permissions are accepted', async () => {
    const fs = installed();
    const confirm = vi.fn(async () => true);
    const r = release({
      manifest: { host_permissions: ['https://github.com/*', 'https://x.test/*'] },
    });
    await run(fs, r, { confirmPermissions: confirm });
    expect(confirm).toHaveBeenCalledWith(['Site access: https://x.test/*']);
    expect(JSON.parse(fs.text('manifest.json')!).version).toBe('2.2.0');
  });

  it('does not ask when no permission was added', async () => {
    const confirm = vi.fn(async () => true);
    await run(installed(), release(), { confirmPermissions: confirm });
    expect(confirm).not.toHaveBeenCalled();
  });

  it('writes nothing when the digest does not match', async () => {
    const fs = installed();
    const r = release();
    const error = await run(fs, { ...r, digest: `sha256:${'1'.repeat(64)}` }).catch(
      (e: UpdateError) => e
    );
    expect((error as UpdateError).code).toBe('digest-mismatch');
    expect(fs.writeLog).toEqual([]);
  });

  it('writes nothing for a different key or an older version', async () => {
    for (const manifest of [{ key: 'other' }, { version: '1.0.0' }]) {
      const fs = installed();
      await run(fs, release({ manifest })).catch(() => undefined);
      expect(fs.writeLog).toEqual([]);
    }
  });

  it('reports progress up to the total', async () => {
    const fs = installed();
    const steps: number[] = [];
    const prepared = await prepareUpdate({ ...release(), running: RUNNING });
    await installUpdate(fs.root, prepared, ({ done, total }) => steps.push(done / total));
    expect(steps.at(-1)).toBe(1);
  });
});
