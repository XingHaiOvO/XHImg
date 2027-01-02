import { readFileSync, writeFileSync } from 'node:fs';
import root from '../package.json' with { type: 'json' };

if (typeof root.version !== 'string' || !root.version.trim()) {
  throw new Error('根目录 package.json 缺少有效的 version');
}

for (const app of ['web', 'server']) {
  const file = new URL(`../apps/${app}/package.json`, import.meta.url);
  const source = readFileSync(file, 'utf8');
  const pkg = JSON.parse(source);
  if (pkg.version === root.version) continue;

  pkg.version = root.version;
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  writeFileSync(file, JSON.stringify(pkg, null, 2).replaceAll('\n', eol) + eol);
}
