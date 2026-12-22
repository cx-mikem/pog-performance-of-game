import { MetricsRegistry } from "../core/MetricsRegistry";

/** Fixed facts about what draws the scene (renderer, GPU, resolution). */
export type SceneMeta = Record<string, string>;

/** One row of the scenes tab: a scene, or a renderer as a whole. */
export class TrackedScene {
  readonly metrics: MetricsRegistry;
  meta: SceneMeta = {};
  /** False once the scene has shut down. Its series are kept for the export. */
  active = true;

  constructor(public readonly key: string, bucketMs = 100) {
    this.metrics = new MetricsRegistry(bucketMs);
  }

  recordCustom(name: string, value: number, unit = ""): void {
    this.metrics.record(name, value, unit);
  }

  /** Draw calls of one frame. The series keeps the busiest frame of each bucket. */
  recordDrawCalls(n: number): void {
    this.metrics.record("drawCalls", n, "calls", "max");
  }
}

export class SceneInspector<T extends TrackedScene = TrackedScene> {
  protected readonly tracked = new Map<string, T>();

  constructor(protected readonly bucketMs = 100) {}

  /** Add a row. Integrations create the row; `key` must be free. */
  add<U extends T>(row: U): U {
    this.tracked.set(row.key, row);
    return row;
  }

  get(key: string): T | undefined {
    return this.tracked.get(key);
  }

  detach(key: string): void {
    this.tracked.delete(key);
  }

  list(): Array<{ key: string; tracked: T }> {
    return Array.from(this.tracked, ([key, tracked]) => ({ key, tracked }));
  }

  flushAll(now: number): void {
    this.tracked.forEach((s) => s.metrics.flushAll(now));
  }
}
