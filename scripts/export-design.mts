#!/usr/bin/env node
// Build from the same installed packages as the template. The destination needs no Node tooling.
import { createHash } from 'node:crypto';
import {
  chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { inlineCss, uiDir } from '@ryanhelms/ui/render.mjs';
import lock from '../package-lock.json' with { type: 'json' };

const fonts = '@ryanhelms/ui/css/fonts.css';
const tokens = '@ryanhelms/tokens/helms/index.css';
const components = '@ryanhelms/ui/css/index.css';
const sheets = {
  tokens: [fonts, tokens],
  site: [fonts, tokens, components],
  react: [fonts, '@ryanhelms/tokens/index.css', components],
  console: [fonts, tokens, components, '@ryanhelms/ui/css/console-kit.css'],
} as const;
type Profile = keyof typeof sheets;
interface ExportRequest {
  readonly profile: Profile;
  readonly root: string;
  readonly write: boolean;
}
interface Bundle {
  readonly directory: string;
  readonly files: ReadonlyMap<string, Buffer>;
}
interface Provenance {
  readonly profile: Profile;
  readonly packages: Readonly<{ '@ryanhelms/tokens': string; '@ryanhelms/ui': string }>;
  readonly sha256: Readonly<Record<string, string>>;
}

const packages = createRequire(import.meta.url);

function parse(args: readonly string[]): ExportRequest {
  const [mode, ...rest] = args;
  const [profile, root, ...extra] = mode === '--write' || mode === '--check' ? rest : args;
  if ((profile !== 'tokens' && profile !== 'site' && profile !== 'react' && profile !== 'console') ||
      !root || root.startsWith('-') || extra.length) {
    throw new Error('Usage: npm run design:export -- [--check|--write] <tokens|site|react|console> <asset-directory>');
  }
  return { profile, root: resolve(root), write: mode === '--write' };
}

function installed(name: keyof Provenance['packages'], root: string): string {
  const pkg: unknown = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const version = lock.packages[`node_modules/${name}`].version;
  if (!pkg || typeof pkg !== 'object' || !('name' in pkg) || pkg.name !== name ||
      !('version' in pkg) || pkg.version !== version) {
    throw new Error(`Expected ${name}@${version}. Run npm ci in the template checkout.`);
  }
  return version;
}

function digest(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function build(profile: Profile): Bundle {
  const versions: Provenance['packages'] = {
    '@ryanhelms/tokens': installed('@ryanhelms/tokens', dirname(packages.resolve('@ryanhelms/tokens/index.css'))),
    '@ryanhelms/ui': installed('@ryanhelms/ui', dirname(uiDir('css'))),
  };
  const css = sheets[profile].map((name) => inlineCss(packages.resolve(name))).join('\n');
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  if (/@import\b/i.test(rules)) throw new Error('Unresolved CSS import in the design packages.');
  const files = new Map<string, Buffer>([['helms.css', Buffer.from(css)]]);
  for (const match of rules.matchAll(/url\(\s*['"]?([^'")\s]+)/gi)) {
    const url = match[1];
    if (url?.startsWith('data:')) continue;
    if (!url || !/^fonts\/[a-z0-9-]+\.woff2$/.test(url)) throw new Error('Unexpected external or relative CSS asset.');
    files.set(url, readFileSync(join(uiDir('css'), url)));
  }
  const fontDir = join(uiDir('css'), 'fonts');
  for (const name of readdirSync(fontDir).sort()) {
    if (/^OFL-[a-z0-9-]+\.txt$/.test(name)) files.set('fonts/' + name, readFileSync(join(fontDir, name)));
  }
  for (const family of ['geist', 'geist-mono', 'space-grotesk']) {
    if (!files.has(`fonts/${family}-latin.woff2`) || !files.has(`fonts/OFL-${family}.txt`)) {
      throw new Error(`Missing Helms font or license for ${family}.`);
    }
  }
  files.set('theme-toggle.js', readFileSync(join(uiDir('js'), 'theme-toggle.js')));
  const sha256 = Object.fromEntries([...files].map(([name, bytes]) => [name, digest(bytes)]));
  const manifest: Provenance = { profile, packages: versions, sha256 };
  const json = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');
  files.set('helms.json', json);
  return { directory: `helms-${profile}-${digest(json).slice(0, 16)}`, files };
}

function publishDirectory(dest: string, files: Bundle['files']): void {
  // A failed write must not leave an incomplete bundle at the immutable URL.
  const stage = mkdtempSync(join(dirname(dest), '.helms-'));
  try {
    mkdirSync(join(stage, 'fonts'));
    for (const [name, bytes] of files) writeFileSync(join(stage, name), bytes, { flag: 'wx' });
    chmodSync(stage, 0o755);
    renameSync(stage, dest);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

// Never patch an existing directory. A changed release gets a different URL.
function exportDesign({ root, profile, write }: ExportRequest): number {
  const { directory, files } = build(profile);
  const dest = join(root, directory);
  if (!lstatSync(root, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('Choose an existing asset directory. The directory itself cannot be a symbolic link.');
  }
  const current = lstatSync(dest, { throwIfNoEntry: false });
  if (!current && write) {
    publishDirectory(dest, files);
  } else if (current) {
    if (!current.isDirectory() || !lstatSync(join(dest, 'fonts'), { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error('Unexpected bundle directory or link. No files written.');
    }
    for (const [name, expected] of files) {
      const file = join(dest, name);
      if (!lstatSync(file, { throwIfNoEntry: false })?.isFile() || !readFileSync(file).equals(expected)) {
        throw new Error(`Missing or changed ${file}. No files written.`);
      }
    }
  } else {
    console.log(`Missing ${dest}. Use --write to create ${files.size} files.`);
    return 1;
  }
  console.log(`${current ? 'Verified' : 'Created'} ${dest}`);
  console.log('For a directory served at / (adjust the prefix for other mount paths)');
  console.log(`<link rel="stylesheet" href="/${directory}/helms.css">`);
  return 0;
}

try {
  process.exitCode = exportDesign(parse(process.argv.slice(2)));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Design export failed.');
  process.exitCode = 2;
}
