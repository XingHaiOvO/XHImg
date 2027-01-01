import { pathToFileURL } from 'node:url';
import { registry } from './cleanup-ghcr.mjs';

const release = /^v[0-9]+\.[0-9]+\.[0-9]+$/;

function higher(candidate, current) {
  const a = candidate.slice(1).split('.').map(BigInt);
  const b = current.slice(1).split('.').map(BigInt);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

function latestVersion({ repository, read, listTags }) {
  const ref = `ghcr.io/${repository}:latest`;
  let image;
  try {
    image = read('docker', 'buildx', 'imagetools', 'inspect', '--format', '{{json .Image}}', ref);
  } catch (error) {
    // Only an explicitly missing manifest permits initializing latest.
    if (error.stderr?.toString().includes(`${ref}: not found`)) return null;
    throw error;
  }
  // A rebuild can move the version tag away from latest. Read its immutable image label.
  const configs = image.config ? [image] : Object.values(image);
  const versions = new Set(
    configs.map((c) => c.config?.Labels?.['org.opencontainers.image.version']),
  );
  const [version] = versions;
  if (versions.size !== 1 || (version !== 'latest' && !release.test(version))) {
    throw new Error('Cannot determine the version of latest');
  }
  if (version !== 'latest') return version;

  // Older main builds used the literal label "latest". Use the highest existing release.
  let highest = null;
  for (const tag of listTags()) {
    if (release.test(tag) && (!highest || higher(tag, highest))) highest = tag;
  }
  return highest;
}

export function releaseTags(env, run) {
  const next = env.GITHUB_REF_NAME;
  if (!release.test(next)) throw new Error('Expected a vX.Y.Z tag');
  const ghcr = registry(env, run);
  const current = latestVersion(ghcr);
  const update = !current || higher(next, current);
  const repository = `ghcr.io/${ghcr.repository}`;
  const tags = [`${repository}:${next}`];
  if (update) tags.push(`${repository}:latest`);
  return { tags, update };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { tags, update } = releaseTags(process.env);
  console.log(`tags=${tags.join(',')}`);
  console.log(`update_latest=${update}`);
}
