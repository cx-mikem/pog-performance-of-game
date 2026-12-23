import { MetricsRegistry } from "../core/MetricsRegistry";

/** One kind of thing in view, all its copies together. */
export interface DrawnSample {
  name: string;
  kind: string;
  /** What the rows are sorted by: triangles in Three.js, objects in Phaser. */
  value: number;
  /** Name of the series `value` is recorded in. */
  series: string;
  unit: string;
  facts: Array<[string, string]>;
}

export class DrawnGroup {
  readonly metrics: MetricsRegistry;

  constructor(readonly key: string, readonly scene: string, public last: DrawnSample, bucketMs: number) {
    this.metrics = new MetricsRegistry(bucketMs);
  }
}

/** More groups than this say nothing more, and each holds a history. */
const MAX_GROUPS = 100;

/** What each scene drew when last looked at, most expensive first. Filled by the engine integrations while the overlay is open. */
export class DrawnObjects {
  private groups = new Map<string, DrawnGroup>();

  constructor(private readonly bucketMs = 100) {}

  /** Replace what is known of one scene. */
  sample(scene: string, samples: DrawnSample[]): void {
    const next = new Map<string, DrawnGroup>();
    this.groups.forEach((g, key) => { if (g.scene !== scene) next.set(key, g); });
    for (const s of samples.sort((a, b) => b.value - a.value).slice(0, MAX_GROUPS)) {
      const key = `drawn:${scene}/${s.kind}/${s.name}`;
      const group = this.groups.get(key) ?? new DrawnGroup(key, scene, s, this.bucketMs);
      group.last = s;
      group.metrics.record(s.series, s.value);
      next.set(key, group);
    }
    this.groups = next;
  }

  get(key: string): DrawnGroup | undefined {
    return this.groups.get(key);
  }

  list(): DrawnGroup[] {
    return Array.from(this.groups.values()).sort((a, b) => b.last.value - a.last.value);
  }

  flushAll(now: number): void {
    this.groups.forEach((g) => g.metrics.flushAll(now));
  }
}
