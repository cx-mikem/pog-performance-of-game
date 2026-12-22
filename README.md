# POG: Performance Of Game

Performance tools for multiplayer browser games. Two products, one for each half of the game.

| | What it watches | Works with | Version |
| --- | --- | --- | --- |
| **[POG-client](./packages/pog-client)** | The **client**: frame time, draw calls, triangles, culling, GPU memory, entities, network traffic | Three.js, Phaser 3.60+ and Phaser 4 | 0.3.0 |
| **[POG-server](./packages/pog-server)** | The **server**: tick time and what it is spent on, messages by type, event loop, memory | Colyseus 0.16, 0.17 and 0.18 | 0.3.0 |

![POG-client on a Three.js game](./packages/pog-client/docs/images/three-scenes.png)

Both are shown in one window inside your game, so you can tell at once whether a slow moment is the client or the server.

![The server tab](./packages/pog-server/docs/server-ok.png)

## Install

```sh
npm install performance-of-game@github:cx-mikem/pog-performance-of-game
```

Hand POG what your game creates, where it creates it. The files do not need to know about each other, and the order does not
matter.

```ts
import { pog } from "performance-of-game/hook";

pog.renderer(renderer);   // Three.js: where you create the renderer
pog.game(game);           // or Phaser: where you create the game
pog.room(room);           // Colyseus, if you use it: after joining
```

For the server tab, one line on the server, before it listens:

```ts
import { Room } from "colyseus";
import { monitorColyseus } from "performance-of-game/server";

monitorColyseus(Room);
```

**In development** (`npm run dev`), press `` ` `` (backtick) in the game, or add `?pog_on=1` to the address.
**In a production build** those calls are empty functions and players download none of POG. Vite and webpack need no setup for
this; [other tools need one setting](./packages/pog-client/docs/production.md).

More in [POG-client's README](./packages/pog-client) and [POG-server's README](./packages/pog-server), including who may see
the server's numbers in production.

## Feedback

Bugs, questions and requests are welcome in [Issues](https://github.com/cx-mikem/pog-performance-of-game/issues). For a
performance problem, attach the JSON from the overlay's **export** button.

## Working on it

```sh
npm install           # also builds
npm test              # unit tests
npm run test:browser  # the real engines in Chromium, needs Playwright (see packages/pog-client/test/browser/run.mjs)
npm run test:builds   # Vite, webpack and esbuild: no POG in a production build
npm run test:colyseus # real Colyseus servers; installs them on the first run
npm run typecheck
```

## License

MIT
