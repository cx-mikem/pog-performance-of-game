# Session export

The **export** button downloads what POG holds as JSON. From code:

```ts
pog.downloadSession("slow-boss-fight.json");
const session = pog.exportSession(); // the object, to send somewhere yourself
```

`stringifySession(session)` turns that object into the same JSON as the button, and copes with payloads that cannot be
serialised.

## Format

```ts
interface SessionExport {
  startedAt: number;   // Date.now() when POG started
  durationMs: number;
  series: Record<string, Sample[]>;        // the global tab
  events: NetEvent[];                      // pog.markEvent()
  messages: MessageRecord[];
  entities: Array<{ id; meta; events; series }>;
  drawn: Array<{ scene; name; kind; facts; series }>;  // the objects tab, as last seen
  scenes: Array<{ key; meta; series }>;    // meta: renderer, GPU, resolution, engine
  culling: Array<{ sceneKey; series; byKind }>;
  server: { series; last } | null;         // from POG-server; last: its newest snapshot
}
```

A `Sample` is `{ t, v }`. `t` is in `performance.now()` time: ms since the page opened.

## How far back it goes

| | Kept |
| --- | --- |
| Each series | the last 600 samples: one minute at the default `bucketMs` of 100 |
| Messages | the last 1024 (`messageBufferSize`) |
| Events | the last 512 (`eventBufferSize`), and 256 per entity |

So export soon after the slowdown, or raise `bucketMs` for a longer view. Entities you have unregistered are not in it.

## Before you share one

It holds the player's GPU name, entity ids and `meta`, and any message payloads you logged. Check it before you post it.
