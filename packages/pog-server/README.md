# POG-server

The server half of POG, Performance Of Game: a live monitor for [Colyseus](https://colyseus.io), shown inside your game. The
**server** tab of [POG-client](../pog-client) says whether the server is keeping up, and if not, what is holding it up.

![The server tab, with one part of the room taking too long](./docs/server-overload.png)

## Set it up

On the server, once, before it listens:

```ts
import { Room } from "colyseus";
import { monitorColyseus } from "performance-of-game/server";

monitorColyseus(Room, {
  allow: (client, room) => client.auth?.isDeveloper === true,
});
```

In the game, after joining a room:

```ts
import { pog } from "performance-of-game/hook";

pog.room(room);
```

Open the overlay and pick **server**. Install both sides from the same version of POG:

```sh
npm install performance-of-game@github:cx-mikem/pog-performance-of-game
```

## Who can see it

`allow` decides, for each client. Without it, everyone can see the numbers during development, and in production, when
`NODE_ENV` is `"production"`, POG-server does not even start. A client you let in sees the names, ids and load of every room in the process, and the names of
your message types and `measure()` parts. It never sees the content of a message.

## Name the parts of your tick

POG times the tick, every `clock` timer, every message handler and the state patch by itself. To split your own step further:

```ts
import { measure } from "performance-of-game/server";

this.setSimulationInterval((dt) => {
  measure("creatures", () => this.creatures.update(dt));
  measure("combat", () => this.combat.update(dt));
});
```

Give your timers a named function (`function regen() {}`) and the name is shown; others appear as "every 500 ms".

## Reading the tab

| | |
| --- | --- |
| **tick** | Mean and worst time of one tick, against the interval you gave your loop. It includes the room's `clock` timers |
| **process busy** | Share of the time Node's event loop was running code. At 100% every room in the process is late |
| **longest stall** | The longest the whole process was held up in the last second, and time spent in garbage collection |
| **sent** | Bytes to all clients of the room, before the WebSocket's own framing and compression |
| **Where this room's time goes** | Parts that do not overlap. `simulation` is your step without the parts named inside it |
| **Sent / Received** | By message type. Names in brackets are Colyseus' own, such as `(state patch)` |
| **Rooms in this process** | When it is not your room that is slow, it is one of these |

The line above the tabs shows the client's frame and the server's tick next to each other, on every tab.

## Without changing the server's code

```sh
NODE_OPTIONS="--import performance-of-game/server/register" npm start
```

This needs Node 20.6 or newer. Use a full path to `packages/pog-server/dist/register.js` when POG is not installed in the
game. `allow` cannot be set this way, so it does nothing in production.

## What it costs

With nobody watching, the hooks only pass calls through: the difference was too small to measure. While a developer watches,
a room of 1000 clients with 60,000 messages a second spent about 17 ms more per second, which is 1.7% of one core. It stops
12 seconds after the last developer closes the overlay.

## Limits

- One process. Rooms on your other processes are not listed.
- Synchronous time only: an `async` handler is timed up to its first `await`.
- Messages over WebTransport's unreliable channel are not counted.
- It wraps methods of `Room` that Colyseus considers private. Tested on 0.16, 0.17 and 0.18; a version without them gets a
  clear error at start.

## How it is tested

`npm run test:colyseus` starts real servers of all three versions with their own SDK as the client. The game in the test
times itself, and POG's numbers must agree with it. Bytes are compared with what the clients' sockets received.
