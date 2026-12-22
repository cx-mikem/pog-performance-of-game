import type Phaser from "phaser";
import { FrameStats } from "../core/FrameStats";
import { gpuName } from "../core/gpuName";
import { SceneInspector, TrackedScene } from "../inspectors/SceneInspector";
import { instrumentDrawCalls } from "./drawCalls";
import { phaserVersion, SceneEvents as E } from "./events";

const OBJECT_COUNT_INTERVAL_MS = 250;

/** Display-list size, containers included. Iterative, with a reused stack. */
function countDisplayList(root: readonly unknown[], stack: Array<readonly unknown[]>): number {
  let n = 0;
  stack.length = 0;
  stack.push(root);
  while (stack.length > 0) {
    const list = stack.pop()!;
    n += list.length;
    for (let i = 0; i < list.length; i++) {
      const children = (list[i] as { list?: unknown }).list;
      if (Array.isArray(children)) stack.push(children);
    }
  }
  return n;
}

export class PhaserTrackedScene extends TrackedScene {
  private readonly frames = new FrameStats(this.metrics);
  private readonly walkStack: Array<readonly unknown[]> = [];
  private sinceCount = OBJECT_COUNT_INTERVAL_MS;
  private updateStart = 0;
  private renderStart = 0;
  private stopDrawCalls: (() => void) | null = null;

  constructor(
    key: string,
    public readonly scene: Phaser.Scene,
    bucketMs: number,
    private readonly countDraws: boolean,
  ) {
    super(key, bucketMs);
    this.active = false;
  }

  start(): void {
    if (this.active) return;
    this.active = true;
    const on = this.scene.events;
    on.on(E.PRE_UPDATE, this.onPreUpdate, this);
    on.on(E.POST_UPDATE, this.onPostUpdate, this);
    on.on(E.PRE_RENDER, this.onPreRender, this);
    on.on(E.RENDER, this.onRender, this);
    on.on(E.SHUTDOWN, this.stop, this);
    on.on(E.DESTROY, this.stop, this);
    if (this.countDraws) this.stopDrawCalls = instrumentDrawCalls(this.scene, this);
    this.captureMeta();
  }

  /** The row and its series stay, so an export still holds a scene that has ended. */
  stop(): void {
    if (!this.active) return;
    this.active = false;
    const on = this.scene.events;
    on.off(E.PRE_UPDATE, this.onPreUpdate, this);
    on.off(E.POST_UPDATE, this.onPostUpdate, this);
    on.off(E.PRE_RENDER, this.onPreRender, this);
    on.off(E.RENDER, this.onRender, this);
    on.off(E.SHUTDOWN, this.stop, this);
    on.off(E.DESTROY, this.stop, this);
    this.stopDrawCalls?.();
    this.stopDrawCalls = null;
  }

  private onPreUpdate(): void {
    // Not the `delta` argument: Phaser smooths that one, which hides the hitches.
    const dt = this.scene.game.loop.rawDelta;
    this.frames.frame(dt);
    this.metrics.record("zoom", this.scene.cameras.main?.zoom ?? 0, "x");
    this.sinceCount += dt;
    if (this.sinceCount >= OBJECT_COUNT_INTERVAL_MS) {
      this.sinceCount = 0;
      this.metrics.record("objects", countDisplayList(this.scene.children.list, this.walkStack), "obj");
    }
    this.updateStart = performance.now();
  }

  private onPostUpdate(): void {
    this.metrics.record("updateMs", performance.now() - this.updateStart, "ms", "mean");
  }

  private onPreRender(): void {
    this.renderStart = performance.now();
  }

  private onRender(): void {
    this.metrics.record("renderMs", performance.now() - this.renderStart, "ms", "mean");
  }

  private captureMeta(): void {
    const version = phaserVersion.known ?? (globalThis as { Phaser?: { VERSION?: string } }).Phaser?.VERSION;
    this.meta.engine = version ? `Phaser ${version}` : "Phaser";
    const renderer = this.scene.game.renderer as { gl?: WebGLRenderingContext; type?: number } | null;
    if (!renderer) this.meta.renderer = "Headless";
    else if (renderer.gl) {
      this.meta.renderer = "WebGL";
      const gpu = gpuName(renderer.gl);
      if (gpu) this.meta.gpu = gpu;
    } else this.meta.renderer = "Canvas";
  }
}

/** Track a scene in `scenes`. Safe to call again: a scene that restarted resumes its row. */
export function trackScene(scenes: SceneInspector<TrackedScene>, scene: Phaser.Scene, countDraws: boolean): PhaserTrackedScene {
  const key = scene.scene.key || `scene_${scenes.list().length}`;
  let t = scenes.get(key);
  if (!(t instanceof PhaserTrackedScene) || t.scene !== scene) {
    if (t instanceof PhaserTrackedScene) t.stop();
    t = scenes.add(new PhaserTrackedScene(key, scene, scenes.bucketMs, countDraws));
  }
  (t as PhaserTrackedScene).start();
  return t as PhaserTrackedScene;
}

export class PhaserSceneInspector extends SceneInspector<PhaserTrackedScene> {
  constructor(bucketMs: number, private readonly countDraws: boolean) {
    super(bucketMs);
  }

  /** Track a scene. Safe to call again: a scene that restarted resumes its row. */
  attach(scene: Phaser.Scene): PhaserTrackedScene {
    return trackScene(this as unknown as SceneInspector, scene, this.countDraws);
  }

  detach(key: string): void {
    this.tracked.get(key)?.stop();
    super.detach(key);
  }

  detachAll(): void {
    for (const { key } of this.list()) this.detach(key);
  }
}
