# Getting started

## Install

POG is not on npm yet. Install it from GitHub:

```sh
npm install performance-of-game@github:cx-mikem/pog-performance-of-game
```

It builds during the install, so the first one takes a little longer. You can also copy `packages/pog-client/src` into your
project: it is plain TypeScript with no dependencies.

There are three entry points. Import from the one for your engine; it includes everything in the core.

| Import | For |
| --- | --- |
| `performance-of-game/three` | Three.js r150 or later |
| `performance-of-game/phaser` | Phaser 3.60 or later, Phaser 4 |
| `performance-of-game` | The core alone: another engine, or your own renderer |

## Three.js

```ts
import * as THREE from "three";
import { registerThreePog } from "performance-of-game/three";

const renderer = new THREE.WebGLRenderer();
const pog = registerThreePog(renderer, { title: "MY GAME" });
```

Call it once, any time after the renderer exists. With `WebGPURenderer`, call it after `await renderer.init()`.

Several renderers in one overlay:

```ts
import { attachThree, Pog } from "performance-of-game/three";

const pog = new Pog().start();
attachThree(pog, worldRenderer, { label: "world" });
attachThree(pog, minimapRenderer, { label: "minimap" });
```

In WebXR the browser's normal animation frames stop, so close each frame yourself:

```ts
const tracker = attachThree(pog, renderer, { frameLoop: "manual" });
renderer.setAnimationLoop(() => {
  renderer.render(scene, camera);
  tracker.endFrame();
});
```

## Phaser

```ts
import Phaser from "phaser";
import { registerPog } from "performance-of-game/phaser";

new Phaser.Game(registerPog({ type: Phaser.AUTO, scene: [Boot, World] }, { title: "MY GAME" }));
```

The same thing by hand:

```ts
import { PogPlugin } from "performance-of-game/phaser";

new Phaser.Game({
  plugins: { global: [{ key: "POG", plugin: PogPlugin, start: true, mapping: "pog", data: { title: "MY GAME" } }] },
});
```

`mapping: "pog"` gives every scene `this.pog`. Elsewhere, use `game.plugins.get("POG") as PogPlugin`.

## Open the overlay

| Action | Default |
| --- | --- |
| Toggle | `` ` `` (backtick) |
| Start open | add `?pog=1` to the page address |
| From code | `pog.show()`, `pog.hide()`, `pog.toggle()` |

The key is ignored while the player types in a text field.
