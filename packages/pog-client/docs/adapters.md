# Network adapters

Each adapter returns a function that undoes it. They work with any engine.

## Colyseus

```ts
import { attachColyseus } from "performance-of-game";

const detach = attachColyseus(room, pog);
```

- Messages you send, counted by type: `msg/<type>/out`.
- Bytes in and out, read from the room's WebSocket: `bytesIn`, `bytesOut`. These are the real sizes on the wire, state
  patches included.
- A `colyseus:leave` event with the close code.

Messages you **receive** are not split by type: Colyseus has no hook that sees them all. Count the ones you care about in
their handlers:

```ts
room.onMessage("hit", (msg) => {
  pog.countMessage("in", "hit");
  // ...
});
```

After a reconnect the room can have a new socket. Call `detach()` and attach again to keep counting bytes; the server tab
carries on by itself.

- The **server** tab, if the server runs [POG-server](../../pog-server). POG asks for the numbers only while the overlay is
  open. Asking is safe on a server without POG-server: it is a ping, not a message the room could reject.

## WebSocket

```ts
import { attachWebSocket } from "performance-of-game";

const detach = attachWebSocket(ws, pog, {
  channelOf: (data) => (typeof data === "string" ? JSON.parse(data).type : "binary"),
});
```

Logs every message in both directions, with its payload, and marks `ws:open`, `ws:close` and `ws:error`. Without
`channelOf`, everything is in one channel, `ws`.

## Anything else

```ts
pog.recordMessage("in", "snapshot", bytes, payload); // logged, sized and counted
pog.countMessage("out", "input");                    // counted only
pog.trackBytes("in", bytes);                         // sized only
pog.track("rtt", rttMs, { unit: "ms" });
```

Payloads you pass are kept (the last 1024) and are written to the export. Leave them out if they hold anything private.
