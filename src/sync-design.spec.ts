import { execFileSync, spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { DesignPath } from '../scripts/sync-design.mjs';

const template = resolve(import.meta.dirname, '..');
const fixtures: string[] = [];
const style: DesignPath = 'src/styles/site.css';
const shell: DesignPath = 'src/templates/Shell.tsx';
// A parent Git hook can export an index or working tree. Keep fixture writes local.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));

function run(...args: string[]): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [join(template, 'scripts/sync-design.mts'), ...args], { encoding: 'utf8', env });
}

function site(): string {
  const root = mkdtempSync(join(tmpdir(), 'design-sync-'));
  fixtures.push(root);
  execFileSync('git', ['init', '-q'], { cwd: root, env });
  mkdirSync(join(root, 'src/styles'), { recursive: true });
  for (const name of ['src/main.tsx', 'package.json']) copyFileSync(join(template, name), join(root, name));
  return root;
}

function saveStyle(root: string): void {
  execFileSync('git', ['add', style], { cwd: root, env });
  execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=test@example.org',
    'commit', '--no-gpg-sign', '-qm', 'fixture'], { cwd: root, env });
}

afterEach(() => {
  for (const root of fixtures.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('template design sync', () => {
  it('requires explicit sites, defaults to checking and only writes the six shared paths', () => {
    expect(run().status).toBe(2);
    expect(run('--write', '--check', template).status).toBe(2);
    const root = site();
    const main = join(root, 'src/main.tsx');
    const source = readFileSync(main, 'utf8') + "\nimport './styles/product.css';\n";
    writeFileSync(main, source);
    const check = run(root);
    expect(check.status).toBe(1);
    expect(check.stdout).toContain(shell);
    expect(existsSync(join(root, style))).toBe(false);
    const write = run('--write', root);
    expect(write.status, write.stderr).toBe(0);
    expect(write.stdout.match(/^Updated /gm)).toHaveLength(6);
    expect(readFileSync(main, 'utf8')).toBe(source);
    expect(readFileSync(join(root, shell))).toEqual(readFileSync(join(template, shell)));
    expect(existsSync(join(root, 'src/App.tsx'))).toBe(false);
    expect(run('--check', root).status).toBe(0);
    expect(run('--write', root).stdout).toContain('in sync');
  });

  it('reports reproducible provenance and drift without writing to either target', () => {
    const root = site();
    const css = join(root, style);
    writeFileSync(css, '/* local */');
    saveStyle(root);
    writeFileSync(join(root, 'package.json'), '{"dependencies":{}}');
    writeFileSync(join(root, 'src/main.tsx'), '// product entry');
    expect(run('--write', '--json', root).status).toBe(2);
    const check = run('--check', '--json', template, root);
    expect(check.status, check.stderr).toBe(1);
    expect(check.stdout).toBe(run('--json', template, root).stdout);
    const report: unknown = JSON.parse(check.stdout);
    const sha256 = createHash('sha256').update(readFileSync(join(template, style))).digest('hex');
    expect(report).toMatchObject({
      schemaVersion: 1,
      template: {
        revision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: template, env, encoding: 'utf8' }).trim(),
        files: expect.arrayContaining([{ path: style, sha256 }]),
      },
      sites: [
        { site: '.', inSync: true, files: expect.arrayContaining([
          { path: style, status: 'current', actualSha256: sha256 },
        ]) },
        { inSync: false, importsMatch: false, dependencyDrift: ['@helms-ai/docs', '@helms-ai/tokens', '@helms-ai/ui'],
          files: expect.arrayContaining([
            { path: style, status: 'custom-or-unknown', actualSha256: createHash('sha256').update('/* local */').digest('hex') },
            { path: shell, status: 'missing', actualSha256: null },
          ]) },
      ],
    });
    expect(run('--json', template).status).toBe(0);
    expect(readFileSync(css, 'utf8')).toBe('/* local */');
    expect(existsSync(join(root, shell))).toBe(false);
  });

  it('reports outdated packages, CSS order and missing licenses without touching any site', () => {
    const first = site();
    const root = site();
    const main = join(root, 'src/main.tsx');
    const pkg = join(root, 'package.json');
    const old = readFileSync(pkg, 'utf8').replace('@helms-ai/ui', 'missing-ui');
    writeFileSync(pkg, old);
    const lines = readFileSync(main, 'utf8').split('\n');
    lines.splice(0, 2, ...lines.slice(0, 2).reverse());
    writeFileSync(main, lines.join('\n'));
    const check = run('--write', first, root);
    expect(check.status).toBe(1);
    expect(check.stdout).toContain('@helms-ai/ui');
    expect(check.stdout).toContain('src/main.tsx');
    expect(readFileSync(pkg, 'utf8')).toBe(old);
    expect(existsSync(join(first, style))).toBe(false);
    writeFileSync(main, readFileSync(join(template, 'src/main.tsx'), 'utf8').replace('OFL-geist.', 'missing.'));
    expect(run(root).stdout).toContain('src/main.tsx');
  });

  it('protects both dirty and committed custom files before writing any changes', () => {
    const root = site();
    const css = join(root, style);
    writeFileSync(css, '/* local customization */');
    expect(run('--write', root).stderr).toContain('Dirty path');
    saveStyle(root);
    expect(run('--write', root).stderr).toContain('Custom file');
    expect(readFileSync(css, 'utf8')).toBe('/* local customization */');
    expect(existsSync(join(root, shell))).toBe(false);
  });

  it('updates a clean stylesheet from an earlier template revision', () => {
    const previous = site();
    const target = site();
    expect(run('--write', previous, target).status).toBe(0);
    for (const root of [previous, target]) saveStyle(root);
    mkdirSync(join(previous, 'scripts'));
    const script = join(previous, 'scripts/sync-design.mts');
    copyFileSync(join(template, 'scripts/sync-design.mts'), script);
    writeFileSync(join(previous, style), '/* next shared style */');
    const check = spawnSync(process.execPath, [script, '--json', target], { encoding: 'utf8', env });
    expect(check.status, check.stderr).toBe(1);
    const report: unknown = JSON.parse(check.stdout);
    expect(report).toMatchObject({
      template: { dirty: true },
      sites: [{ files: expect.arrayContaining([expect.objectContaining({ path: style, status: 'previous' })]) }],
    });
    expect(readFileSync(join(target, style))).toEqual(readFileSync(join(template, style)));
    const result = spawnSync(process.execPath, [script, '--write', target], { encoding: 'utf8', env });
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(join(target, style), 'utf8')).toBe('/* next shared style */');
  });

  it('rejects symlinks to files and directories', () => {
    const root = site();
    const other = site();
    symlinkSync(join(other, 'src'), join(root, 'src/templates'), 'dir');
    expect(run('--write', root).status).toBe(2);
    expect(existsSync(join(other, 'src/Shell.tsx'))).toBe(false);
    symlinkSync(join(root, 'src/main.tsx'), join(other, style));
    expect(run('--write', other).status).toBe(2);
  });
});
