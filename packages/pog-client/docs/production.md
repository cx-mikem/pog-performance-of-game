# Production

POG is a development tool. Usually you want it out of the build your players get.

## Leave it out

Load it with a dynamic import behind a build-time condition. A bundler then drops it from the production build.

```ts
// Three.js
if (import.meta.env.DEV) {
  const { registerThreePog } = await import("performance-of-game/three");
  registerThreePog(renderer);
}
```

```ts
// Phaser
let config: Phaser.Types.Core.GameConfig = { type: Phaser.AUTO, scene: [World] };
if (import.meta.env.DEV) {
  const { registerPog } = await import("performance-of-game/phaser");
  config = registerPog(config);
}
new Phaser.Game(config);
```

## Or load it only when asked

This costs players nothing, and lets you profile the real build with `?pog=1`:

```ts
if (new URLSearchParams(location.search).has("pog")) {
  const { registerThreePog } = await import("performance-of-game/three");
  registerThreePog(renderer);
}
```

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
