// The package is "type": "module", so `require` consumers need CommonJS-flavoured declaration
// files (.d.cts). Emit them next to the ESM .d.ts files and make relative specifiers explicit
// so both resolve correctly under `moduleResolution: node16/nodenext`.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const relative = /(from\s+['"])(\.{1,2}\/[^'"]+?)(['"])/g;

for (const name of readdirSync(dist)) {
  if (!name.endsWith('.d.ts')) continue;
  const file = resolve(dist, name);
  const source = readFileSync(file, 'utf8');
  const strip = (spec) => spec.replace(/\.(js|cjs|mjs)$/, '');
  writeFileSync(file, source.replace(relative, (_, a, spec, b) => `${a}${strip(spec)}.js${b}`));
  writeFileSync(
    file.replace(/\.d\.ts$/, '.d.cts'),
    source.replace(relative, (_, a, spec, b) => `${a}${strip(spec)}.cjs${b}`)
  );
}
