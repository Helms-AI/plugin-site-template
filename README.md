# plugin-site-template

Self-contained React + Vite + TypeScript static website template for `Helms-AI/marketplace` plugins, deployed to **Cloudflare Workers Static Assets** and built on **`@helms-ai/tokens`** and **`@helms-ai/ui`**.

## Use Helms on another site

Start with the [design system guide](docs/getting-started/design-system.md). Plugin sites share the React template. Other applications can import the packages directly. For a site without a package build, use Node 24 and GitHub Packages access from this checkout.

**Ask your harness**

> Install the locked dependencies with a clean install. Export the site assets to /path/to/site/public and show me the stylesheet link.

<details>
<summary>CLI</summary>

```sh
npm ci
npm run design:export -- --write site /path/to/site/public
```

</details>

The command prints a stylesheet link and creates a versioned directory with local fonts, licenses and an optional theme switch. It leaves the site's pages and previous versions intact.

## What is built directly into the template

- **Self-contained local GitHub Actions workflows:** `.github/workflows/deploy-site.yml` and `.github/workflows/sync-ryanhelms-deps.yml` live directly in each repo (no external marketplace deploy workflow indirection).
- **Local deployment configuration & pre-deploy gate:**
  - `deploy.config.json` holds all repo-specific deployment settings (`pluginName`, `repository`, `cloudflare.workerName`, `cloudflare.customDomain`, `orgDeps`, `rulebook`, `requiredSecrets`).
  - `scripts/configure-deploy.mjs` replaces all templated placeholders (`__PLUGIN_NAME__`, `__WORKER_NAME__`, `<plugin-name>`) across `deploy.config.json`, `wrangler.jsonc`, `plugin.site.json`, `package.json`, `index.html`, `.github/dependabot.yml`, and local `.github/workflows/*.yml`, then marks `configured: true`.
  - `scripts/validate-deploy-config.mjs` runs automatically before every deployment (and in CI on every PR and push to `main`), verifying zero placeholders, exact cross-file consistency, no hardcoded `account_id`, and rulebook sync.
  - `scripts/setup-github-deploy.mjs` is read-only. It checks Actions secret names on the repository and in its selected organization grants. It flags missing and shadowed names. Read [Deployment Architecture](docs/architecture/deployment.md) for the two Cloudflare credentials and the separate GitHub Packages grants.
- **Helms Design System by default:** Consumes `@helms-ai/tokens` and `@helms-ai/ui` from GitHub Packages (`.npmrc` included), kept automatically up to date by the local `.github/workflows/sync-ryanhelms-deps.yml`, `scripts/sync-ryanhelms-deps.mjs`, and `.github/dependabot.yml`.
- **Versioned builds & live display:** `scripts/resolve-version.mjs` resolves the canonical plugin version (`VITE_PLUGIN_VERSION` → `../.claude-plugin/plugin.json` → `plugin.site.json` → `package.json`), displays it in the header, hero facts, release ledger, and footer status bar, and emits `dist/version.json`.
- **Preinstalled & synced `rulebook` + pre-commit checks:** `.rules/` includes a pinned copy of the `plugin-full` pack from [ryanhelms/rulebook-global-hub](https://github.com/ryanhelms/rulebook-global-hub) with SHA-256 locking (`hub-lock.json`), embedded `.rules/sync.mjs`, and `.githooks/pre-commit` (`npm run hooks:install`) enforcing docs-code parity, OKF 0.2 validity, version parity, and rulebook sync on every commit.

## Quickstart

Use Node 24 for parity with GitHub Actions. The TypeScript helpers also run on Node 22.18 or newer in the 22.x line.

**Ask your harness**

> Install this checkout’s dependencies using my GitHub CLI credentials without printing the token. Start the local development server and show me its URL.

<details>
<summary>CLI</summary>

```bash
NODE_AUTH_TOKEN=$(gh auth token) npm install
npm run dev
```

</details>

### Configure the first deployment

**Ask your harness**

> Configure my-plugin for my-plugin.helms.ai. Check the repository’s GitHub Actions and deployment settings. Report missing or shadowed secret names. Leave credentials unchanged and keep their values hidden.

<details>
<summary>CLI</summary>

```bash
node scripts/configure-deploy.mjs --name my-plugin --domain my-plugin.helms.ai
npm run setup:github
npm run validate:deploy:secrets
```

</details>

### Verify the template locally

**Ask your harness**

> Check the types, run the tests and verify the Rulebook projections. Validate deployment settings with template placeholders allowed. Build the site and show me the generated version file.

<details>
<summary>CLI</summary>

```bash
npm run typecheck
npm test
npm run check:rules
node scripts/validate-deploy-config.mjs --allow-template
npm run build
cat dist/version.json
```

</details>
