# Options

## All engines

Pass these to `registerThreePog(renderer, options)`, `registerPog(config, options)` or `new Pog(options)`.

| Option | Default | What it does |
| --- | --- | --- |
| `title` | `"POG"` | Header text |
| `hotkey` | `` "`" `` | The `KeyboardEvent.key` that toggles the overlay, such as `"F9"` |
| `urlFlag` | `"pog_on"` | `?pog_on=1` opens the overlay, and the browser tab remembers it until `?pog_on=0`. `false` turns this off |
| `startVisible` | `false` | Open at start |
| `bucketMs` | `100` | Width of one sample. A series keeps 600 samples: one minute at 100 ms, five at 500 ms |
| `messageBufferSize` | `1024` | Network messages kept |
| `eventBufferSize` | `512` | Events kept |
| `defaultTab` | `"scenes"` | `"scenes"`, `"culling"`, `"entities"`, `"objects"`, `"global"` or `"server"` |

## Three.js

For `registerThreePog` and `attachThree`.

| Option | Default | What it does |
| --- | --- | --- |
| `label` | `"renderer"` | Row name of the renderer. Set it when you attach several |
| `sceneName` | `scene.name`, or `"scene"` | `(scene) => string` to name rows your own way |
| `sceneSampleMs` | `250` | How often each scene is walked to count objects and culling. The walk visits every node, so raise it for a very large scene. `0` turns it off |
| `frameLoop` | `"auto"` | `"manual"` waits for `tracker.endFrame()`. It needs `attachThree`, which returns the tracker |

## Phaser

For `registerPog`, or the plugin entry's `data`.

| Option | Default | What it does |
| --- | --- | --- |
| `autoAttachScenes` | `true` | Track every scene as it starts. If `false`, call `pog.scenes.attach(scene)` |
| `drawCalls` | `true` | Count draw calls. On WebGL this wraps the context's draw functions |
