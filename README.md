# POG: Performance Of Game

Performance tools for multiplayer browser games. Two products, one for each half of the game.

| | What it watches | Works with | Status |
| --- | --- | --- | --- |
| **[POG-client](./packages/pog-client)** | The **client**: frame time, draw calls, triangles, culling, GPU memory, entities, network traffic | Three.js, Phaser 3.60+ and Phaser 4 | 0.3.0 |
| **[POG-server](./packages/pog-server)** | The **server**: a monitor for Colyseus | Colyseus | Planned, not built |

![POG-client on a Three.js game](./packages/pog-client/docs/images/three-scenes.png)

## Install POG-client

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

Press `` ` `` (backtick) in the game. The rest is in [POG-client's README](./packages/pog-client).

## Feedback

Bugs, questions and requests are welcome in [Issues](https://github.com/cx-mikem/pog-performance-of-game/issues). For a
performance problem, attach the JSON from the overlay's **export** button.

## Working on it

```sh
npm install           # also builds
npm test              # unit tests
npm run test:browser  # the real engines in Chromium, needs Playwright (see packages/pog-client/test/browser/run.mjs)
npm run typecheck
```

## License

MIT
