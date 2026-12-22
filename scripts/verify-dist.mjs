// Post-build guard for the published bundles (no extra dependencies). Fails the build when:
// - a bundle imports `react/jsx-runtime` / `react/jsx-dev-runtime`: React 16.14/17 have no
//   `exports` map, so that bare specifier cannot be resolved by Node ESM or webpack `.mjs`;
// - `"use client";` is not the first statement (React Server Components);
// - a `.d.cts` file references an ESM (`.js`) declaration, or a `.d.ts` references `.cjs`.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const errors = [];

for (const bundle of ['index.mjs', 'index.cjs']) {
  const content = readFileSync(resolve(dist, bundle), 'utf8');
  if (/react\/jsx-(dev-)?runtime/.test(content)) {
    errors.push(`${bundle} imports react/jsx-runtime (breaks React 16.14/17 under strict ESM)`);
  }
  if (!content.startsWith('"use client";')) {
    errors.push(`${bundle} does not start with "use client";`);
  }
  const imports = [...content.matchAll(/(?:from\s*|require\()\s*["']([^"']+)["']/g)].map((m) => m[1]);
  const unexpected = imports.filter((spec) => spec !== 'react');
  if (unexpected.length) errors.push(`${bundle} imports ${unexpected.join(', ')} (only "react" is allowed)`);
}

for (const name of readdirSync(dist)) {
  const source = name.endsWith('.d.ts') || name.endsWith('.d.cts') ? readFileSync(resolve(dist, name), 'utf8') : null;
  if (source === null) continue;
  const wrongExt = name.endsWith('.d.cts') ? /from\s+['"]\.{1,2}\/[^'"]+\.js['"]/ : /from\s+['"]\.{1,2}\/[^'"]+\.cjs['"]/;
  if (wrongExt.test(source)) errors.push(`${name} references the wrong module format`);
}

if (errors.length) {
  for (const error of errors) console.error(`verify-dist: ${error}`);
  process.exitCode = 1;
} else {
  console.log('verify-dist: OK (no jsx-runtime import, "use client" banner, declaration specifiers)');
}
