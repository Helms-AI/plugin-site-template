// @vitest-environment node
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import lock from '../package-lock.json';

const script = resolve(import.meta.dirname, '../scripts/export-design.mts');
function run(...args: string[]): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

describe('portable Helms assets', () => {
  let root: string;
  beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'design export ')); });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('requires an explicit profile and asset root, with read-only checks by default', () => {
    for (const args of [[], ['site'], ['other', root], ['--write', '--check', 'site', root], ['site', root, '--unexpected']]) {
      expect(run(...args).status).toBe(2);
    }
    expect(run('site', root).status).toBe(1);
    expect(readdirSync(root)).toEqual([]);
  });

  it.each(['tokens', 'site', 'react', 'console'])('ships a self-contained %s cascade with reproducible provenance', (profile) => {
    const result = run('--write', profile, root);
    expect(result.status, result.stderr).toBe(0);
    const [name] = readdirSync(root);
    if (!name) throw new Error('Missing bundle');
    const dir = join(root, name);
    const json = readFileSync(join(dir, 'helms.json'));
    const hash = createHash('sha256').update(json).digest('hex').slice(0, 16);
    expect(name).toBe(`helms-${profile}-${hash}`);
    expect(result.stdout).toContain(`href="/${name}/helms.css"`);
    const css = readFileSync(join(dir, 'helms.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/@import|url\(\s*['"]?(?:https?:|\/\/)/i);
    expect(css).toMatch(/@font-face[\s\S]*--bg-100:[\s\S]*color-scheme:light/);
    expect(css.includes('.btn.primary')).toBe(profile !== 'tokens');
    expect(css.includes('--app-fs-body:')).toBe(profile === 'react');
    expect(css.includes('.ck-console')).toBe(profile === 'console');
    if (profile !== 'tokens') {
      expect(css).toContain('prefers-reduced-motion:reduce');
      expect(css).toContain(':focus-visible');
      expect(css.indexOf('.btn.primary')).toBeGreaterThan(css.indexOf('--bg-100:'));
    }
    const listed = ['theme-toggle.js', 'helms.css'];
    for (const family of ['geist', 'geist-mono', 'space-grotesk']) {
      const license = `fonts/OFL-${family}.txt`;
      listed.push(license);
      expect(readFileSync(join(dir, license), 'utf8')).toContain('SIL OPEN FONT LICENSE');
      for (const subset of ['latin', 'latin-ext']) {
        const font = `fonts/${family}-${subset}.woff2`;
        listed.push(font);
        expect(css).toContain(font);
        expect(readFileSync(join(dir, font)).toString('ascii', 0, 4)).toBe('wOF2');
      }
    }
    const manifest: unknown = JSON.parse(json.toString());
    expect(manifest).toEqual({
      profile,
      packages: {
        '@ryanhelms/tokens': lock.packages['node_modules/@ryanhelms/tokens'].version,
        '@ryanhelms/ui': lock.packages['node_modules/@ryanhelms/ui'].version,
      },
      sha256: Object.fromEntries(listed.map(file => [file, createHash('sha256').update(readFileSync(join(dir, file))).digest('hex')])),
    });
    expect(run('--check', profile, root).status).toBe(0);
    expect(run('--write', profile, root).stdout).toContain('Verified');
  });

  it('cleans up after an interrupted write so the next attempt can succeed', () => {
    const failWrite = `data:text/javascript,${encodeURIComponent(`
      import fs from 'node:fs';
      import { syncBuiltinESMExports } from 'node:module';
      fs.writeFileSync = () => { throw new Error('Simulated full disk'); };
      syncBuiltinESMExports();
    `)}`;
    const result = spawnSync(process.execPath, ['--import', failWrite, script, '--write', 'site', root], { encoding: 'utf8' });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Simulated full disk');
    expect(readdirSync(root)).toEqual([]);
    expect(run('--write', 'site', root).status).toBe(0);
  });

  it('preserves the host site and refuses to replace modified bundles or follow links', () => {
    const home = join(root, 'index.html');
    writeFileSync(home, 'Existing page');
    expect(run('--write', 'site', root).status).toBe(0);
    const name = readdirSync(root).find(file => file.startsWith('helms-'));
    if (!name) throw new Error('Missing bundle');
    const dir = join(root, name);
    const css = join(dir, 'helms.css');
    writeFileSync(css, '/* local */');
    expect(run('site', root).status).not.toBe(0);
    expect(run('--write', 'site', root).status).not.toBe(0);
    expect(readFileSync(css, 'utf8')).toBe('/* local */');
    const target = join(root, 'target');
    mkdirSync(target);
    symlinkSync(dir, join(target, name), 'dir');
    expect(run('--write', 'site', target).stderr).toContain('link');
    symlinkSync(target, join(root, 'alias'), 'dir');
    expect(run('--write', 'console', join(root, 'alias')).status).not.toBe(0);
    expect(readdirSync(target)).toEqual([name]);
    expect(readFileSync(home, 'utf8')).toBe('Existing page');
  });
});
