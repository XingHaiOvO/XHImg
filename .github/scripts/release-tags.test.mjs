import assert from 'node:assert/strict';
import test from 'node:test';
import { releaseTags } from './release-tags.mjs';

const env = {
  GITHUB_REPOSITORY: 'XingHaiOvO/XHImg',
  OWNER_TYPE: 'User',
  GITHUB_REF_NAME: 'v1.10.0',
};
const repo = 'ghcr.io/xinghaiovo/xhimg';
const config = (version) => ({
  config: { Labels: { 'org.opencontainers.image.version': version } },
});

for (const [current, update] of [
  ['v1.9.99', true],
  ['v0.99.99', true],
  ['v1.10.0', false],
  ['v1.10.1', false],
  ['v2.0.0', false],
]) {
  test(`publishing v1.10.0 over ${current} sets update_latest=${update}`, () => {
    const result = releaseTags(env, (cmd, args) => {
      assert.equal(cmd, 'docker');
      assert.equal(args.at(-1), repo + ':latest');
      return JSON.stringify({ 'linux/amd64': config(current), 'linux/arm64': config(current) });
    });
    const tags = [repo + ':v1.10.0'];
    if (update) tags.push(repo + ':latest');
    assert.deepEqual(result, { tags, update });
  });
}

test('initializes a missing latest without treating authentication failures as missing', () => {
  const error = (stderr) => () => {
    throw Object.assign(new Error('inspect failed'), { stderr });
  };
  assert.equal(releaseTags(env, error(`ERROR: ${repo}:latest: not found`)).update, true);
  assert.throws(() => releaseTags(env, error('unauthorized')), /inspect failed/);
});

test('uses the highest existing release for legacy main builds', () => {
  const run = (cmd) => {
    if (cmd === 'docker') return JSON.stringify(config('latest'));
    return JSON.stringify([
      [
        {
          id: 1,
          name: 'sha256:' + 'a'.repeat(64),
          metadata: { container: { tags: ['v1.9.0', 'v1.10.0', 'stable'] } },
        },
      ],
    ]);
  };
  assert.equal(releaseTags(env, run).update, false);
  assert.equal(releaseTags({ ...env, GITHUB_REF_NAME: 'v1.10.1' }, run).update, true);
});

test('refuses conflicting platform labels', () => {
  const run = () =>
    JSON.stringify({ 'linux/amd64': config('v1.0.0'), 'linux/arm64': config('v2.0.0') });
  assert.throws(() => releaseTags(env, run), /Cannot determine/);
});
