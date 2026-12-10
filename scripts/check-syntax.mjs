/**
 * Dependency-free syntax check for every source module.
 *
 * Node parses each file with the package's module type (`"type": "module"`),
 * so a stray bracket, an unclosed template or a bad import/export fails here
 * before the bundle is built. (A full type check would need TypeScript.)
 *
 * Parsing happens in this process through `vm.SourceTextModule`: spawning
 * `node --check` once per file starts hundreds of processes and dominates CI.
 * The constructor is still flagged as experimental, hence the one re-exec.
 */
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

if (typeof vm.SourceTextModule !== 'function') {
  // Re-run this same script with the flag that exposes the module parser.
  const result = spawnSync(
    process.execPath,
    ['--no-warnings', '--experimental-vm-modules', ...process.argv.slice(1)],
    { stdio: 'inherit' },
  );
  process.exit(result.status ?? 1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const roots = [join(root, 'src'), join(root, 'scripts'), join(root, 'test')];

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      yield* walk(path);
    } else if (name.endsWith('.js') || name.endsWith('.mjs')) {
      yield path;
    }
  }
}

let failures = 0;
let checked = 0;
for (const dir of roots) {
  for (const file of walk(dir)) {
    checked += 1;
    let source;
    try {
      source = readFileSync(file, 'utf8');
    } catch (error) {
      failures += 1;
      console.error(`✖ ${relative(root, file)}\n${error.message}`);
      continue;
    }
    try {
      // Constructing the module parses it; nothing is evaluated or linked.
      new vm.SourceTextModule(source, { identifier: file });
    } catch (error) {
      failures += 1;
      console.error(`✖ ${relative(root, file)}\n${error.message}`);
    }
  }
}

if (failures) {
  console.error(`\n${failures} of ${checked} files failed to parse.`);
  process.exit(1);
}
console.log(`✓ ${checked} files parse cleanly.`);
