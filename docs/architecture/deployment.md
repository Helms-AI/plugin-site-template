---
type: Architecture
title: Deployment Architecture
description: How plugin websites resolve versions, validate OKF documentation, sync @helms-ai/* dependencies, and publish static endpoints to Cloudflare.
status: stable
tags: [architecture, cloudflare, ci, provenance]
generated:
  by: "process:codex"
  at: "2026-12-13T01:34:23Z"
stale_after: "2027-06-13T01:34:23Z"
---

# Deployment Architecture

Each plugin keeps its workflows in `.github/workflows/`.

1. **`deploy-site.yml`** validates configuration, rulebook projections and OKF documentation. It runs the type checker and tests, builds the site and verifies the generated endpoints. For configured sites on `main`, a push or manual run passes the checked build to a second job. That job verifies the plugin name, version and commit before giving Wrangler the Cloudflare credentials. Pull requests only build and test.
2. **`sync-ryanhelms-deps.yml`** checks the site's `@helms-ai/*` dependencies on a `ryanhelms-package-published` dispatch, on the daily schedule and on manual runs. A failed registry lookup stops the sync before it edits manifests. The workflow refreshes lockfiles and runs the available typecheck, test and build scripts. A direct push requires successful verification, direct mode and a GitHub App token. Other updates go through a pull request.

For a new `Helms-AI` site, grant the private Helms AI Site Sync app access to the repository and provision `HELMS_SITE_APP_PRIVATE_KEY` separately as an Actions secret. The sync workflow requests Contents and Pull requests write access only for the current repository. Only sites owned by `ryanhelms` use `APP_PRIVATE_KEY` for package sync. Without a matching app key, the workflow uses the repository token to request review.

In each GitHub package’s **Manage Actions access** settings, grant the site repository Read access. The workflows use `github.token` with `packages: read`. [Dependabot uses the same grants](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/manage-your-dependency-security/configure-access-to-private-registries) for GitHub Packages. Keep the scoped `.npmrc` in each package directory and commit its lockfile.

## Cloudflare credentials

Set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in GitHub Actions. For public organization sites, choose **Selected repositories** in the organization secret settings. Grant access only to the approved sites. On GitHub Free, use repository secrets for private sites. Personal sites use their own repository secrets. Keep GitHub App credentials separate.

The setup check reads secret names, including the [organization secrets shared with this repository](https://docs.github.com/en/rest/actions/secrets#list-repository-organization-secrets). A repository secret with the same name takes precedence. Resolve duplicates with the owner before relying on a shared rotation. A dry run checks local configuration only. Neither mode creates credentials or starts workflows.

Verify a production release by comparing the live `/version.json` commit to the approved revision and checking the page and assets over HTTPS.

In `Helms-AI/plugin-site-template`, the deployment workflow validates with `--allow-template` and builds the site. It skips the Cloudflare secret check and deployment on every event. Sites created from the template still require full configuration.

The dependency workflow handles published packages. Use the template's [local design sync](../getting-started/overview.md) for changes to the shared React components, CSS and design test. The site build emits local WOFF2 files and their font licenses alongside its JavaScript and CSS.

## Machine-Readable Endpoints

Every Cloudflare Workers Static Assets deploy exposes deterministic endpoints alongside the SPA UI:

| Endpoint | Purpose |
| :--- | :--- |
| `/version.json` | Resolved plugin version, git commit SHA, build timestamp, and marketplace slug |
| `/docs.json` | Structured OKF 0.2 manifest, navigation tree, graph edges, and SHA-256 digests |
| `/docs-index.json` | Precomputed weighted BM25 inverted search index |
| `/docs-data/<key>.json` | Lazy per-concept HTML, raw OKF Markdown, TOC, and provenance payload |
| `/llms.txt` | Concise agent-discovery index following llmstxt.org |
| `/llms-full.txt` | Full concatenated documentation corpus for single-fetch agent ingestion |

See [Template Overview](../getting-started/overview.md) and [Deployment Configuration](../getting-started/configuration.md) to get started.
