// Consumer smoke test of the packed tarball against real React versions (no extra dependencies).
//   node scripts/smoke-react.mjs 16.14.0 17.0.2 18 19
// For each version: npm pack → fresh temp project → install tarball + react/react-dom →
// ESM `import` and CJS `require` of the package → renderToString of <Ellipsis> from both.
// Run `npm run build` first.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const versions = process.argv.slice(2);
if (!versions.length) versions.push('16.14.0', '17.0.2', '18', '19');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const run = (args, cwd) => execFileSync(npm, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString();

const work = mkdtempSync(join(tmpdir(), 'ellipsis-smoke-'));
let failed = false;
try {
  // npm 11 prints an array, npm 12 an object keyed by package name.
  const packed = Object.values(JSON.parse(run(['pack', '--json', '--pack-destination', work], root)));
  const tarball = join(work, packed[0].filename);

  const render = `
    const element = React.createElement(Ellipsis, { maxLines: 2, expandable: true, tooltip: true }, 'Hello world');
    const middle = React.createElement(Ellipsis, { mode: 'middle', maxLines: 1, as: 'span' }, 'file-name.pdf');
    const html = renderToString(element) + renderToString(middle);
    if (!html.includes('-webkit-line-clamp') || !html.includes('Show more') || !html.includes('file-name.pdf')) {
      throw new Error('unexpected SSR output: ' + html);
    }
    if (typeof useTruncation !== 'function') throw new Error('useTruncation missing');
  `;
  const esm = `
    import * as React from 'react';
    import { createRequire } from 'node:module';
    import { Ellipsis, useTruncation } from 'react-text-ellipsis-clamp';
    const { renderToString } = createRequire(import.meta.url)('react-dom/server');
    ${render}
    console.log('esm ok', React.version);
  `;
  const cjs = `
    const React = require('react');
    const { renderToString } = require('react-dom/server');
    const { Ellipsis, useTruncation } = require('react-text-ellipsis-clamp');
    ${render}
    console.log('cjs ok', React.version);
  `;

  for (const version of versions) {
    const dir = join(work, `react-${version}`);
    execFileSync('mkdir', ['-p', dir]);
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'smoke', private: true }));
    writeFileSync(join(dir, 'esm.mjs'), esm);
    writeFileSync(join(dir, 'cjs.cjs'), cjs);
    run(['install', '--ignore-scripts', '--no-audit', '--no-fund', '--silent', tarball, `react@${version}`, `react-dom@${version}`], dir);
    for (const file of ['esm.mjs', 'cjs.cjs']) {
      try {
        const out = execFileSync(process.execPath, [file], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
        process.stdout.write(`react@${version} ${out}`);
      } catch (error) {
        failed = true;
        console.error(`react@${version} ${file} FAILED\n${error.stderr || error.message}`);
      }
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
if (failed) process.exitCode = 1;
