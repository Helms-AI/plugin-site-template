import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import siteConfig from '../plugin.site.json';
import config from '../plugin.site.json';
import deploy from '../deploy.config.json';
import { resolveVersionMeta } from '../scripts/resolve-version.mjs';

const TEST_META = {
  name: 'demo-plugin',
  version: '1.4.2',
  tag: 'v1.4.2',
  commit: 'abc1234',
  builtAt: '2026-12-10T18:00:00Z',
  marketplace: 'Helms-AI/marketplace',
  source: 'plugin.json',
};

describe('Plugin site template', () => {
  it('separates the GitHub marketplace from the installed catalog identifier', () => {
    for (const source of [config, deploy]) {
      expect(source.marketplace).toBe('Helms-AI/marketplace');
      expect(source.marketplaceAlias).toBe('ryanhelms');
    }
  });

  beforeEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('displays the live plugin version across header, build facts, and status bar', () => {
    render(<App meta={TEST_META} />);
    const versionMatches = screen.getAllByText('v1.4.2');
    expect(versionMatches.length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText('abc1234').length).toBeGreaterThanOrEqual(2);
  });

  it('exposes the Documentation link in the header and renders the OKF /docs browser', () => {
    render(<App meta={TEST_META} />);
    const docsLinks = screen.getAllByRole('link', { name: 'Documentation' });
    expect(docsLinks.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(docsLinks[0]!);
    expect(window.location.pathname).toBe('/docs');
    expect(screen.getByRole('heading', { level: 1, name: /documentation/i })).toBeInTheDocument();
    expect(screen.getByText('Helms Plugin Fleet')).toBeInTheDocument();
  });

  it.each(['/', '/docs'])('opens a single stock search dialog on %s', (path) => {
    window.history.replaceState(null, '', path);
    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAccessibleName(`Search ${siteConfig.displayName} docs`);
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the landing page and stock actions without a guide renderer', () => {
    render(
      <App
        config={{ ...siteConfig, guide: { navigation: [{ label: 'Guide', href: '/guide' }] } }}
        extraNavLinks={[{ label: 'Directory', href: '/directory', reload: true }]}
        extraFooterLinks={[{ label: 'Index', href: '/directory/index.json', reload: true }]}
        heroExtraAction={{ label: 'Browse directory', href: '/directory' }}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: siteConfig.headline })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Guide' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Directory' })).toHaveAttribute('href', '/directory');
    expect(screen.getByRole('link', { name: 'Index' })).toHaveAttribute('href', '/directory/index.json');
    expect(screen.getByRole('link', { name: 'Browse directory' })).toHaveAttribute('href', '/directory');
  });

  it('switches harness install commands when selecting another tab', () => {
    render(<App meta={TEST_META} />);
    const codexTab = screen.getByRole('tab', { name: 'OpenAI Codex' });
    fireEvent.click(codexTab);
    expect(codexTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/codex plugin marketplace add/i)).toBeInTheDocument();
  });

  it('toggles between dark and light themes on documentElement', () => {
    document.documentElement.dataset.theme = 'dark';
    render(<App meta={TEST_META} />);
    const toggle = screen.getByRole('button', { name: /toggle color theme/i });
    fireEvent.click(toggle);
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('resolves version from VITE_PLUGIN_VERSION env override first', () => {
    const resolved = resolveVersionMeta(process.cwd(), {
      VITE_PLUGIN_NAME: 'override-plugin',
      VITE_PLUGIN_VERSION: '2.3.4',
      VITE_GIT_SHA: 'deadbeef1234',
      VITE_BUILD_DATE: '2026-12-10T12:00:00Z',
    });
    expect(resolved.name).toBe('override-plugin');
    expect(resolved.version).toBe('2.3.4');
    expect(resolved.tag).toBe('v2.3.4');
    expect(resolved.commit).toBe('deadbee');
    expect(resolved.source).toBe('env');
  });
});
