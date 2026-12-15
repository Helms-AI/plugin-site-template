import siteConfig from '../plugin.site.json';
import type { RulebookSubscription } from '../scripts/configure-deploy.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  configureDeploy,
  renderDependabotConfig,
  renderLocalDeployWorkflow,
  renderLocalSyncDepsWorkflow,
} from '../scripts/configure-deploy.mjs';
import { setupGithubDeploy } from '../scripts/setup-github-deploy.mjs';
import { parseDependabotSecretRefs, validateDeployConfig } from '../scripts/validate-deploy-config.mjs';

describe('Local deployment configuration and validation', () => {
  const hub = 'rulebook-global-hub';
  const remote = 'https://github.com/ryanhelms/rulebook-global-hub.git';
  const packs = ['plugin-full'];
  const subscription: RulebookSubscription = { hub, remote, packs, checkInCi: true };

  it('defaults new sites to the public subscription and preserves explicit pack choices', () => {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-rulebook-'));
    try {
      const options = { siteDir, pluginName: 'demo', repository: 'https://github.com/Helms-AI/demo', dryRun: true };
      expect(configureDeploy(options).config.rulebook).toEqual(subscription);
      const custom = { ...subscription, packs: ['base'], checkInCi: false };
      fs.writeFileSync(path.join(siteDir, 'deploy.config.json'), JSON.stringify({ rulebook: custom }));
      expect(configureDeploy(options).config.rulebook).toEqual(custom);
    } finally {
      fs.rmSync(siteDir, { recursive: true, force: true });
    }
  });

  it.each(['.', 'site'])('isolates deployment secrets from builds and guards main for %s', (sitePath: string) => {
    const lines = renderLocalDeployWorkflow({ sitePath }).split('\n').map((line) => line.trim());
    const validator = sitePath === '.'
      ? 'node scripts/validate-deploy-config.mjs'
      : 'node site/scripts/validate-deploy-config.mjs --site-dir site';
    const guard = lines.indexOf('if [ "$GITHUB_REPOSITORY" = "Helms-AI/plugin-site-template" ]; then');
    expect(guard).toBeGreaterThan(-1);
    expect(lines.slice(guard + 1, guard + 5)).toEqual([`${validator} --allow-template`, 'else', validator, 'fi']);
    const deploy = lines.indexOf('deploy:');
    const publish = lines.indexOf('- name: Deploy to Cloudflare Workers Static Assets');
    expect(deploy).toBeGreaterThan(guard);
    expect(publish).toBeGreaterThan(deploy);
    expect(lines.slice(deploy + 1, deploy + 3)).toEqual([
      'needs: build',
      "if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main' && github.repository != 'Helms-AI/plugin-site-template'",
    ]);
    expect(lines.slice(0, publish).join('\n')).not.toMatch(/secrets\.|CLOUDFLARE/);
    expect(lines.slice(publish)).toContain('CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}');
    expect(lines.slice(publish)).toContain('CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}');
    expect(lines).toContain('NODE_AUTH_TOKEN: ${{ github.token }}');
    expect(lines).toContain('uses: actions/upload-artifact@v4');
    expect(lines).toContain('- uses: actions/download-artifact@v4');
    expect(lines.slice(publish).join('\n')).not.toMatch(/npm (ci|install)|npx /);
  });

  it('blocks unconfigured templated placeholders unless --allow-template is set', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-unconfigured-'));
    try {
      for (const f of ['wrangler.jsonc', 'plugin.site.json', 'package.json', '.npmrc', 'index.html']) {
        fs.copyFileSync(path.join(process.cwd(), f), path.join(tmp, f));
      }
      fs.writeFileSync(
        path.join(tmp, 'deploy.config.json'),
        JSON.stringify(
          {
            configured: false,
            pluginName: '__PLUGIN_NAME__',
            repository: 'https://github.com/Helms-AI/__PLUGIN_NAME__',
            marketplace: 'Helms-AI/marketplace',
            cloudflare: { workerName: '__WORKER_NAME__', customDomain: '' },
          },
          null,
          2,
        ),
      );
      fs.mkdirSync(path.join(tmp, '.github', 'workflows'), { recursive: true });
      fs.writeFileSync(path.join(tmp, '.github', 'workflows', 'deploy-site.yml'), 'name: deploy-site\n');

      const strict = validateDeployConfig({ siteDir: tmp, allowTemplate: false, skipRulebook: true });
      expect(strict.ok).toBe(false);
      expect(strict.needsConfiguration).toBe(true);

      const allowed = validateDeployConfig({ siteDir: tmp, allowTemplate: true, skipRulebook: true });
      expect(allowed.ok).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('validates the current site directory cleanly', () => {
    const deployCfg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'deploy.config.json'), 'utf8'));
    const res = validateDeployConfig({
      siteDir: process.cwd(),
      allowTemplate: deployCfg.configured !== true,
      skipRulebook: true,
    });
    expect(res.ok).toBe(true);
    expect(res).not.toHaveProperty('vault');
  });

  it('aligns existing npm roots only when allowed and preserves locked dependencies', () => {
    const siteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-lock-'));
    try {
      for (const name of ['deploy.config.json', 'wrangler.jsonc', 'plugin.site.json', 'package.json', '.npmrc', 'index.html']) {
        fs.copyFileSync(path.join(process.cwd(), name), path.join(siteDir, name));
      }
      const options = { siteDir, repoRoot: siteDir, pluginName: 'demo', repository: 'https://github.com/Helms-AI/demo' };
      const lock = path.join(siteDir, 'package-lock.json');
      const shrinkwrap = path.join(siteDir, 'npm-shrinkwrap.json');
      const dep = { name: 'example', version: '1.2.3', integrity: 'fixture' };
      const root = { name: 'old', version: '0.0.1', dependencies: { example: '^1' } };
      const modern = { lockfileVersion: 3, packages: { '': root, 'node_modules/example': dep } };
      const legacy = { lockfileVersion: 1, dependencies: { example: dep } };
      fs.writeFileSync(lock, JSON.stringify(modern));
      fs.writeFileSync(shrinkwrap, JSON.stringify(legacy));
      configureDeploy({ ...options, dryRun: true });
      expect(fs.readFileSync(lock, 'utf8')).toBe(JSON.stringify(modern));
      configureDeploy({ ...options, canWrite: (file) => file !== path.join(siteDir, 'package.json') });
      expect(fs.readFileSync(lock, 'utf8')).toBe(JSON.stringify(modern));
      const result = configureDeploy({ ...options, canWrite: (file) => file !== shrinkwrap });
      expect(result.filesUpdated).toContain('package-lock.json');
      expect(result.filesUpdated).not.toContain('npm-shrinkwrap.json');
      expect(fs.readFileSync(shrinkwrap, 'utf8')).toBe(JSON.stringify(legacy));
      const identity = { name: 'demo-site', version: siteConfig.version };
      expect(JSON.parse(fs.readFileSync(lock, 'utf8'))).toEqual({
        ...modern, ...identity, packages: { ...modern.packages, '': { ...root, ...identity } },
      });
      expect(configureDeploy(options).filesUpdated).not.toContain('package-lock.json');
      expect(JSON.parse(fs.readFileSync(shrinkwrap, 'utf8'))).toEqual({ ...legacy, ...identity });
      fs.unlinkSync(shrinkwrap);
      configureDeploy(options);
      expect(fs.existsSync(shrinkwrap)).toBe(false);
    } finally {
      fs.rmSync(siteDir, { recursive: true, force: true });
    }
  });

  it('configures templated files to repo-specific values, writes native GitHub settings, and passes strict validation', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-template-cfg-'));
    try {
      for (const f of ['deploy.config.json', 'wrangler.jsonc', 'plugin.site.json', 'package.json', '.npmrc', 'index.html']) {
        fs.copyFileSync(path.join(process.cwd(), f), path.join(tmp, f));
      }
      const res = configureDeploy({
        siteDir: tmp,
        repoRoot: tmp,
        pluginName: 'my-cool-plugin',
        repository: 'https://github.com/ryanhelms/my-cool-plugin',
        customDomain: 'my-cool-plugin.helms.ai',
      });
      expect(res.ok).toBe(true);
      expect(res.config.configured).toBe(true);
      expect(res.config.cloudflare.workerName).toBe('my-cool-plugin-site');
      expect(res.config.cloudflare.customDomain).toBe('my-cool-plugin.helms.ai');
      expect(res.config).not.toHaveProperty('vault');
      expect(res.config.rulebook).toEqual(subscription);
      expect(res.config.requiredSecrets).toEqual(['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']);

      const dependabotRefs = parseDependabotSecretRefs(path.join(tmp, '.github', 'dependabot.yml'));
      expect(dependabotRefs).toEqual([]);

      const validated = validateDeployConfig({ siteDir: tmp, allowTemplate: false, skipRulebook: true });
      expect(validated.ok).toBe(true);
      expect(validated.needsUserAction).toBe(false);

      const plan = setupGithubDeploy({ siteDir: tmp, dryRun: true });
      expect(plan.ok).toBe(true);
      expect(plan.mode).toBe('github');
      expect(plan.settingsUrl).toBe('https://github.com/ryanhelms/my-cool-plugin/settings/secrets/actions');
      const retiredOption = { siteDir: tmp, mode: 'dispatch' };
      expect(() => setupGithubDeploy(retiredOption)).toThrow('read-only');
      expect(plan.repoSlug).toBe('ryanhelms/my-cool-plugin');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('recognizes Rulebook v3 multi-hub hubs[] config without warnings and warns on legacy v2 config', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-rulebook-v3-'));
    try {
      for (const f of ['deploy.config.json', 'wrangler.jsonc', 'plugin.site.json', 'package.json', '.npmrc', 'index.html']) {
        fs.copyFileSync(path.join(process.cwd(), f), path.join(tmp, f));
      }
      configureDeploy({
        siteDir: tmp,
        repoRoot: tmp,
        pluginName: 'v3-hub-demo',
        repository: 'https://github.com/ryanhelms/v3-hub-demo',
        customDomain: 'v3-hub-demo.helms.ai',
      });
      fs.mkdirSync(path.join(tmp, '.rules'), { recursive: true });
      fs.writeFileSync(
        path.join(tmp, '.rules', 'config.json'),
        JSON.stringify(
          {
            version: 3,
            initialized: true,
            scope: 'project',
            harnesses: ['claude', 'codex', 'antigravity'],
            hubs: [
              { enabled: true, name: 'org-base-hub', packs: ['base'], include: [], exclude: [] },
              { enabled: true, name: 'rulebook-global-hub', packs: ['plugin-full'], include: [], exclude: [] },
            ],
          },
          null,
          2,
        ),
      );

      const v3 = validateDeployConfig({ siteDir: tmp, allowTemplate: false, skipRulebook: false });
      expect(v3.ok).toBe(true);
      expect(v3.warnings.filter((w) => /Rulebook/i.test(w))).toEqual([]);

      fs.writeFileSync(
        path.join(tmp, '.rules', 'config.json'),
        JSON.stringify(
          {
            version: 2,
            initialized: true,
            scope: 'project',
            hub: { enabled: true, name: 'rulebook-global-hub', packs: ['plugin-full'] },
          },
          null,
          2,
        ),
      );
      const v2 = validateDeployConfig({ siteDir: tmp, allowTemplate: false, skipRulebook: false });
      expect(v2.ok).toBe(true);
      expect(v2.warnings.some((w) => /legacy v1\/v2/i.test(w))).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('renders sync-ryanhelms-deps workflow with direct commitMode default, App token minting, and verify PR fallback', () => {
    const wf = renderLocalSyncDepsWorkflow();
    expect(wf).toContain('COMMIT_MODE: "direct"');
    expect(wf).toContain('NODE_AUTH_TOKEN: ${{ github.token }}');
    expect(wf).not.toMatch(/PACKAGES_READ_TOKEN|plugin-deploy-vault/);
    expect(wf).toContain("HAS_APP_KEY: ${{ (github.repository_owner == 'Helms-AI' && secrets.HELMS_SITE_APP_PRIVATE_KEY != '') || (github.repository_owner == 'ryanhelms' && secrets.APP_PRIVATE_KEY != '') }}");
    expect(wf).toContain("if: steps.check.outputs.updated == 'true' && env.HAS_APP_KEY == 'true' && github.event.repository.name != ''");
    expect(wf).toContain('uses: actions/create-github-app-token@f418cff399f7aef4c2f0ad47e25ca7a6abbdd6fc # v3');
    expect(wf).toContain("client-id: ${{ github.repository_owner == 'Helms-AI' && 'Iv23likTK8TV55XKzwy1' || 'Iv23li2Mun2CoUeFOX45' }}");
    expect(wf).toContain("private-key: ${{ (github.repository_owner == 'Helms-AI' && secrets.HELMS_SITE_APP_PRIVATE_KEY) || (github.repository_owner == 'ryanhelms' && secrets.APP_PRIVATE_KEY) || '' }}");
    expect(wf).toContain('owner: ${{ github.repository_owner }}');
    expect(wf).toContain('repositories: ${{ github.event.repository.name }}');
    expect(wf).toContain('permission-contents: write');
    expect(wf).toContain('permission-pull-requests: write');
    expect(wf).toContain('continue-on-error: true');
    expect(wf).toContain("steps.verify.outcome == 'success'");
    expect(wf).toContain("steps.app.outcome == 'success' && steps.app.outputs.token != ''");
    expect(wf).toContain('gh pr create');
    expect(wf).not.toContain('git add -A');
    const ifLines = wf.split('\n').filter((l) => /^\s*if:/.test(l));
    for (const line of ifLines) {
      expect(line).not.toMatch(/secrets\./);
    }
  });

  it('renders dependabot.yml with weekly schedule, PR limit 3, grouped dev toolchain, and ignored major bumps', () => {
    const cfg = renderDependabotConfig({ sitePath: 'site', hasRootPackageJson: true });
    expect(cfg).toContain('directory: /');
    expect(cfg).toContain('directory: /site');
    expect(cfg).toContain('interval: weekly');
    expect(cfg).toContain('open-pull-requests-limit: 3');
    expect(cfg).toContain('helms-ai-packages:');
    expect(cfg).toContain('dev-toolchain:');
    expect(cfg).toContain('dependency-type: "development"');
    expect(cfg).toContain('- "minor"');
    expect(cfg).toContain('- "patch"');
    for (const dep of [
      'vite',
      '@vitejs/plugin-react',
      'vitest',
      'typescript',
      'jsdom',
      '@testing-library/jest-dom',
      '@types/node',
    ]) {
      expect(cfg).toContain(`- dependency-name: "${dep}"`);
    }
    expect(cfg).toContain('- "version-update:semver-major"');
    expect(cfg).not.toContain('interval: daily');
  });
});

describe('Dependabot registry scope', () => {
  it('keeps ordinary root updates independent of a nested site', () => {
    const cfg = renderDependabotConfig({ sitePath: '/site/' });
    expect(cfg).toContain('directory: /\n    schedule:');
    expect(cfg).toContain('directory: /site\n    schedule:');
    expect(renderDependabotConfig()).toContain('directory: /\n    schedule:');
    expect(renderDependabotConfig({ githubPackageDirs: [] })).not.toContain('registries:');
  });

  it('keeps weekly UI package checks without an explicit registry credential', () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dependabot-scope-'));
    try {
      const siteDir = path.join(repoRoot, 'site');
      fs.mkdirSync(siteDir);
      for (const file of ['deploy.config.json', 'wrangler.jsonc', 'plugin.site.json', 'package.json', '.npmrc', 'index.html']) {
        fs.copyFileSync(path.join(process.cwd(), file), path.join(siteDir, file));
      }
      fs.writeFileSync(path.join(repoRoot, 'package.json'), '{}');
      fs.writeFileSync(path.join(repoRoot, '.npmrc'), 'registry=https://registry.npmjs.org/\n');
      fs.mkdirSync(path.join(repoRoot, 'ui'));
      fs.writeFileSync(path.join(repoRoot, 'ui', 'package.json'), '{}');
      fs.copyFileSync(path.join(siteDir, '.npmrc'), path.join(repoRoot, 'ui', '.npmrc'));
      const options = { siteDir, repoRoot, pluginName: 'demo', repository: 'https://github.com/Helms-AI/demo' };
      const configPath = path.join(repoRoot, '.github', 'dependabot.yml');
      configureDeploy(options);
      const cfg = fs.readFileSync(configPath, 'utf8');
      expect(cfg).toContain('directory: /\n    schedule:');
      expect(cfg).toContain('directory: /site\n    schedule:');
      expect(cfg).not.toMatch(/registries:|secrets\./);
      expect(cfg).toContain('directory: /ui\n    schedule:');

      fs.copyFileSync(path.join(siteDir, '.npmrc'), path.join(repoRoot, '.npmrc'));
      configureDeploy(options);
      expect(fs.readFileSync(configPath, 'utf8')).toContain('directory: /\n    schedule:');
    } finally {
      fs.rmSync(repoRoot, { recursive: true, force: true });
    }
  });
});

describe('Design system and identity enforcement gate', () => {
  it('rejects deprecated @ryanhelms packages and missing @helms-ai CSS imports', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-design-gate-'));
    try {
      for (const f of ['deploy.config.json', 'wrangler.jsonc', 'plugin.site.json', 'package.json', '.npmrc', 'index.html']) {
        fs.copyFileSync(path.join(process.cwd(), f), path.join(tmp, f));
      }
      configureDeploy({
        siteDir: tmp,
        repoRoot: tmp,
        pluginName: 'gate-demo',
        repository: 'https://github.com/Helms-AI/gate-demo',
        customDomain: 'gate-demo.helms.ai',
      });

      const pkg = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8'));
      pkg.dependencies['@ryanhelms/ui'] = '^0.1.0';
      fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify(pkg, null, 2));

      fs.mkdirSync(path.join(tmp, 'src'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'src', 'main.tsx'), "import './styles/site.css';\n");

      const failed = validateDeployConfig({ siteDir: tmp, allowTemplate: false, skipRulebook: true });
      expect(failed.ok).toBe(false);
      expect(failed.errors.some((e: string) => /deprecated @ryanhelms packages/i.test(e))).toBe(true);
      expect(failed.errors.some((e: string) => /@helms-ai\/tokens\/index\.css/.test(e))).toBe(true);
      expect(failed.errors.some((e: string) => /@helms-ai\/ui\/css\/index\.css/.test(e))).toBe(true);
      expect(failed.warnings.some((w: string) => /Helms-AI\/design-assets/.test(w))).toBe(true);

      delete pkg.dependencies['@ryanhelms/ui'];
      fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify(pkg, null, 2));
      fs.writeFileSync(
        path.join(tmp, 'src', 'main.tsx'),
        "import '@helms-ai/tokens/index.css';\nimport '@helms-ai/ui/css/index.css';\n",
      );
      fs.mkdirSync(path.join(tmp, 'public', 'identity'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'public', 'identity', 'mark.svg'), '<svg/>');
      fs.writeFileSync(path.join(tmp, 'public', 'identity', 'social.png'), 'png');

      const passed = validateDeployConfig({ siteDir: tmp, allowTemplate: false, skipRulebook: true });
      expect(passed.ok).toBe(true);
      expect(passed.warnings.filter((w: string) => /design-assets/i.test(w))).toEqual([]);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
