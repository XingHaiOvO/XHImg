import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanup } from './cleanup-ghcr.mjs';

const digest = (id) => 'sha256:' + id.toString(16).padStart(64, '0');
const version = (id, ...tags) => ({ id, name: digest(id), metadata: { container: { tags } } });
const env = {
  GITHUB_REPOSITORY: 'XingHaiOvO/XHImg',
  OWNER_TYPE: 'User',
  PUBLISHED_TAG: 'v1.1.0',
  PUBLISHED_DIGEST: digest(1),
  UPDATE_LATEST: 'true',
};
const path = '/users/xinghaiovo/packages/container/xhimg/versions';
const image = 'application/vnd.oci.image.manifest.v1+json';
const index = (...ids) => ({
  mediaType: 'application/vnd.oci.image.index.v1+json',
  manifests: ids.map((id) => ({ digest: digest(id), mediaType: image })),
});

function registry() {
  const pages = [
    [version(1, 'v1.1.0', 'latest'), version(2), version(3), version(4), version(5)],
    [version(6, 'v1.0.0'), version(7), version(8), version(9)],
  ];
  const manifests = new Map([
    [digest(1), index(2, 3, 4, 5)],
    [digest(6), index(2, 7, 8)],
  ]);
  const deleted = [];
  function run(cmd, args) {
    const endpoint = args.at(-1);
    if (cmd === 'docker') {
      assert.deepEqual(args.slice(0, 4), ['buildx', 'imagetools', 'inspect', '--raw']);
      return JSON.stringify(manifests.get(endpoint.split('@')[1]));
    }
    assert.equal(cmd, 'gh');
    if (args.includes('--paginate')) {
      assert.deepEqual(args, ['api', '--paginate', '--slurp', path + '?per_page=100']);
      return JSON.stringify(pages);
    }
    if (args.includes('DELETE')) return deleted.push(endpoint);
    return JSON.stringify(pages.flat().find((v) => endpoint === path + '/' + v.id));
  }
  return { pages, manifests, deleted, run };
}

test('retains all tagged indexes, shared platforms and attestations across pages', () => {
  const { run, deleted } = registry();
  cleanup(env, run);
  assert.deepEqual(deleted, [path + '/9']);
});

test('protects latest and a separately published older release', () => {
  const { run, deleted } = registry();
  cleanup(
    { ...env, PUBLISHED_TAG: 'v1.0.0', PUBLISHED_DIGEST: digest(6), UPDATE_LATEST: 'false' },
    run,
  );
  assert.deepEqual(deleted, [path + '/9']);
});

test('skips cleanup when latest still points to the previous release', () => {
  const { run, pages, deleted } = registry();
  pages[0][0] = version(1, 'v1.1.0');
  pages[1][0] = version(6, 'v1.0.0', 'latest');
  assert.throws(() => cleanup(env, run), /not confirmed/);
  assert.deepEqual(deleted, []);
});

test('aborts before deleting if the pushed digest is not yet visible', () => {
  const { run, deleted } = registry();
  assert.throws(() => cleanup({ ...env, PUBLISHED_DIGEST: digest(10) }, run), /not confirmed/);
  assert.deepEqual(deleted, []);
});

test('aborts on an unreadable release index', () => {
  const { run, manifests, deleted } = registry();
  manifests.set(digest(6), {});
  assert.throws(() => cleanup(env, run), /Cannot safely inspect/);
  assert.deepEqual(deleted, []);
});

test('aborts if a new tag appears during inspection', () => {
  const { run, pages, deleted } = registry();
  assert.throws(
    () =>
      cleanup(env, (cmd, args) => {
        if (cmd === 'docker') pages[1][3] = version(9, 'v2.0.0');
        return run(cmd, args);
      }),
    /tags changed/,
  );
  assert.deepEqual(deleted, []);
});

test('checks individual versions again immediately before deletion', () => {
  const { run, deleted } = registry();
  assert.throws(
    () =>
      cleanup(env, (cmd, args) => {
        if (args[1] === path + '/9') return JSON.stringify(version(9, 'v2.0.0'));
        return run(cmd, args);
      }),
    /version changed/,
  );
  assert.deepEqual(deleted, []);
});
