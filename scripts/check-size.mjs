// Verifies gzipped bundle sizes against the budgets in .bundlesizerc.json (no extra deps).
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(readFileSync(resolve(root, '.bundlesizerc.json'), 'utf8'));

function parseSize(value) {
  const match = /^\s*([\d.]+)\s*(b|kb|kib|mb)?\s*$/i.exec(String(value));
  if (!match) throw new Error(`Invalid size: ${value}`);
  const unit = (match[2] || 'b').toLowerCase();
  const factor = unit === 'b' ? 1 : unit === 'mb' ? 1024 * 1024 : 1024;
  return Math.round(parseFloat(match[1]) * factor);
}

let failed = false;
for (const file of config.files) {
  const buffer = readFileSync(resolve(root, file.path));
  const size = file.compression === 'gzip' ? gzipSync(buffer, { level: 9 }).length : buffer.length;
  const limit = parseSize(file.maxSize);
  const ok = size <= limit;
  failed ||= !ok;
  console.log(
    `${ok ? 'PASS' : 'FAIL'} ${file.path}: ${(size / 1024).toFixed(2)} kB` +
      `${file.compression === 'gzip' ? ' gzipped' : ''} (limit ${file.maxSize}, raw ${(buffer.length / 1024).toFixed(2)} kB)`
  );
}
if (failed) {
  process.exitCode = 1;
}
