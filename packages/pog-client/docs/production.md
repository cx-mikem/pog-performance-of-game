# Production

POG is a development tool. Usually you want it out of the build your players get.

## The hook leaves it out for you

`performance-of-game/hook` is the real thing only when your bundler says it is building for development. Otherwise it is a
file of empty functions. If something is set up wrong you get the empty one, so the mistake shows as "POG does not open", never
as POG in front of your players.

| Tool | In development | In production |
| --- | --- | --- |
| Vite | nothing to set | nothing left in the bundle |
| webpack | nothing to set (`mode: "development"`) | about 150 characters of empty calls |
| esbuild | `--conditions=development` | about 150 characters of empty calls |

These are what `npm run test:builds` checks on Vite 7, webpack 5 and esbuild 0.25. Other tools work if they support the
`development` condition of package `exports`; look for POG in the built files before you trust it.

## Profile an optimised build

Point the hook at the real one, and keep that build off your public site:

```ts
// vite.config.ts
export default defineConfig({
  resolve: { alias: process.env.POG_ON === "1" ? { "performance-of-game/hook": "performance-of-game/hook/on" } : {} },
});
```

```sh
POG_ON=1 npm run build
```

## Without the hook

Put your own import behind a build-time condition, and the bundler drops it from the production build:

```ts
if (import.meta.env.DEV) {
  const { registerThreePog } = await import("performance-of-game/three");
  registerThreePog(renderer);
}
```

## The server

`monitorColyseus(Room)` without `allow` does nothing at all when `NODE_ENV` is `"production"`. See
[POG-server](../../pog-server).

## What it does while it runs

With the overlay **closed**:

- Three.js: a wrapper on `render()`, a few additions per draw call, and a walk of each scene every `sceneSampleMs`.
- Phaser: a few event listeners per scene, and one addition per draw call.
- Every `bucketMs`, one number is written per series.

With the overlay **open**, it also redraws the selected tab five times a second. Close it, or use the export, when you
compare small differences.

## Take it out while the game runs

```ts
pog.destroy();                          // Three.js, or your own Pog
```

```ts
pog.destroy();                          // Phaser: do this first,
game.plugins.removeGlobalPlugin("POG"); // because Phaser does not call destroy() here
```

`destroy()` puts back everything POG wrapped. If other code has wrapped the same method since, POG's wrapper stays and only
passes calls through.
