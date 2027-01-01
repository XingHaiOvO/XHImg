import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const indexes = new Set([
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
]);
const images = new Set([
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.v2+json',
]);

function validateDigest(digest) {
  if (typeof digest !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(digest)) {
    throw new Error('Invalid GHCR digest');
  }
}

function tags(version) {
  validateDigest(version.name);
  const labels = version.metadata?.container?.tags;
  if (!Number.isSafeInteger(version.id) || !Array.isArray(labels)) {
    throw new Error('Incomplete GHCR version metadata');
  }
  return labels;
}

export function registry(env, run = execFileSync) {
  const { GITHUB_REPOSITORY, OWNER_TYPE } = env;
  const repository = GITHUB_REPOSITORY.toLowerCase();
  const [owner, name] = repository.split('/');
  if (!['User', 'Organization'].includes(OWNER_TYPE)) throw new Error('Unknown package owner');
  const scope = OWNER_TYPE === 'Organization' ? 'orgs' : 'users';
  const path = `/${scope}/${owner}/packages/container/${name}/versions`;
  const read = (cmd, ...args) => JSON.parse(run(cmd, args, { maxBuffer: 32 * 1024 * 1024 }));
  const list = () => read('gh', 'api', '--paginate', '--slurp', path + '?per_page=100').flat();
  return { repository, path, read, list, listTags: () => list().flatMap(tags) };
}

export function cleanup(env, run = execFileSync) {
  const { PUBLISHED_TAG, PUBLISHED_DIGEST, UPDATE_LATEST } = env;
  const { repository, path, read, list } = registry(env, run);
  const versions = list();
  const tagged = versions.filter((v) => tags(v).length);
  const published = tagged.find((v) => v.name === PUBLISHED_DIGEST);
  const latest = tagged.find((v) => tags(v).includes('latest'));
  if (
    !published ||
    !latest ||
    (UPDATE_LATEST !== 'false' && latest !== published) ||
    !tags(published).includes(PUBLISHED_TAG)
  ) {
    throw new Error('GHCR has not confirmed latest and the published tag. Skipping cleanup.');
  }

  // GHCR also lists platform manifests and attestations as untagged versions.
  const keep = new Set();
  function protect(digest, type) {
    validateDigest(digest);
    if (keep.has(digest)) return;
    keep.add(digest);
    if (images.has(type)) return;
    const manifest = read(
      'docker',
      'buildx',
      'imagetools',
      'inspect',
      '--raw',
      `ghcr.io/${repository}@${digest}`,
    );
    if (images.has(manifest.mediaType)) return;
    if (
      !indexes.has(manifest.mediaType) ||
      !Array.isArray(manifest.manifests) ||
      !manifest.manifests.length
    ) {
      throw new Error(`Cannot safely inspect ${digest}`);
    }
    for (const child of manifest.manifests) protect(child.digest, child.mediaType);
  }
  for (const version of tagged) protect(version.name);

  const obsolete = versions.filter((v) => !keep.has(v.name));
  console.log(`GHCR: ${versions.length} versions, ${obsolete.length} unreferenced`);
  if (!obsolete.length) return;
  // Abort if another publisher introduced a new root during manifest inspection.
  if (list().some((v) => tags(v).length && !keep.has(v.name))) {
    throw new Error('GHCR tags changed during cleanup. Skipping deletion.');
  }
  for (const version of obsolete) {
    const endpoint = `${path}/${version.id}`;
    const current = read('gh', 'api', endpoint);
    if (tags(current).length || current.name !== version.name) {
      throw new Error('GHCR version changed. Stopping cleanup.');
    }
    run('gh', ['api', '--method', 'DELETE', endpoint]);
    console.log(`Deleted unreferenced version ${version.name}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  cleanup(process.env);
