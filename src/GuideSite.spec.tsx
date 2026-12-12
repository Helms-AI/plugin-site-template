import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { docsHref, type DocsVirtualModule } from '@helms-ai/docs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import docs from 'virtual:plugin-docs';
import config from '../plugin.site.json';
import { GuideSite, type GuideExtension } from './templates/GuideSite';

const extension: GuideExtension = {
  navigation: [{ label: 'Examples', href: '/examples' }],
  entries: [
    { title: 'Sample A', detail: 'First page', href: '/examples/a' },
    { title: 'Sample B', detail: 'Second page', href: '/examples/b' },
  ],
  renderPage: (path) => <h1>Page {path}</h1>,
};
const props = { config, meta: __PLUGIN_META__, docs, extension };

describe('Guide site extension', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    document.documentElement.dataset.theme = 'dark';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it.each([false, true])('corrects a lazy deep link after fonts settle unless interrupted (%s)', async (interrupted) => {
    window.history.replaceState(null, '', '/docs/getting-started/overview#late-heading');
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(79);
    const previous = Object.getOwnPropertyDescriptor(document, 'fonts');
    let finishFonts: () => void = () => {};
    const ready = new Promise<void>((resolve) => { finishFonts = resolve; });
    Object.defineProperty(document, 'fonts', { configurable: true, value: { ready } });
    try {
      render(<GuideSite {...props} />);
      const shell = screen.getByRole('main').querySelector<HTMLElement>('.hd-shell');
      expect(shell?.style.getPropertyValue('--site-docs-bar-height')).toBe('79px');
      const target = document.createElement('h2');
      target.id = 'late-heading';
      const scroll = vi.fn();
      target.scrollIntoView = scroll;
      await act(async () => {
        screen.getByRole('article').append(target);
      });
      expect(scroll).toHaveBeenCalledTimes(1);
      expect(scroll).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
      if (interrupted) fireEvent.wheel(window, { deltaY: 100 });
      const frame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));
      await act(async () => {
        finishFonts();
        await ready;
        await frame();
        await frame();
      });
      expect(scroll).toHaveBeenCalledTimes(interrupted ? 1 : 2);
      await act(async () => {
        fireEvent.resize(window);
        await frame();
      });
      expect(scroll).toHaveBeenCalledTimes(interrupted ? 1 : 2);
    } finally {
      if (previous) Object.defineProperty(document, 'fonts', previous);
      else Reflect.deleteProperty(document, 'fonts');
    }
  });

  it('normalizes nested paths and keeps guide navigation, version and theme on docs routes', () => {
    window.history.replaceState(null, '', '/examples/a/');
    render(
      <GuideSite
        {...props}
        fleet={[]}
        extension={{ ...extension, footerLinks: [{ label: 'History', href: '/history' }] }}
      />,
    );
    const nav = within(screen.getByRole('navigation', { name: 'Primary' }));
    expect(screen.getByRole('heading', { name: 'Page /examples/a' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'Examples' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByText(__PLUGIN_META__.tag).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(__PLUGIN_META__.commit)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Toggle color theme' }));
    expect(localStorage.getItem('helms-plugin-theme')).toBe('light');
    fireEvent.click(nav.getByRole('link', { name: 'Documentation' }));
    expect(screen.getByRole('heading', { level: 1, name: /documentation/i })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'Documentation' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByText('Helms Plugin Fleet')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Quickstart' })).not.toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('light');
    fireEvent.click(screen.getByRole('link', { name: 'History' }));
    expect(screen.getByRole('heading', { name: 'Page /history' })).toBeInTheDocument();
  });

  it('uses one combined keyboard search from both the guide and the docs browser', () => {
    render(<GuideSite {...props} />);
    expect(screen.queryByRole('link', { name: 'Releases' })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'K', metaKey: true });
    const modal = within(screen.getByRole('dialog'));
    const input = modal.getByRole('textbox');
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: 'Template Overview' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(window.location.pathname).toBe('/docs/getting-started/overview');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Helms Plugin Fleet')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const results = within(screen.getByRole('dialog'));
    const field = results.getByRole('textbox');
    fireEvent.change(field, { target: { value: 'Sample' } });
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    expect(results.getByRole('link', { name: /Sample B/ })).toHaveAttribute('aria-current', 'true');
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(screen.getByRole('heading', { name: 'Page /examples/b' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('loads a non-inline index and keeps Escape available for empty results', async () => {
    const fetchIndex = vi.fn(async () => Response.json({
      format: 'mcp-apps-kb-index/1',
      digest: docs.manifest.digest,
      docs: [['getting-started/overview', 50]],
      terms: { lookupword: [0, 2] },
    }));
    vi.stubGlobal('fetch', fetchIndex);
    render(<GuideSite {...props} docs={{ ...docs, searchIndex: null }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Search documentation' }));
    const dialog = within(screen.getByRole('dialog'));
    const input = dialog.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'lookupword' } });
    expect(await dialog.findByRole('link', { name: /Template Overview/ })).toBeInTheDocument();
    expect(fetchIndex).toHaveBeenCalledWith('/docs-index.json', expect.anything());
    fireEvent.change(input, { target: { value: 'unmatchedxyz' } });
    expect(dialog.getByRole('status')).toHaveTextContent('No results');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps canonical article links to nested guide pages inside the preview', () => {
    const key = 'getting-started/overview';
    const article = docs.inlineConcepts?.[key];
    if (!article) throw new Error('Expected an inline overview');
    const bundle: DocsVirtualModule = {
      ...docs,
      inlineConcepts: {
        [key]: {
          ...article,
          html: `<a href="${docs.manifest.siteUrl}/examples/a?mode=demo">Read example</a>`,
        },
      },
    };
    window.history.replaceState(null, '', docsHref(key));
    render(<GuideSite {...props} docs={bundle} />);
    fireEvent.click(screen.getByRole('link', { name: 'Read example' }));
    expect(screen.getByRole('heading', { name: 'Page /examples/a' })).toBeInTheDocument();
    expect(window.location.search).toBe('?mode=demo');
  });
});
