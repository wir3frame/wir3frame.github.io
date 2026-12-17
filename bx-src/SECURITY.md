# BX security and recovery

BX runs the engine locally in a dedicated browser worker. Browser storage contains game state and editor projects. Keep the same origin when publishing updates so existing players can continue to access their data. Paths on the same origin share a security boundary.

## Saves and recovery

Use **Back up** next to a saved game to download a JSON file. **Import save backup** creates a separate save. It also accepts the original engine save format from the debug console. Backups contain hidden adventure information, random state and party details. Treat the files as private. An active session must be saved before backing it up. Browser preferences and unsaved editor projects are separate. Export custom projects from the editor as well.

A BX backup includes custom artwork and events if available. Bundled adventures use the installed art and events. Old custom editions are kept in IndexedDB under their engine IDs when replaced. The engine keeps its own copy of the playable adventure in saves. Versions already lost before this feature cannot be reconstructed. If local storage is full, retain the open game, export available saves and projects, and free space without clearing site data.

## Imports

Modules have an 8 MiB input limit. Backups have a 16 MiB wrapper limit and the engine checks the enclosed document. The import guard also bounds nesting, object counts, map dimensions, battlefields and artwork. Standalone and embedded SVGs pass through the drawing allowlist. Old editor projects are cleaned in memory on opening. Keep your source file if you need to edit unsupported SVG features outside BX.

Custom replacements require confirmation. The engine stages a new adventure before the sidecar shelf is written and prior IDs are retired. A failed shelf write rolls back the new upload. The browser database and local storage do not share a transaction. An abrupt shutdown during installation can leave an extra copy. Keep backups of important modules.

## Deployment

Build from bx-src with Node 24 or newer using `npm ci` and `npm run build`. Deploy the complete generated bx directory together. The compiled worker pins SHA-256 hashes of the local engine distribution and retries corrupt cached assets once. If verification still fails, reconnect and reload the site. Clearing all browser storage would also erase local games. This check assumes the deployed application and worker themselves are trusted.

Production HTML enforces a content security policy and no-referrer policy. Inline styles support SVG drawing and the user interface. The page refuses to initialize in a frame. On a host supporting [custom response headers](https://developers.cloudflare.com/pages/configuration/headers/), apply the rules in [the header template](public/_headers) at the deployment root for /bx/*. GitHub Pages does not apply this file. Verify actual response headers after deployment. The [frame-ancestors directive](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors) requires an HTTP header.

Debug tools and labs require developer mode in production. Open Developer tools on the title screen to opt in for the tab. Turn it off on the title screen or close the tab. This is a safeguard against accidental use. Anyone controlling their own browser still controls their game.

The read-only GitHub Actions workflow checks npm advisories, release-specific PyPI advisories, engine reproducibility, types and selected regression tests on matching changes and weekly. The custom bxapi wheel is built from pinned, checksum-verified source. It has no separate PyPI advisory check.

## Regression tests

Run these from `bx-src` after `npm ci` and `npm run vendor`.

- `npm run test:security` checks document and artwork limits, nested event permissions, looping event recovery, save rollback, module replacement, the engine, and compatibility with existing adventures.
- Install the test browser once with `npx playwright install --only-shell chromium`. On Linux build agents, include `--with-deps`.
- `npm run test:security:browser` builds a separate production copy under `node_modules/.bx-security-build` and serves it on loopback. Chromium uses a disposable profile. The test checks startup policies, offline play, engine cache repair, editor SVG previews after reload, developer mode, and a custom adventure backup restored after replacement.

The BX security workflow runs both commands on changes to BX, weekly and on manual dispatch. It uses isolated fixtures. Keep personal save files out of the repository and CI logs.
