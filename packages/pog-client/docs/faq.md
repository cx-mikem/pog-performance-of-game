# FAQ

## The overlay does not open

- Click the game first: the key is ignored while a text field has focus.
- Try `?pog_on=1` in the address.
- With the hook, POG is only in development builds. See [Production](./production.md).
- If `` ` `` is hard to type on your keyboard, set another [`hotkey`](./options.md).

## Three.js: a scene is missing, or is called "scene #2"

A row appears the first time its scene is rendered. Unnamed scenes are called `scene`, `scene #2` and so on: set
`scene.name`.

## Three.js: `drawCalls` is higher than `renderer.info.render.calls`

POG adds up the whole frame. By default Three.js resets its counter at each `render()`, so it shows only the last pass.

## Three.js: 0% culled, but most of the world is off screen

Three.js culls whole objects. One `InstancedMesh` or merged mesh that covers the map is always partly in view. Split it into
chunks.

## Phaser: a scene shows 0 draw calls

Phaser 3 joined its objects with another scene's in one draw call. See [Scenes](./inspectors.md#phaser).

## Does it measure GPU time?

No. `renderMs` is CPU time. See "Reading it" in [Scenes](./inspectors.md#threejs) for how to tell the two apart.

## Can I reset the numbers?

Call `pog.destroy()` and register again.

## Does it watch my server?

No, that is [POG-server](../../pog-server), which is planned.
