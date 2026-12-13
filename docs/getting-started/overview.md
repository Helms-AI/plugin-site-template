---
type: Overview
title: Template Overview
description: Shared React + Vite + Cloudflare Workers Static Assets template built on @helms-ai/tokens, @helms-ai/ui, and @helms-ai/docs.
status: stable
tags: [overview, template, okf, helms-ui]
generated:
  by: "process:codex"
  at: "2026-12-13T15:00:00Z"
stale_after: "2027-06-13T15:00:00Z"
---

# Template Overview

Use `Helms-AI/marketplace` as the GitHub repository and preserve `ryanhelms` as the installed catalog alias.

`plugin-site-template` is the canonical static website shell for every `Helms-AI/marketplace` plugin. Every deployed plugin site shares the same Helms Operator Console design system and verifiable documentation browser while staying zero-backend static HTML/JS/CSS on Cloudflare Workers Static Assets.

The primary header spans the viewport. Desktop tools and the site identity sit one `--space-5` inset from the edges. Page content keeps its own maximum width. Narrow screens retain the compact spacing and second navigation row.

## Shared Package Stack

| Package | Responsibility |
| :--- | :--- |
| `@helms-ai/tokens` | Design tokens (`--bg-*`, `--text-*`, `--accent*`, `--font-*`) for dark and light themes |
| `@helms-ai/ui` | Single standard atomic components package (`atoms/`, `molecules/`, `organisms/`, `templates/` including `PluginSiteTemplate`) |
| `@helms-ai/docs` | OKF 0.2 compiler, Vite plugin, CI hygiene validator, and Web 3.0 Knowledge Browser (`/docs`, `/docs/graph` interactive force graph, collapsible/pinnable per-URL rails, `⌘K` BM25 search) |

## Stock and guide sites

`src/App.tsx` passes the site configuration, build metadata and compiled docs to `GuideSite`. By default it renders the shared `PluginSiteTemplate` landing page, install tabs, release ledger and docs browser. Pass `extraNavLinks`, `extraFooterLinks` or `heroExtraAction` directly to `GuideSite` to add stock actions. Use `reload: true` on a navigation or footer link that needs a full browser load.

For custom pages, supply a `GuideExtension` through the `extension` prop. The site's own `App.tsx` can use `extension={config.guide && { navigation: config.guide.navigation, entries, renderPage }}`. Adding `guide.navigation` to `plugin.site.json` alone leaves the stock view in place.

| Extension field | What the site supplies |
| :--- | :--- |
| `navigation` | An array of links with `label` and `href`. The header adds Documentation automatically. |
| `entries` | Search entries with `title`, `detail` and `href`. Cmd+K or Ctrl+K searches these alongside the compiled documentation. |
| `renderPage(path)` | A React renderer for the home page, custom routes and missing pages. Paths omit query strings, hashes and trailing slashes except for `/`. The shared router owns `/docs` and its descendants. |
| `footerLinks` | Optional extra links to show on both guide pages and docs pages. |

Both modes use the default docs fleet directory. Pass `fleet={[]}` to `GuideSite` to hide it. The shared header and footer use the resolved version, and the theme persists across navigation.

## Helms design system

Plugin sites use the same published design packages as [ryanhelms/website](https://github.com/ryanhelms/website). Keep the following imports in order in `src/main.tsx`. The UI index includes the reset and reduced-motion rules.

```ts
import '@helms-ai/ui/css/fonts.css';
import '@helms-ai/tokens/index.css';
import '@helms-ai/ui/css/index.css';
import '@helms-ai/docs/styles.css';
import './styles/site.css';
```

Vite bundles Space Grotesk, Geist and Geist Mono locally. Keep the three `OFL-*.txt?url&no-inline` imports and their license links in the entry point. The build emits the font files and SIL Open Font License notices under `dist/assets/`.

`src/styles/site.css` connects React components to the dark and light tokens. Panels and controls are square. The orange focus outline appears immediately. Compact navigation keeps touch targets at least 44px tall. Browsers with scroll timelines show an azure progress line and an orange node while motion is enabled.

`src/main.tsx` measures the sticky header before the first jump to a heading. `GuideSite` also measures the docs breadcrumb row. For a direct link, it waits for the article to appear and corrects the position once after the fonts load. User interaction cancels the pending correction. Keep the header measurement in the local entry point when syncing the shared files.

To customize the header, load a site-local stylesheet after the shared styles. Set `--product-mark` to a local CSS `url(...)` and `--product-mark-size` to `var(--size-control-sm)` on `:root`. Keep the product name as text. Leave the shared stylesheet and palette unchanged.

## Sync the shared files

Run the template's command with Node 24 from the canonical checkout. Replace `<site-dir>...` with one or more local site directories containing `package.json` and `src/`. Run the check first. Omitting the mode also selects `--check`.

```sh
npm run sync:design -- --check <site-dir>...
npm run sync:design -- --write <site-dir>...
```

The command compares these six files relative to each site root.

- `src/templates/GuideSite.tsx`
- `src/templates/Shell.tsx`
- `src/organisms/GuideSearch.tsx`
- `src/styles/guide-site.css`
- `src/styles/site.css`
- `src/DesignSystem.spec.ts`

It also checks the dependency ranges for `@helms-ai/tokens`, `@helms-ai/ui` and `@helms-ai/docs`, the stylesheet order and the font license imports. Reconcile package and entry point differences before running `--write`.

For Plugin Forge, ask your harness to compare the Forge site and scaffold with the pinned template checkout and return a read-only JSON report.

```sh
npm run --silent sync:design -- --check --json ../plugin-forge/site ../plugin-forge/templates/site
```

Run from a full Git checkout. Save the `template` object from a clean run alongside the adoption record. Schema version 1 includes the full Git revision, whether the sync script or design inputs are dirty, whether history is shallow, the required dependency ranges and imports, and SHA-256 hashes of the six shared files. The revision identifies the comparison source. It cannot establish which commit originally generated a site.

The `sites` array follows argument order, with duplicate directories removed and paths relative to the working directory. Each result includes `inSync`, package names in `dependencyDrift`, `importsMatch` and each file’s `actualSha256` (null if missing). A file can be `current`, `missing`, `previous` (matches available history at that path) or `custom-or-unknown`. Review unknown files manually, especially with shallow history. A previous match still needs a clean target before writing.

JSON mode only checks. Exit 0 means all sites match, 1 means drift and 2 means an error reported on stderr. Use `--silent` with npm to keep stdout parseable.

Write mode checks all targets before copying. It can create missing files. To replace an existing file, the file must be clean in Git and match a previous template revision at that path. The command leaves package manifests, lockfiles, `src/main.tsx`, product content and deployment settings untouched. Repeat the check after syncing and run the site's typecheck, tests and build.

For a new scaffold, start with the template's `src/App.tsx`, `src/types.ts` and `src/main.tsx`. In an existing app, merge the optional `PluginSiteConfig.guide` type locally and import `GuideSite` from `./templates/GuideSite`. It loads the scoped guide styles.

## Update published packages across sites

Each site's `sync-ryanhelms-deps.yml` workflow runs on the package publication dispatch, daily or on manual dispatch. It checks all package versions before writing dependency changes. A lookup failure stops the update. Only a verified update with a GitHub App token and direct mode enabled can push to `main`. Other proposed updates go through a pull request. See [Deployment Architecture](../architecture/deployment.md) for verification details.

## Rulebook Hub & Pre-Commit Docs-Sync

- Both `.rules/config.json` and `deploy.config.json` select the public `plugin-full` pack from [ryanhelms/rulebook-global-hub](https://github.com/ryanhelms/rulebook-global-hub). Review the commit and file hashes in `.rules/hub-lock.json` when refreshing the pack. Rulebook 0.8.0 imports `AGENTS.md` through `.claude/rules/rulebook-agent-instructions.md` so project instructions stay out of the plugin root. Check generated files with `npm run check:rules`.
- Activate local pre-commit checks with `npm run hooks:install` (sets `core.hooksPath=.githooks`), running `scripts/check-docs-precommit.mjs` on every commit to enforce OKF 0.2 conformance, rulebook sync, version parity, and staged code-to-docs parity.

## Next Steps

- Review [Deployment Configuration](configuration.md) to bind a plugin repo to its Cloudflare domain and read-only plugin mounts.
- Read [Deployment Architecture](../architecture/deployment.md) to understand how GitHub Actions checks the site version, uses deployment credentials and verifies rulebook sync.
