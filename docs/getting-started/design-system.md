---
type: Guide
title: Use Helms on another site
description: Choose a plugin scaffold, import Helms packages, or export browser assets for a static host.
status: stable
tags: [design-system, adoption, fonts, templates]
generated:
  by: "process:codex"
  at: "2026-12-13T02:00:00Z"
stale_after: "2027-06-13T02:00:00Z"
---

# Use Helms on another site

| Target | Start here | How updates arrive |
| --- | --- | --- |
| New plugin | Generate the site with Plugin Forge or use this template | Package workflows and the [six shared files](overview.md#sync-the-shared-files) |
| Existing plugin | Compare its `site/` against the template | Check package versions separately from the shared files |
| App with a package build | Import the packages in the app's entry point | Update dependencies and the lockfile, then rebuild |
| Static host or independent build | Export a directory and link one stylesheet | Generate the next directory and change the asset URLs |

The `@helms-ai/tokens` package generates both themes from `tokens.json`. The `@helms-ai/ui` package supplies fonts, CSS, HTML partials, behavior and React components. Put shared changes in those sources. Keep the product's mark, copy, routes and data with the product.

## Product logos and interactive heroes

Keep the product’s own approved assets in `site/public/identity/`. Start with the artwork for the product slug and check its license, compact navigation symbol, illustrated logo, favicon, poster and link preview. Search the Helms AI design asset catalog when available. Use a published product page for visual reference if the catalog is unavailable.

The template and Forge scaffold include an optional `ProductIdentity` component. Use the stock header and explorer until the product has its own approved artwork. To add a design, place the exported files in the identity folder and register the module and stylesheet in the site head. Set the favicon and the absolute HTTPS share image for that domain. Render `ProductIdentity` in the site entry alongside the app with the product slug and a meaningful scene description. The component reads `/identity/mark.svg` for navigation, `/identity/logo.svg` for the hero and the slug’s WebP for the poster. Keep the matching motion module and its license alongside `hero.js` and `hero.css`.

The product demo and existing explorer share a view switch. Preserve the installer, guides, command examples and any custom routes. Check switching back from documentation, both themes, narrow widths, keyboard navigation and reduced motion. Confirm the poster appears with graphics disabled and that opening docs directly leaves the motion bundle unloaded.

## Write harness-first examples

Each installer and quickstart needs a `harnessPrompt` with a concrete request for its exact `command`. Use `CommandExample` on interactive pages and update the prompt whenever a choice changes the command. **Ask your harness** opens first. **CLI** preserves the original command. **MCP** identifies a tool or protocol request. Include only verified equivalents.

For published guides, add entries to `command-examples.json` beside `plugin.site.json`. Use the exact trimmed code as the key and the request as the value. For a tool with a CLI equivalent, supply an object with `harnessPrompt`, `command` and `mcp`. Describe each step in order, including dry runs and approval limits. Check inline references, tables, installation notes and lazy documentation as well as shell blocks. Keep output, configuration and source listings out of command tabs. Test keyboard selection, copy, deep links and narrow layouts.

For grouped commands, prefix the displayed subcommand with its group and a space. Use `mcp:` before a bare tool name when it shares a table label with a shell command. Set `inline` to true on an explicit pair to mark a one-word command in prose. Check the corresponding task and arguments against the plugin source.

When a block contains several independently useful operations, add `steps` to its catalog entry. Each step needs the original `command` and a matching `harnessPrompt`. The selector preserves the full example and lets readers copy one operation. Keep scripts, shell continuations and dependent setup together.

## Plugin sites

The **Open Source** link in the site header opens the [Helms AI directory](https://helms.ai/open-source/) in the same tab. The fragment comes from the plugin name in `plugin.site.json`. Use the same name for its entry in the directory. Custom pages that render `PluginSiteTemplate` directly can add `openSourceLink(config.name)` from `src/templates/GuideSite.tsx` to `extraNavLinks`. Stock pages and guide extensions include the link automatically.

Use the [stock page or guide extension](overview.md#stock-and-guide-sites) and [configure deployment](configuration.md) for the new plugin. The template uses `@helms-ai/docs` for the browser, search and documentation build. Keep `src/main.tsx` and its license links, the site's `App.tsx`, package files and configuration under the site's control.

For existing sites, run from the canonical template checkout with Node 24. Pass the site directories explicitly. The Forge scaffold and Forge's own site are separate targets.

```sh
npm run sync:design -- --check ../my-plugin/site
npm run sync:design -- --check ../plugin-forge/site ../plugin-forge/templates/site
```

Review differences before a [design sync](overview.md#sync-the-shared-files). A newer package declaration can fail the comparison even when all six files match. Compare the lockfiles and [package workflow](../architecture/deployment.md) before changing versions. Preserve custom entry points and add local styles last.

### Enroll a Helms-AI site in package updates

Start with the current [package workflow](../architecture/deployment.md) on the default branch. Ask the organization owner to approve access for the new repository.

1. Give the repository Read access in each package’s **Manage Actions access** settings. Verify a clean install and build. Check that Dependabot can resolve the same packages.
2. Add the repository to the site sync app installation. For a public site, also select it for the `HELMS_SITE_APP_PRIVATE_KEY` organization secret. For a private site, provision that key as a repository Actions secret.
3. On each relevant package publisher, append `Helms-AI/my-plugin` (using the actual repository name) to the comma-separated `PACKAGE_CONSUMER_REPOS` Actions variable. Keep the existing entries.
4. Check the next `sync-ryanhelms-deps` run, review any pull request and confirm the deployed revision in `/version.json` after the update reaches `main`.

## Applications with a package build

Use the versions in the template's `package-lock.json` for a reproducible starting point. Set the following in the consuming project's `.npmrc`. Keep the variable reference literal. Supply a package reader through the environment for installation only.

```ini
@helms-ai:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

For example, the following installs the Helms v3 package lines in an npm project.

```sh
NODE_AUTH_TOKEN=$(gh auth token) npm install @helms-ai/tokens@^0.15.2 @helms-ai/ui@^0.19.4
```

For a React 19 app using Vite, import these sheets before local styles. Use the React components exported by `@helms-ai/ui`. The 0.19 components still read some compatibility variables from `tokens/index.css`, including control sizes and density. Follow the [entry point](https://github.com/Helms-AI/plugin-site-template/blob/main/src/main.tsx) for the three license imports and links.

```ts
import '@helms-ai/ui/css/fonts.css';
import '@helms-ai/tokens/index.css';
import '@helms-ai/ui/css/index.css';
```

CSS-only builds use `@helms-ai/tokens/helms/index.css` in the middle. For a console, add `@helms-ai/ui/css/console-kit.css` after the UI index. To keep an existing reset and page layout, start with the fonts and native tokens alone.

The static build at [helms.ai](https://github.com/Helms-AI/website/blob/main/scripts/build.mjs) uses `inlineCss`, `renderHtml` and `uiDir` from `@helms-ai/ui/render.mjs`. It copies the fonts and licenses alongside the inlined styles and renders its own content. Keep generated files in sync through that site's build.

## Browser assets without npm on the target

Run in this template checkout with Node 24. Only the builder needs GitHub Packages access. Choose an existing directory served by the target site.

```sh
NODE_AUTH_TOKEN=$(gh auth token) npm ci
npm run design:export -- --write site /path/to/site/public
npm run design:export -- --check site /path/to/site/public
```

Choose one CSS profile. All include self-hosted Geist, Geist Mono and Space Grotesk, their SIL licenses and both themes.

| Profile | Contents |
| --- | --- |
| `tokens` | Variables and font faces for gradual adoption without global UI rules |
| `site` | Native tokens and the page CSS, including the reset, focus styles and reduced motion |
| `react` | Page CSS with the React compatibility variables. The application still builds its own React components and CSS modules. |
| `console` | Page CSS followed by the console kit |

Use the printed stylesheet link in the page head before product styles. Its path assumes the output directory is served at `/`. For `public/assets` served at `/assets/`, prefix the bundle name with `/assets/`. The following example uses `BUNDLE` in place of the printed directory name.

```html
<link rel="stylesheet" href="/assets/BUNDLE/helms.css">
<script defer src="/assets/BUNDLE/theme-toggle.js"></script>
```

The script is optional. A page with its own theme controller can set `data-theme="light"` or `data-theme="dark"` on `<html>`. To use the included controller, give it a button such as `<button type="button" class="btn" data-theme-toggle>Light</button>`. Dark is the default. A site can use markup such as `<a class="btn primary" href="/docs">Read the docs</a>` with the page CSS.

### Updates and verification

- The exporter hashes the profile, installed package versions and asset checksums in `helms.json` to name the directory. It checks installed versions against the template lockfile. Only serve the browser assets, keeping package credentials and build sources private.
- The default mode is `--check`. Exit 0 means the expected files match, 1 means that bundle is absent and 2 indicates a conflict or error. `--write` creates a new directory or verifies a matching one. It leaves existing pages, customized files and older releases untouched.
- After updating the template packages, export again, switch the links together and check the served URLs. Retain the previous directory for rollback until old references expire. A file check cannot verify the host page's links.
- Test narrow and wide layouts, keyboard focus, reduced motion and both themes. Verify local font requests, license files, links, metadata and the accessibility tree. Run the target's own build and tests before release.
