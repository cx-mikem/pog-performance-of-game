# Inspectors

Each tab of the overlay is backed by an object on `Pog`. With the hook, get it from `pog.ready((p) => ...)`; the examples
below call it `pog`.

| Tab | On `pog.` | Filled by |
| --- | --- | --- |
| `scenes` | `scenes` | POG, for both engines |
| `culling` | `culling` | POG for `WebGLRenderer`; you for the rest |
| `entities` | `entities` | One line of yours: `entities.from(list, read)` |
| `objects` | `objects` | POG, for both engines, and any object you choose to follow |
| `global` | `globals` | You, and the network adapters |
| `server` | `server` | `attachColyseus`, from [POG-server](../../pog-server) |

A series groups its readings into buckets of `bucketMs`. How it does so matters when you read it: counts keep the **highest**
frame of the bucket, times keep the **mean**.

## Scenes

### Three.js

One row for the renderer:

| Series | Meaning |
| --- | --- |
| `fps`, `frameMs` | Frame rate, and mean time between frames |
| `frameMsWorst` | Longest single frame. Look here for hitches |
| `renderMs` | CPU time inside `renderer.render()`. This is not GPU time |
| `drawCalls`, `triangles`, `points`, `lines` | Everything drawn in a frame, over all passes, shadows included |
| `shadowDrawCalls`, `shadowTriangles` | The part of those that is shadow maps (`WebGLRenderer` only) |
| `renderCalls` | Number of `render()` calls in the frame |
| `geometries`, `textures`, `programs` | Held on the GPU now. A line that only climbs is a leak: something is not disposed |
| `gpuMemory` | Megabytes, where Three.js reports it (`WebGPURenderer`) |

Then one row per scene, with its own `drawCalls`, `shadowDrawCalls`, `triangles` and `renderMs`, plus:

- `objects`: every node in the scene graph.
- `instances`: copies drawn by its `InstancedMesh`es.

Anything rendered that is not a `Scene`, such as a post-processing quad, is in the row `passes`. When one scene is rendered
inside another (a mirror), each is billed only for its own work.

Your totals can differ from `renderer.info.render`: by default Three.js resets that at every `render()`, so with several
passes it holds only the last one. POG adds them all up.

**Reading it.** `frameMs` high and `renderMs` high: too many draw calls or objects. `frameMs` high and `renderMs` low: either
your own game code, or the GPU (try a smaller canvas; if it gets faster, it is the GPU).

### Phaser

One row per scene:

| Series | Meaning |
| --- | --- |
| `fps`, `frameMs`, `frameMsWorst` | From the raw frame delta, not the smoothed one Phaser gives `update()` |
| `updateMs`, `renderMs` | CPU time in the scene's update and in its rendering |
| `drawCalls` | Draws sent while this scene was rendering |
| `objects` | Display list size, containers included |
| `zoom` | Main camera |

Phaser 3 can put two scenes into one draw call. That call is counted for the scene that was rendering when it was sent, so
one scene can show 0. The sum over the scenes is always right.

A scene that has stopped is dimmed. It keeps its data, and carries on if it starts again.

### Your own series on a scene

```ts
pog.scenes.get("World")?.recordCustom("enemies", enemyCount, "ent");
```

## Culling

How much do you draw, against how much do you process?

With `WebGLRenderer` this is automatic: `processed` is everything the scene could draw, `visible` is what passed the
frustum test. The kinds are `mesh`, `instanced`, `batched`, `skinned`, `sprite`, `line` and `points`. A mesh with several
materials counts once per material group, as it is drawn. An object your own code has already hidden (`visible = false`)
counts in neither.

For your own culling, in any engine:

```ts
pog.culling.sample("World", {
  visible: visibleEntities.length,
  processed: allEntities.length,
  byKind: {
    creep: { visible: visibleCreeps, processed: allCreeps },
  },
});
```

A low rate on a large scene means the culling saves little. One huge `InstancedMesh` is the usual case: it is either drawn
whole or not at all.

## Entities

How far is each player and creature drawn from where the server says it is? Point POG at the list your game already keeps:

```ts
pog.entities.from(
  () => players.values(),
  (e) => ({ id: e.id, kind: "player", x: e.serverX, y: e.serverY, shownX: e.sprite.x, shownY: e.sprite.y }),
);
```

POG reads it ten times a second while the overlay is open, and not at all while it is closed. Rows come and go with the list.
Return `null` for what should not be followed, such as things that never move: POG follows the first 200. Leave out `shownX`
and `shownY`, and the row shows the speed instead. Add `label` to show a name instead of the id.

| Series | Meaning |
| --- | --- |
| `predictionError` | Distance between the server's position and the one shown. A little is normal: smoothing shows others slightly in the past |
| `speed` | How fast the server's position moves |

Positions have two axes. In a 3D game pass the two that span the ground, usually `x` and `z`. Distances are labelled `px`; add
`unit: "m"` for another unit.

To record single events and bytes of an entity, or to feed it at your own pace, register it yourself:

```ts
const e = pog.entities.register("player-42", { kind: "player" });

e.recordServerPosition(x, y);     // also gives `speed`
e.recordPredictedPosition(x, y);  // also gives `predictionError`
e.recordReconcile(error);
e.recordBytes("in", 248);
e.recordEvent("hit", { damage: 12 });

pog.entities.unregister("player-42");
```

## Objects

What your scenes draw, most expensive first, looked up once a second while the overlay is open.

**Three.js:** triangles, copies, meshes and draw calls, for everything of the same name together. The name is the mesh's own,
or that of the group it is in, or its geometry's or material's. Give your meshes names (`mesh.name = "trees"`), or you see
`unnamed BufferGeometry`. Shadow maps are not counted. With `WebGLRenderer` this is what is in view; `WebGPURenderer` does not
tell, so there it is everything the scene could draw.

**Phaser:** how many are visible, by type and texture.

To follow one object, attach it. It then stays at the top of the list:

```ts
pog.objects.attach(boss, { label: "boss" });
```

Takes a Phaser GameObject or a Three.js Object3D. It records `speed` in units per second and `visible`, using the world
position in Three.js. It stops by itself when a GameObject is destroyed or an Object3D is removed from its parent.

## Global series and events

```ts
pog.track("rtt", rttMs, { unit: "ms" });
pog.track("spawned", 1, { unit: "/s", aggregate: "rate" });
pog.markEvent("wave-start", { wave: 3 });
```

| `aggregate` | One bucket becomes |
| --- | --- |
| `"last"` (default) | the last reading |
| `"mean"` | the average |
| `"max"` | the highest |
| `"sum"` | the total |
| `"rate"` | the total per second |

On a hot path, keep the options object in a constant so the call allocates nothing.
