import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARTIFACT_FILES } from './lib/artifacts.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

const READABLE = 'x-plus.user.js';
const MINIFIED = 'x-plus.user.min.js';
// A bundled but unminified file keeps its line breaks; only a minified body
// produces a line this long. Greasy Fork rejects the minified variant.
const MAX_READABLE_LINE = 5000;

const problems = [];
const check = (ok, message) => {
  if (!ok) problems.push(message);
};

function hash(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** The `// @key value` pairs of the leading userscript metadata block. */
function headerFields(text) {
  const block = /\/\/ ==UserScript==\r?\n([\s\S]*?)\/\/ ==\/UserScript==/.exec(text);
  if (!block) return null;
  const fields = new Map();
  for (const line of block[1].split(/\r?\n/)) {
    const match = /^\/\/\s+@([^\s]+)(?:\s+(.*))?$/.exec(line);
    if (!match) continue;
    const value = (match[2] ?? '').trim();
    if (!fields.has(match[1])) fields.set(match[1], []);
    fields.get(match[1]).push(value);
  }
  return fields;
}

const field = (fields, key) => fields?.get(key)?.[0];

function maxLineLength(text) {
  let max = 0;
  for (const line of text.split(/\r?\n/)) max = Math.max(max, line.length);
  return max;
}

for (const name of ARTIFACT_FILES) {
  const built = join(dist, name);
  const install = join(root, name);
  if (!existsSync(built) || !existsSync(install)) {
    problems.push(`missing ${name}; run npm run build`);
    continue;
  }
  if (hash(built) !== hash(install)) {
    problems.push(`${name} differs from dist/${name}`);
    continue;
  }
  console.log(`ok  dist ↔ root  ${name}`);
}

if (existsSync(join(root, READABLE)) && existsSync(join(root, MINIFIED))) {
  const readableText = readFileSync(join(root, READABLE), 'utf8');
  const minifiedText = readFileSync(join(root, MINIFIED), 'utf8');
  const readableSize = statSync(join(root, READABLE)).size;
  const minifiedSize = statSync(join(root, MINIFIED)).size;

  const readableLine = maxLineLength(readableText);
  const minifiedLine = maxLineLength(minifiedText);
  check(
    readableLine < MAX_READABLE_LINE,
    `${READABLE} looks minified (longest line ${readableLine} characters); Greasy Fork needs readable output`,
  );
  check(
    minifiedLine > MAX_READABLE_LINE,
    `${MINIFIED} does not look minified (longest line ${minifiedLine} characters)`,
  );
  check(
    minifiedSize < readableSize,
    `${MINIFIED} (${minifiedSize} bytes) is not smaller than ${READABLE} (${readableSize} bytes)`,
  );

  const readableHeader = headerFields(readableText);
  const minifiedHeader = headerFields(minifiedText);
  check(readableHeader !== null, `${READABLE} has no userscript metadata block`);
  check(minifiedHeader !== null, `${MINIFIED} has no userscript metadata block`);

  if (readableHeader && minifiedHeader) {
    for (const key of ['name', 'namespace', 'version']) {
      check(
        field(readableHeader, key) === field(minifiedHeader, key) &&
          field(readableHeader, key) !== undefined,
        `${READABLE} and ${MINIFIED} disagree on @${key} (${field(readableHeader, key)} vs ${field(minifiedHeader, key)})`,
      );
    }
  }

  for (const [name, header] of [
    [READABLE, readableHeader],
    [MINIFIED, minifiedHeader],
  ]) {
    if (!header) continue;
    for (const key of ['updateURL', 'downloadURL']) {
      const value = field(header, key);
      check(
        typeof value === 'string' && value.endsWith(`/${name}`),
        `${name} @${key} must point at /${name} (got ${value ?? 'nothing'})`,
      );
    }
  }

  console.log(`ok  readable    ${READABLE} · ${readableSize} bytes · longest line ${readableLine}`);
  console.log(`ok  minified    ${MINIFIED} · ${minifiedSize} bytes · longest line ${minifiedLine}`);
}

if (problems.length) {
  for (const problem of problems) console.error(`verify-artifacts: ${problem}`);
  process.exit(1);
}
