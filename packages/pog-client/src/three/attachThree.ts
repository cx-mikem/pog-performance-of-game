import { FrameStats } from "../core/FrameStats";
import { gpuName } from "../core/gpuName";
import { patchMethod } from "../core/patch";
import { Pog, type PogOptions } from "../core/Pog";
import { TrackedScene } from "../inspectors/SceneInspector";
import { drawnGroups } from "./drawnGroups";
import { SceneCensus } from "./sceneCensus";
import type { ThreeCameraLike, ThreeInfoLike, ThreeObjectLike, ThreeRendererLike, ThreeRenderListLike } from "./types";

export interface ThreePogOptions {
  /** Row name of the renderer itself. Set it when you attach more than one renderer. */
  label?: string;
  /** Row name of a scene. Default: `scene.name`, or "scene". */
  sceneName?: (scene: any) => string | undefined;
  /**
   * How often each scene is walked for object counts and culling, in ms. The
   * walk visits every node, so raise it for a very large scene. 0 turns it off.
   */
  sceneSampleMs?: number;
  /**
   * `"auto"` takes one browser animation frame as one game frame. `"manual"`
   * waits for `tracker.endFrame()`: use it in WebXR, where the browser's own
   * animation frames stop, or when you step frames yourself.
   */
  frameLoop?: "auto" | "manual";
}

export interface ThreeTracker {
  /** Close a frame. Only for `frameLoop: "manual"`. */
  endFrame(now?: number): void;
  detach(): void;
}

/** How often what a scene draws is listed, while the overlay is open. */
const DRAWN_SAMPLE_MS = 1000;
/** Row for anything rendered that is not a Scene: post-processing quads, single meshes. */
const PASSES_KEY = "passes";
/** A scene unseen for this long gives its name to a new scene of the same name (a level reload). */
const NAME_REUSE_MS = 1000;
/** This many animation frames with no render is an idle app, not one long frame. */
const IDLE_TICKS = 30;

class ThreeSceneRow extends TrackedScene {
  readonly census = new SceneCensus();
  /** This frame's cost, added up over every render() of the scene. */
  calls = 0;
  shadowCalls = 0;
  triangles = 0;
  ms = 0;
  rendered = false;
  lastRender = 0;
  lastCensus = -Infinity;
  lastDrawn = -Infinity;
}

class Tracker implements ThreeTracker {
  private readonly info: ThreeInfoLike;
  private readonly total: TrackedScene;
  private readonly frameStats: FrameStats;
  private readonly rowOf = new WeakMap<object, ThreeSceneRow>();
  private readonly rows: ThreeSceneRow[] = [];
  private readonly undo: Array<() => void> = [];
  private readonly label: string;
  private readonly sceneSampleMs: number;

  /** The scene being rendered now, and how many render() calls deep we are. */
  private current: ThreeSceneRow | null = null;
  private depth = 0;
  private nestedMs = 0;
  private inShadow = false;

  /** This frame, over all scenes. */
  private renders = 0;
  private calls = 0;
  private shadowCalls = 0;
  private triangles = 0;
  private shadowTriangles = 0;
  private points = 0;
  private lines = 0;
  private cpuMs = 0;

  private lastFrame = -1;
  private idleTicks = 0;
  private lastMemory = -Infinity;

  constructor(
    private readonly pog: Pog,
    private readonly renderer: ThreeRendererLike,
    private readonly opts: ThreePogOptions,
  ) {
    this.info = renderer.info;
    this.label = opts.label ?? "renderer";
    this.sceneSampleMs = opts.sceneSampleMs ?? 250;
    this.total = pog.scenes.add(new TrackedScene(this.freeKey(this.label)));
    this.frameStats = new FrameStats(this.total.metrics);
    this.hookRender();
    this.hookInfo();
    this.hookShadows();
    if (opts.frameLoop !== "manual") this.startFrameLoop();
  }

  detach(): void {
    for (const fn of this.undo.splice(0)) fn();
    this.total.active = false;
    for (const row of this.rows) row.active = false;
  }

  endFrame(now = performance.now()): void {
    if (this.renders === 0) {
      this.idleTicks++;
      return;
    }
    if (this.lastFrame >= 0 && this.idleTicks < IDLE_TICKS) this.frameStats.frame(now - this.lastFrame);
    this.lastFrame = now;
    this.idleTicks = 0;

    const m = this.total.metrics;
    this.total.recordDrawCalls(this.calls);
    m.record("triangles", this.triangles, "tri", "max");
    if (this.shadowCalls > 0 || m.get("shadowDrawCalls")) {
      m.record("shadowDrawCalls", this.shadowCalls, "calls", "max");
      m.record("shadowTriangles", this.shadowTriangles, "tri", "max");
    }
    if (this.points > 0 || m.get("points")) m.record("points", this.points, "pts", "max");
    if (this.lines > 0 || m.get("lines")) m.record("lines", this.lines, "lines", "max");
    m.record("renderCalls", this.renders, "render()", "max");
    m.record("renderMs", this.cpuMs, "ms", "mean");
    if (now - this.lastMemory >= 250) {
      this.lastMemory = now;
      this.recordMemory();
    }

    for (const row of this.rows) {
      if (!row.rendered) continue;
      row.recordDrawCalls(row.calls);
      row.metrics.record("triangles", row.triangles, "tri", "max");
      if (row.shadowCalls > 0 || row.metrics.get("shadowDrawCalls")) {
        row.metrics.record("shadowDrawCalls", row.shadowCalls, "calls", "max");
      }
      row.metrics.record("renderMs", row.ms, "ms", "mean");
      row.calls = row.shadowCalls = row.triangles = row.ms = 0;
      row.rendered = false;
    }
    this.renders = this.calls = this.shadowCalls = this.triangles = this.shadowTriangles = 0;
    this.points = this.lines = this.cpuMs = 0;
  }

  // ── hooks ─────────────────────────────────────────────────────────────────

  private hookRender(): void {
    const { renderer } = this;
    this.undo.push(patchMethod(renderer, "render", (render, isActive) => (scene: ThreeObjectLike, camera: ThreeCameraLike) => {
      if (!isActive()) return render.call(renderer, scene, camera);
      const row = this.rowFor(scene);
      const outer = this.current, outerNestedMs = this.nestedMs, outerShadow = this.inShadow;
      this.current = row;
      this.nestedMs = 0;
      this.inShadow = false;
      this.depth++;
      const start = performance.now();
      try {
        return render.call(renderer, scene, camera);
      } finally {
        const end = performance.now(), elapsed = end - start;
        this.depth--;
        this.current = outer;
        this.inShadow = outerShadow;
        // A render() inside a render() (a mirror) is billed to its own scene, not to both.
        row.ms += elapsed - this.nestedMs;
        this.nestedMs = outerNestedMs + elapsed;
        if (this.depth === 0) this.cpuMs += elapsed;
        row.rendered = true;
        row.lastRender = end;
        this.renders++;
        this.census(row, scene, camera, end);
      }
    }));
  }

  /**
   * Three reports every draw to `info.update()`. Counting there, not by reading
   * `info.render` once a frame, is right whoever resets the counters and
   * however many passes a frame has: with three's default `autoReset`,
   * `info.render` holds only the last pass.
   */
  private hookInfo(): void {
    const { info } = this;
    this.undo.push(patchMethod(info, "update", (update, isActive) => (a, b, c) => {
      if (!isActive()) return update.call(info, a, b, c);
      const r = info.render;
      const triangles = r.triangles, points = r.points, lines = r.lines;
      update.call(info, a, b, c);
      const tri = r.triangles - triangles;
      this.calls++;
      this.triangles += tri;
      this.points += r.points - points;
      this.lines += r.lines - lines;
      if (this.inShadow) {
        this.shadowCalls++;
        this.shadowTriangles += tri;
      }
      const row = this.current;
      if (row) {
        row.calls++;
        row.triangles += tri;
        if (this.inShadow) row.shadowCalls++;
      }
    }));
  }

  /** WebGLRenderer draws its shadow maps in one call, so they can be told apart. WebGPURenderer does not. */
  private hookShadows(): void {
    const { shadowMap } = this.renderer;
    if (typeof shadowMap?.render !== "function") return;
    this.undo.push(patchMethod(shadowMap as { render: (...a: any[]) => void }, "render", (render) => (a, b, c) => {
      this.inShadow = true;
      try {
        render.call(shadowMap, a, b, c);
      } finally {
        this.inShadow = false;
      }
    }));
  }

  private startFrameLoop(): void {
    let id = 0;
    const tick = (now: number): void => {
      id = requestAnimationFrame(tick);
      this.endFrame(now);
    };
    id = requestAnimationFrame(tick);
    // A hidden tab gets no animation frames: the gap is not a frame.
    const onVisibility = (): void => { this.lastFrame = -1; };
    document.addEventListener("visibilitychange", onVisibility);
    this.undo.push(() => {
      cancelAnimationFrame(id);
      document.removeEventListener("visibilitychange", onVisibility);
    });
  }

  // ── scenes ────────────────────────────────────────────────────────────────

  /** Rows never hold the scene itself, so tracking cannot keep an old level in memory. */
  private rowFor(scene: ThreeObjectLike): ThreeSceneRow {
    let row = this.rowOf.get(scene);
    if (row) return row;
    const name = this.opts.sceneName?.(scene) || (scene.isScene ? scene.name || "scene" : PASSES_KEY);
    row = this.rows.find((r) => r.key === name || r.key.startsWith(`${name} #`)
      ? !scene.isScene || performance.now() - r.lastRender > NAME_REUSE_MS
      : false);
    if (!row) {
      row = this.pog.scenes.add(new ThreeSceneRow(this.freeKey(name)));
      this.rows.push(row);
    }
    this.rowOf.set(scene, row);
    return row;
  }

  private freeKey(name: string): string {
    let key = name;
    for (let n = 2; this.pog.scenes.get(key); n++) key = `${name} #${n}`;
    return key;
  }

  private census(row: ThreeSceneRow, scene: ThreeObjectLike, camera: ThreeCameraLike, now: number): void {
    if (this.sceneSampleMs <= 0 || !scene.isScene || now - row.lastCensus < this.sceneSampleMs) return;
    // WebGPURenderer keeps its render lists private.
    const list: ThreeRenderListLike | undefined = this.renderer.renderLists?.get(scene, this.depth);
    if (this.pog.isVisible && now - row.lastDrawn >= DRAWN_SAMPLE_MS) {
      row.lastDrawn = now;
      this.pog.objects.drawn.sample(row.key, drawnGroups(scene, list));
    }
    if (!list) return;
    row.lastCensus = now;
    row.census.take(scene, camera, list);
    row.metrics.record("objects", row.census.objects, "obj");
    if (row.census.instances > 0 || row.metrics.get("instances")) {
      row.metrics.record("instances", row.census.instances, "inst");
    }
    this.pog.culling.sample(row.key, row.census.culling);
  }

  // ── renderer facts ────────────────────────────────────────────────────────

  private recordMemory(): void {
    const { memory, programs } = this.info, m = this.total.metrics;
    m.record("geometries", memory.geometries, "obj");
    m.record("textures", memory.textures, "obj");
    m.record("programs", programs?.length ?? memory.programs ?? 0, "obj");
    if (typeof memory.total === "number") m.record("gpuMemory", memory.total / 1048576, "MB");

    const { meta } = this.total, { domElement } = this.renderer;
    meta.resolution = `${domElement.width} × ${domElement.height}`;
    if (!meta.renderer) this.describeRenderer();
  }

  private describeRenderer(): void {
    const { meta } = this.total, { renderer } = this;
    if (renderer.isWebGPURenderer) {
      meta.renderer = renderer.backend?.isWebGPUBackend ? "WebGPURenderer (WebGPU)" : "WebGPURenderer (WebGL 2)";
    } else meta.renderer = "WebGLRenderer";
    const gl = renderer.getContext?.();
    const gpu = typeof gl?.getExtension === "function" ? gpuName(gl) : null;
    if (gpu) meta.gpu = gpu;
  }
}

/** Feed an existing `Pog` from a renderer. Use it to put several renderers in one overlay. */
export function attachThree(pog: Pog, renderer: ThreeRendererLike, opts: ThreePogOptions = {}): ThreeTracker {
  const tracker = new Tracker(pog, renderer, opts);
  pog.onDestroy(() => tracker.detach());
  return tracker;
}

/** Start POG on a Three.js renderer. Undo it all with `pog.destroy()`. */
export function registerThreePog(renderer: ThreeRendererLike, opts: ThreePogOptions & PogOptions = {}): Pog {
  const { label, sceneName, sceneSampleMs, frameLoop, ...pogOpts } = opts;
  const pog = new Pog(pogOpts).start();
  attachThree(pog, renderer, { label, sceneName, sceneSampleMs, frameLoop });
  return pog;
}
