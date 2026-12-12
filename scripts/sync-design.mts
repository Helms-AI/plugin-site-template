#!/usr/bin/env node
// Run from the canonical template checkout. No discovery, dependency updates or deployment.
import { execFileSync } from 'node:child_process';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const template = resolve(import.meta.dirname, '..');
const managed = [
  'src/styles/site.css',
  'src/styles/guide-site.css',
  'src/templates/GuideSite.tsx',
  'src/templates/Shell.tsx',
  'src/organisms/GuideSearch.tsx',
  'src/DesignSystem.spec.ts',
] as const;
export type DesignPath = typeof managed[number];
interface Update {
  readonly root: string;
  readonly name: DesignPath;
  readonly before: Buffer | undefined;
  readonly after: Buffer;
}

function read(root: string, name: string): Buffer | undefined {
  let path = root;
  const dest = join(root, name);
  for (const part of ['', ...name.split('/')]) {
    path = join(path, part);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat) return undefined;
    if (path === dest ? !stat.isFile() || stat.nlink !== 1 : !stat.isDirectory()) {
      throw new Error('Unsafe file, directory or link: ' + path);
    }
  }
  return readFileSync(dest);
}

function required(root: string, name: string): Buffer {
  const content = read(root, name);
  if (!content?.length) throw new Error('Missing or empty ' + join(root, name));
  return content;
}

function packages(root: string): Map<string, string> {
  const pkg: unknown = JSON.parse(required(root, 'package.json').toString());
  if (!pkg || typeof pkg !== 'object' || !('dependencies' in pkg) ||
      !pkg.dependencies || typeof pkg.dependencies !== 'object' || Array.isArray(pkg.dependencies)) {
    throw new Error('Expected package.json dependencies in ' + root);
  }
  const deps = new Map<string, string>();
  const entries: readonly [string, unknown][] = Object.entries(pkg.dependencies);
  for (const [name, value] of entries) {
    if (/^@helms-ai\/(ui|tokens|docs)$/.test(name) && typeof value === 'string') deps.set(name, value);
  }
  return deps;
}

function imports(root: string): string[] {
  const source = required(root, 'src/main.tsx').toString().replace(/\/\*[\s\S]*?\*\//g, '');
  const paths = [...source.matchAll(/^\s*import\s+(?:[\w$]+\s+from\s+)?['"]([^'"]+)['"]/gm)]
    .map((match) => match[1] ?? '');
  // Permit product styles after the five shared sheets, keeping the license imports in order.
  let sheets = 0;
  return paths.filter((name) =>
    name.endsWith('.css') ? ++sheets <= 5 : name.startsWith('@helms-ai/ui/css/fonts/OFL-'),
  );
}

function git(cwd: string, ...args: string[]): string {
  // Do not inherit a calling hook's repository or alternate index.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  return execFileSync('git', ['--no-optional-locks', '--no-lazy-fetch', ...args], { cwd, encoding: 'utf8', env }).trim();
}

// A committed customization is clean in Git too. Only a byte-identical prior
// version of the same template path may be replaced.
function checkWritable({ root, name, before }: Update): void {
  const path = join(root, name);
  if (git(root, 'status', '--porcelain', '--ignored', '--untracked-files=all', '--', name)) {
    throw new Error('Dirty path: ' + path);
  }
  if (!before) return;
  const blob = git(root, 'hash-object', '--no-filters', '--', name);
  const history = git(template, 'rev-list', '--objects', 'HEAD', '--', name);
  if (!history.split('\n').includes(blob + ' ' + name)) throw new Error('Custom file: ' + path);
}

function run(args: readonly string[]): number {
  const write = args[0] === '--write';
  const sites = write || args[0] === '--check' ? args.slice(1) : args;
  if (!sites.length || sites.some((path) => !path || path.startsWith('-'))) {
    throw new Error('Usage: node scripts/sync-design.mts [--check|--write] <site-dir>...');
  }
  const deps = packages(template);
  const expected = imports(template);
  if (deps.size !== 3 || expected.length < 8) throw new Error('Incomplete canonical design inputs');
  const updates: Update[] = [];
  let blocked = false;
  for (const root of new Set(sites.map((site) => resolve(site)))) {
    const actual = packages(root);
    const issues: string[] = [];
    for (const [name, version] of deps) {
      if (actual.get(name) !== version) issues.push('package.json requires ' + name + '@' + version);
    }
    if (imports(root).join('\n') !== expected.join('\n')) issues.push('src/main.tsx CSS or font license imports');
    if (issues.length) blocked = true;
    for (const name of managed) {
      const after = required(template, name);
      const before = read(root, name);
      if (before?.equals(after)) continue;
      issues.push(name);
      updates.push({ root, name, before, after });
    }
    console.log(root + ' — ' + (issues.join(', ') || 'in sync'));
  }
  if (blocked) {
    if (write) console.error('No files written. Align site-owned dependencies and imports first.');
    return 1;
  }
  if (!write) return updates.length ? 1 : 0;
  updates.forEach(checkWritable);
  for (const { root, name, before, after } of updates) {
    const dest = join(root, name);
    const current = read(root, name);
    if (before ? !current?.equals(before) : current) throw new Error('Changed during sync: ' + dest);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, after, { flag: before ? 'w' : 'wx' });
    console.log('Updated ' + dest);
  }
  return 0;
}

try {
  process.exitCode = run(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
