# Architecture

```
src/
├── index.ts, three.ts, phaser.ts   the entry points for creating POG yourself
├── hook.ts, hook-off.ts            `performance-of-game/hook` in development, and in every other build
├── core/        Pog (lifecycle, recording, export), series, ring buffers, frame statistics
├── inspectors/  scenes, culling, entities, objects, server: stores with no engine in them
├── overlay/     the window: DOM and canvas, no framework
├── adapters/    Colyseus (and asking POG-server for its numbers), WebSocket
├── three/       feeds scenes and culling from a renderer
└── phaser/      feeds scenes from a game, running or not, and the global plugin
```

`core`, `inspectors`, `overlay` and `adapters` never import an engine. `three/` does not import `three` either: it uses a
few properties described in `three/types.ts`, so one build works across releases and both renderers.

## Data flow

The game or an integration calls `record()` on a series, which adds numbers and allocates nothing. Every `bucketMs`
the flush loop closes the bucket and writes one sample to a ring of 600. The overlay and the export only read those rings.

## How Three.js is measured

- **Per scene:** `renderer.render` is wrapped, which says what is being rendered and for how long.
- **Draw calls:** `renderer.info.update` is wrapped. Three.js calls it for each draw, so the count is right whoever resets
  `renderer.info`, and for any number of passes.
- **Shadows:** `renderer.shadowMap.render` is wrapped, and draws inside it are counted apart.
- **Culling:** the renderer's own render list (what passed the frustum test) is compared with the scene graph.
- **Frames:** one browser animation frame in which something was rendered.

POG does not keep a reference to your scenes, so an old level can be freed.

## How Phaser is measured

- **Scenes:** each scene's own events (`preupdate`, `postupdate`, `prerender`, `render`).
- **Draw calls:** the WebGL context's four draw functions are wrapped and pass straight through. The Canvas renderer has a
  counter of its own.

## The server tab

POG-server sends one snapshot a second as the room message `pog:server`. Its shape is in `packages/pog-server/src/protocol.ts`,
which both packages import. `ServerInspector` keeps the snapshots and decides the verdict.

## Adding an engine

Create rows with `pog.scenes.add(new TrackedScene(key))`, record frames and draws on them, call `pog.culling.sample()` if
the engine knows what it culled, and register the clean-up with `pog.onDestroy()`. `three/attachThree.ts` is the example.

## Tests

- `npm run test:builds`: Vite, webpack and esbuild leave no POG in a production build, and the hook works in Vite's dev server.
- `npm test`: the core and the overlay, in jsdom.
- `npm run test:browser`: the real engines in Chromium. Draw calls are compared with a separate count taken at the WebGL
  prototypes.
