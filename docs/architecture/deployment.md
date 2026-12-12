---
type: Architecture
title: Deployment Architecture
description: How plugin websites resolve versions, validate OKF documentation, sync @helms-ai/* dependencies, and publish static endpoints to Cloudflare.
status: stable
tags: [architecture, cloudflare, ci, provenance]
generated:
  by: "process:codex"
  at: "2026-12-12T21:00:05Z"
stale_after: "2027-06-12T21:00:05Z"
---

# Deployment Architecture

Every plugin repository owns its own self-contained workflows under `.github/workflows/`:

1. **`deploy-site.yml`** — Installs dependencies, runs `validate-deploy-config.mjs` (config parity + `@helms-ai/docs/check` OKF 0.2 conformance + loose-doc CI gate), checks `.rules/sync.mjs --check`, builds Vite static assets, verifies `/version.json` + `/docs.json` + `/docs-index.json` + `/llms.txt`, and deploys via `wrangler deploy` on push to `main`.
2. **`sync-ryanhelms-deps.yml`** checks the site's `@helms-ai/*` dependencies on a `ryanhelms-package-published` dispatch, on the daily schedule and on manual runs. A failed registry lookup stops the sync before it edits manifests. The workflow refreshes lockfiles and runs the available typecheck, test and build scripts. A direct push requires successful verification, direct mode and a GitHub App token. Other updates go through a pull request.

For a new `Helms-AI` site, grant the private Helms AI Site Sync app access to the repository and provision `HELMS_SITE_APP_PRIVATE_KEY` separately as an Actions secret. The sync workflow requests Contents and Pull requests write access only for the current repository. Only sites owned by `ryanhelms` use `APP_PRIVATE_KEY` for package sync. Without a matching app key, the workflow uses the repository token to request review.

Dependabot uses GitHub Packages only in directories whose `.npmrc` maps `@helms-ai` there. A standalone site keeps registry access at the root. With a nested site, the root package still receives ordinary npm updates.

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
