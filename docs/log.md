# Documentation Log

## 2026-12-14

- The installed catalog alias is now `helms-ai`. The marketplace was renamed from `ryanhelms`.

## 2026-12-13

- Updated GitHub links and setup examples for the repositories now owned by Helms-AI. The installed marketplace alias remains `ryanhelms`.

- Updated [deployment configuration](getting-started/configuration.md) to align existing npm lockfiles with the site package and respect protected paths.
- Added a read-only [design sync report](getting-started/overview.md#sync-the-shared-files) for Plugin Forge with template revision, file hashes and local differences.
- Switched the [project and site](getting-started/overview.md) to the public `plugin-full` pack from `ryanhelms/rulebook-global-hub` and regenerated the lockfile and harness instructions.

## 2026-12-12

- Documented [product logos and interactive heroes](getting-started/design-system.md#product-logos-and-interactive-heroes), including the view switch and static fallback.

- Added the [Open Source header link](getting-started/design-system.md#plugin-sites) to plugin homepages, documentation and custom guides.

- Switched [deployment](architecture/deployment.md) to GitHub Actions secret selection, read-only setup checks and a separate release job. Dependabot and the package workflows now use repository access grants.
- Let the [primary header](getting-started/overview.md) span the full desktop width while keeping narrow-screen controls and content spacing intact.

- Updated the [install example](getting-started/design-system.md) and its matching request to use the command tabs from `@helms-ai/ui` 0.19.4.

- Made [harness-first command examples](getting-started/design-system.md#write-harness-first-examples) the default in the site template and documentation. Readers can choose individual steps in a sequence.

- Pointed the [site defaults](getting-started/overview.md) at Helms-AI/marketplace and retained the installed catalog identifier.

- Scoped [Dependabot registry access](architecture/deployment.md) to npm directories configured for GitHub Packages.
- Added [site enrollment steps](getting-started/design-system.md) for package access, app setup and publisher notifications.
- Updated [package sync](architecture/deployment.md) and the generated workflow to use the repository owner’s GitHub App and scope its token to one repository.
- Updated [package setup](architecture/deployment.md) to use the `@helms-ai` scope on GitHub Packages. Other dependencies continue to install from npm.

- Added [design system adoption instructions](getting-started/design-system.md) and `design:export` for sites that serve static assets.
- Updated the [deployment workflow](architecture/deployment.md) and its generator to keep `Helms-AI/plugin-site-template` exempt from Cloudflare deployment.
- Fixed mobile deep links under wrapped navigation and breadcrumbs. Compact navigation keeps full labels and touch targets, and scrolling cancels the pending font adjustment.
- Aligned the template with the Helms website design packages, local fonts and license notices. Documented the six shared files, `sync:design` checks and write mode in the [Template Overview](getting-started/overview.md).
- Updated [Deployment Architecture](architecture/deployment.md) to cover dependency lookup failures, verified GitHub App pushes and pull request fallback.
- Added the optional guide shell, combined page and documentation search, and stock navigation, footer and hero options. The [Template Overview](getting-started/overview.md) lists the portable files and explains how to opt in.

## 2026-12-11

- Upgraded `@ryanhelms/docs` (`^0.3.1`), `@ryanhelms/ui` (`^0.18.1`), and `@ryanhelms/tokens` (`^0.14.1`), and updated `renderLocalSyncDepsWorkflow` in `scripts/configure-deploy.mjs` (plus `.github/workflows/sync-ryanhelms-deps.yml`) to default `commitMode` to `direct` with GitHub App token minting and verified-build PR fallback.
- Updated [Deployment & Sync](architecture/deployment.md), `scripts/configure-deploy.mjs`, and `.github/workflows/sync-ryanhelms-deps.yml` to reference the standalone `@ryanhelms/*` package repositories (`Helms-AI/tokens`, `Helms-AI/ui`, `Helms-AI/docs`, `Helms-AI/okf`) instead of the retiring `ryanhelms/marketplace-source` repo.

## 2026-12-10

- Updated `scripts/validate-deploy-config.mjs` to support Rulebook v3 multi-hub `hubs[]` subscriptions (with legacy v1/v2 migration warnings) and migrated repository `.rules/` and `.rules/sync.mjs` to Rulebook `0.3.0` config v3 / lockfile v2.
- Initialized canonical OKF 0.2 documentation bundle powered by `@ryanhelms/docs` and `@ryanhelms/ui@0.16.0`.
- Added interactive Obsidian-style Knowledge Graph (`/docs/graph`), collapsible/pinnable per-URL rails, BM25 search (`⌘K`), SHA-256 provenance verification, and `/llms.txt` agent endpoints.
- Subscribed `.rules/` to the former site hub and added `.githooks/pre-commit` + `scripts/check-docs-precommit.mjs` for commit-time docs-code parity and OKF validation.
