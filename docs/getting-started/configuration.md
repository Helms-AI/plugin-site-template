---
type: Guide
title: Deployment Configuration
description: Replace templated placeholders with repo-specific values, mount protected plugin runtime assets read-only, and verify before first deploy.
status: stable
tags: [configuration, deploy, mounts, okf]
generated:
  by: "process:codex"
  at: "2026-12-13T20:42:00Z"
stale_after: "2027-06-13T20:42:00Z"
---

# Deployment Configuration

All deployment parameters live locally in `deploy.config.json`, `wrangler.jsonc`, and `plugin.site.json`. Run the configurator once before your first push to `main`:

```bash
npm run configure:deploy -- \
  --name my-plugin \
  --domain my-plugin.helms.ai
```

The configurator copies the site package name and version into existing `package-lock.json` and `npm-shrinkwrap.json` files in the site directory. It updates the top level and the root entry in the `packages` map when present. It preserves locked dependencies and leaves missing lockfiles absent.

Dry runs leave all files untouched. Callers of `configureDeploy` can supply a `canWrite` callback that receives each absolute output path. Returning false skips that file. Protecting the site’s `package.json` also skips both lockfiles.

## Read-Only Plugin Asset Mounts

Protected runtime plugin files (`skills/`, `commands/`, `references/`, `knowledge/`, `agents/`) stay in place in your repository so plugin manifests and `vendor.json` are never disturbed. `configure-deploy.mjs` auto-detects them and declares read-only `docs.mounts` in `deploy.config.json`:

```json
{
  "docs": {
    "format": "okf-0.2",
    "root": "docs",
    "mounts": [
      { "id": "knowledge", "label": "Knowledge Base", "kind": "okf", "path": "knowledge" },
      { "id": "references", "label": "Plugin References", "kind": "markdown-tree", "path": "references" },
      { "id": "components", "label": "Skills & Commands", "kind": "plugin-components", "skillsPath": "skills", "commandsPath": "commands" }
    ],
    "checkInCi": true,
    "strictLooseDocs": true
  }
}
```

## Local Verification

```bash
npm run validate:deploy
npm run typecheck
npm test
npm run build
```

See [Template Overview](overview.md) and [Deployment Architecture](../architecture/deployment.md) for CI workflow details.
