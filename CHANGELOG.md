# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.0]

### Added
- The objects tab fills itself: what your scenes draw, most expensive first, for Three.js and Phaser. Also in the export, as
  `drawn`.
- `entities.from(list, read)`: point POG at the list of players and creatures your game already keeps, and the entities tab
  fills itself.
- `Pog.ready()`, the same as on the hook, so one example works with both.

### Fixed
- The examples shown in empty tabs did not work with the hook.
- A game's own styles for `code`, `pre` and headings changed the text inside the overlay.
- Hover a row to read a name that was cut off.
- "select a row to inspect" is no longer shown when there are no rows.

## [0.3.0]

POG now supports Three.js as well as Phaser. The package is renamed from `phaser-pog` to `performance-of-game`.

### Moving from phaser-pog 0.2

| Before | Now |
| --- | --- |
| `from "phaser-pog"` | `from "performance-of-game/phaser"` |
| `instrumentDrawCalls(scene, tracked)` needed | On for every scene. `drawCalls: false` turns it off |
| `spriteCount` series | `objects` |
| `meta.rendererType`, `meta.gpuRenderer` | `meta.renderer`, `meta.gpu` |
| `frameSpeed` (px/f) on tracked sprites | `speed` (u/s) |
| `{ unit: "B/s", aggregate: "sum" }` | `{ unit: "B/s", aggregate: "rate" }` |
| `subscribe()` on inspectors | Removed. Nothing used it |
| `?pog=1` | `?pog_on=1`, remembered by the browser tab until `?pog_on=0` |
| `new PogPlugin(manager, options)` | Options go in the plugin entry's `data` |

`pog.sprites` and `defaultTab: "sprites"` still work; the new name is `objects`.

### Added
- **The hook**, `performance-of-game/hook`: `pog.renderer()`, `pog.game()` and `pog.room()` from anywhere in your code. It is
  there in development and empty in a production build.
- `attachPhaser(pog, game)`: attach to a Phaser game that is already running.
- **POG-server**: `monitorColyseus(Room)` from `performance-of-game/server`, for Colyseus 0.16 to 0.18, and a **server** tab
  that shows its numbers in the game. `measure()` names parts of a tick. `performance-of-game/server/register` loads it
  without a code change.
- A line above the tabs with the client's frame and the server's tick next to each other.
- **Three.js**: `registerThreePog(renderer)` and `attachThree(pog, renderer)`, for `WebGLRenderer` and `WebGPURenderer`.
  Per scene: draw calls, shadow draw calls, triangles, CPU render time, objects, instances, and culling by kind of object.
  Per renderer: the totals, fps, frame time, geometries, textures, programs and render passes.
- An engine-independent core: `new Pog()` from `performance-of-game`.
- `frameMsWorst`: the longest single frame of each bucket, so a one-frame hitch shows.
- Phaser: `updateMs` and `renderMs` per scene.
- `"max"` and `"rate"` aggregates.
- Browser tests on real Three.js and Phaser releases.

### Fixed
- Installing from GitHub gave a package with no code in it. It now builds on install.
- Options passed to `registerPog` were ignored.
- Phaser draw calls counted the whole game once for each instrumented scene, and could count render nodes instead of draws
  on Phaser 4. They now count real draws, instanced ones included, and split them by scene.
- `frameMs` used Phaser's smoothed delta, which hides hitches.
- Scenes added after boot were never tracked, and a restarted scene stayed frozen.
- Clicks on a row were often lost, because the overlay rebuilt its rows five times a second. It now updates them in place.
- Entity ids, scene names and channel names were inserted as HTML, so another player's name could inject markup.
- An id containing `:` could not be inspected.
- Series read less often than the flush loop showed false zeros.
- `B/s` and `msg/s` were totals per bucket, not per second.
- One message payload that could not be serialised made the whole export fail.
- The Colyseus adapter hooked `onMessage("*")`, which sees only unhandled messages and silenced the SDK's warning about
  them. It now counts sends by type and reads real sizes from the socket, without serialising each message again.
- `attachWebSocket` ignored `channelOf` for outbound messages.

## [0.2.0]

### Added
- Phaser 4 support. The plugin auto-detects the Phaser major version at
  runtime and switches behavior where the API differs.
- Draggable overlay window. Grab the header and move it anywhere; the
  position persists across reloads in `localStorage` under
  `pog-overlay-position`. Click the close/export buttons in the header
  without triggering a drag.
- Position is clamped to the viewport with at least 60px always visible.

### Changed
- `peerDependencies.phaser` widened to `>=3.60.0 <5.0.0` to cover both
  Phaser 3.60+ and Phaser 4.x.
- `instrumentDrawCalls`: in Phaser 4, no longer monkey-patches
  `gl.drawArrays / gl.drawElements` (the v4 docs explicitly warn against
  direct `gl` calls because they bypass the new `WebGLGlobalWrapper`).
  Falls back to `renderer.drawCount` when present, then to the new
  `renderer.renderNodes.setDebug(true)` debug stack for node counts.
  Phaser 3 path is unchanged.
- Overlay default position changed from `right: 12px` to a left-anchored
  equivalent so the header stays draggable.

## [0.1.0]

### Added
- Initial public release.
- Global `PogPlugin` with `registerPog()` helper, hotkey toggle (backtick), and `?pog=1` URL flag.
- DOM overlay with five tabs: scenes, culling, entities, sprites, global.
- `SceneInspector` auto-collects fps, frameMs, spriteCount, zoom, GPU renderer, and (with `instrumentDrawCalls`) draw calls per frame.
- `CullingInspector` with stacked-bar visualization of visible vs processed entity counts and per-kind breakdown.
- `EntityInspector` for per-entity reconcile error, prediction error, and server vs predicted position.
- `SpriteInspector` for any Phaser GameObject with auto-detach on destroy.
- `MetricsRegistry` for free-form named series with last/min/max/mean/p95 stats.
- Sparkline rendering for all time-series.
- Session export to JSON for attaching to bug reports.
- Adapters: `attachColyseus`, `attachWebSocket`, `instrumentDrawCalls`.
- TypeScript-first with full type definitions.
