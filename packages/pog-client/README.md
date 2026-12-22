# POG-client

The browser half of POG, Performance Of Game. These pages call it POG for short.

A live performance overlay and session log for **Three.js** and **Phaser** games. Add a line, press `` ` `` (backtick), and
see frame time, draw calls, triangles, culling and network traffic as they change. Export the session as JSON for a bug report.

![Scenes tab on a Three.js game](./docs/images/three-scenes.png)

## Compatibility

| Engine | Tested on | Draw calls | Culling |
| --- | --- | --- | --- |
| Three.js `WebGLRenderer` | r150, r187 | per scene, shadows apart | automatic |
| Three.js `WebGPURenderer` | r187, on its WebGL 2 backend | per scene | you sample it |
| Phaser 4 | 4.3, WebGL and Canvas | per scene | you sample it |
| Phaser 3.60+ | 3.90, WebGL | per scene | you sample it |

The browser tests check POG's draw count against the calls that really reach WebGL. The WebGPU backend itself has not been
tested yet.

## Install

```sh
npm install performance-of-game@github:cx-mikem/pog-performance-of-game
```

It is not on npm yet. POG has no dependencies, and you need only the engine you use.

## Add it to your game

```ts
import { pog } from "performance-of-game/hook";

pog.renderer(renderer);   // Three.js: where you create the renderer
pog.game(game);           // or Phaser: where you create the game
pog.room(room);           // Colyseus, if you use it: after joining
```

Call them from anywhere, in any order. Every scene gets a row by itself; in Three.js, name yours (`scene.name = "World"`) to
tell them apart. Options go with the first `renderer` or `game` call: `pog.renderer(renderer, { title: "MY GAME", hotkey: "F9" })`.

In development, press `` ` `` or add `?pog_on=1` to the address. In a production build the calls are empty functions, and
players download none of POG. How that works, and what tools other than Vite and webpack need, is in
[Production](./docs/production.md).

`pog.ready((p) => ...)` gives you everything else, such as `p.track("ping", ms)`. It is never called in production.

![Scenes tab on a Phaser game](./docs/images/phaser-scenes.png)

You can also create POG yourself, with `registerThreePog(renderer)` or `registerPog(phaserConfig)`: see
[Getting started](./docs/getting-started.md). It is then in every build you put it in.

## Another engine, or none

```ts
import { Pog } from "performance-of-game";

const pog = new Pog({ title: "MY GAME" }).start();
pog.track("frameMs", dt, { unit: "ms", aggregate: "max" });
```

## What is in the overlay

| Tab | Shows |
| --- | --- |
| `scenes` | fps, mean and worst frame time, CPU render time, draw calls, triangles, object counts, GPU memory |
| `culling` | How much you draw against how much you process, by kind of object |
| `entities` | Networked entities: predicted against server position, reconcile error |
| `objects` | One Phaser GameObject or Three.js Object3D you follow: position, speed, visibility |
| `global` | Your own series, and what the network adapters record |
| `server` | The Colyseus server you are connected to, if it runs [POG-server](../pog-server) |

Click a row for its statistics and charts. Drag the header to move the window.

![Culling tab](./docs/images/three-culling.png)

## Network

`pog.room(room)`, or `attachColyseus(room, pog)` with a `Pog` of your own, records the traffic of a Colyseus room. It also fills the **server** tab when the server runs [POG-server](../pog-server).

There is an adapter for a raw `WebSocket` too, and `pog.recordMessage()` for anything else.

## Documentation

[Getting started](./docs/getting-started.md) · [Options](./docs/options.md) · [Inspectors](./docs/inspectors.md) ·
[Adapters](./docs/adapters.md) · [Session export](./docs/session-export.md) · [Production](./docs/production.md) ·
[Architecture](./docs/architecture.md) · [FAQ](./docs/faq.md) · [Changelog](../../CHANGELOG.md)

Coming from `phaser-pog` 0.2? See [moving to 0.3](../../CHANGELOG.md#moving-from-phaser-pog-02).

## License

MIT
