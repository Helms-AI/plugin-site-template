# plugin-site-template

Self-contained React + Vite + TypeScript static website template for `ryanhelms/marketplace` plugins, deployed to **Cloudflare Workers Static Assets** and built on **`@ryanhelms/tokens`** and **`@ryanhelms/ui`**.

## Use Helms on another site

Start with the [design system guide](docs/getting-started/design-system.md). Plugin sites share the React template. Other applications can import the packages directly. For a site without a package build, run the following from this checkout after `npm ci` with Node 24 and GitHub Packages access.

```sh
npm run design:export -- --write site /path/to/site/public
```

The command prints a stylesheet link and creates a versioned directory with local fonts, licenses and an optional theme switch. It leaves the site's pages and previous versions intact.

## What is built directly into the template

- **Self-contained local GitHub Actions workflows:** `.github/workflows/deploy-site.yml` and `.github/workflows/sync-ryanhelms-deps.yml` live directly in each repo (no external marketplace deploy workflow indirection).
- **Local deployment configuration & pre-deploy gate:**
  - `deploy.config.json` holds all repo-specific deployment settings (`pluginName`, `repository`, `cloudflare.workerName`, `cloudflare.customDomain`, `orgDeps`, `rulebook`, `vault`, `requiredSecrets`, `requiredDependabotSecrets`).
  - `scripts/configure-deploy.mjs` replaces all templated placeholders (`__PLUGIN_NAME__`, `__WORKER_NAME__`, `<plugin-name>`) across `deploy.config.json`, `wrangler.jsonc`, `plugin.site.json`, `package.json`, `index.html`, `.github/dependabot.yml`, and local `.github/workflows/*.yml`, then marks `configured: true`.
  - `scripts/validate-deploy-config.mjs` runs automatically before every deployment (and in CI on every PR and push to `main`), verifying zero placeholders, exact cross-file consistency, no hardcoded `account_id`, rulebook sync, and (with `--check-secrets`) GitHub Actions secrets, Dependabot secrets, and `@ryanhelms/*` package visibility.
  - `scripts/setup-github-deploy.mjs` (`npm run setup:github`) automatically provisions missing Actions & Dependabot secrets from the private encrypted vault (`ryanhelms/plugin-deploy-vault`), either via GitHub Actions dispatch (zero local keys required!) or in-memory AES-256-GCM decryption (`FORGE_VAULT_KEY`).
- **Helms Design System by default:** Consumes `@ryanhelms/tokens` and `@ryanhelms/ui` from GitHub Packages (`.npmrc` included), kept automatically up to date by the local `.github/workflows/sync-ryanhelms-deps.yml`, `scripts/sync-ryanhelms-deps.mjs`, and `.github/dependabot.yml`.
- **Versioned builds & live display:** `scripts/resolve-version.mjs` resolves the canonical plugin version (`VITE_PLUGIN_VERSION` → `../.claude-plugin/plugin.json` → `plugin.site.json` → `package.json`), displays it in the header, hero facts, release ledger, and footer status bar, and emits `dist/version.json`.
- **Preinstalled & synced `rulebook` + pre-commit checks:** `.rules/` is subscribed to [`ryanhelms/plugin-site-rulebook-hub`](https://github.com/ryanhelms/plugin-site-rulebook-hub) (`packs: ["plugin-site"]`) with SHA-256 locking (`hub-lock.json`), embedded `.rules/sync.mjs`, and `.githooks/pre-commit` (`npm run hooks:install`) enforcing docs-code parity, OKF 0.2 validity, version parity, and rulebook sync on every commit.

## Quickstart

```bash
NODE_AUTH_TOKEN=$(gh auth token) npm install
npm run dev
```

Configure templated values and provision GitHub Actions + Dependabot secrets from `ryanhelms/plugin-deploy-vault` before first deploy (automated by **`plugin-forge`** skills):

```bash
node scripts/configure-deploy.mjs --name my-plugin --domain my-plugin.helms.ai
npm run setup:github
npm run validate:deploy:secrets
```

Verify everything locally:

```bash
npm run typecheck
npm test
npm run check:rules
node scripts/validate-deploy-config.mjs --allow-template
npm run build
cat dist/version.json
```
