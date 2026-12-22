# Performance tools for browser games

Two products, one for each half of a multiplayer game.

| | What it watches | Works with | Status |
| --- | --- | --- | --- |
| **[POG](./packages/pog)**, Performance Of Game | The **client**: frame time, draw calls, triangles, culling, GPU memory, entities, network traffic | Three.js, Phaser 3.60+ and Phaser 4 | 0.3.0 |
| **[POS](./packages/pos)**, Performance Of Server | The **server**: a monitor for Colyseus | Colyseus | Planned, not built |

![POG on a Three.js game](./packages/pog/docs/images/three-scenes.png)

## Install POG

```sh
npm install performance-of-game@github:cx-mikem/pog-performance-of-game
```

```ts
import { registerThreePog } from "performance-of-game/three";
registerThreePog(renderer);
```

```ts
import { registerPog } from "performance-of-game/phaser";
new Phaser.Game(registerPog(config));
```

Press `` ` `` (backtick) in the game. The rest is in [POG's README](./packages/pog).

## Feedback

Bugs, questions and requests are welcome in [Issues](https://github.com/cx-mikem/pog-performance-of-game/issues). For a
performance problem, attach the JSON from the overlay's **export** button.

## Working on it

```sh
npm install           # also builds
npm test              # unit tests
npm run test:browser  # the real engines in Chromium, needs Playwright (see packages/pog/test/browser/run.mjs)
npm run typecheck
```

## License

MIT
