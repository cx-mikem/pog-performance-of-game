import { MetricsRegistry } from "../core/MetricsRegistry";

export interface KindCounts {
  visible: number;
  processed: number;
}

export interface CullingSample extends KindCounts {
  total?: number;
  byKind?: Record<string, KindCounts>;
}

export class TrackedCulling {
  readonly metrics: MetricsRegistry;
  private readonly kindMetrics = new Map<string, MetricsRegistry>();
  /** Copied, not kept: callers may reuse one sample object between calls. */
  private latest: CullingSample | null = null;

  constructor(public readonly sceneKey: string, private readonly bucketMs = 100) {
    this.metrics = new MetricsRegistry(bucketMs);
  }

  sample(s: CullingSample): void {
    const visible = Math.max(0, s.visible);
    const processed = Math.max(visible, s.processed);
    this.metrics.record("visible", visible, "obj");
    this.metrics.record("processed", processed, "obj");
    this.metrics.record("diff", processed - visible, "obj");
    this.metrics.record("cullRate", processed > 0 ? ((processed - visible) / processed) * 100 : 0, "%");
    if (typeof s.total === "number") this.metrics.record("total", s.total, "obj");

    const latest: CullingSample = { visible, processed };
    if (s.byKind) {
      latest.byKind = {};
      for (const [kind, counts] of Object.entries(s.byKind)) {
        let reg = this.kindMetrics.get(kind);
        if (!reg) {
          reg = new MetricsRegistry(this.bucketMs);
          this.kindMetrics.set(kind, reg);
        }
        reg.record("visible", counts.visible, "obj");
        reg.record("processed", counts.processed, "obj");
        reg.record("diff", counts.processed - counts.visible, "obj");
        latest.byKind[kind] = { visible: counts.visible, processed: counts.processed };
      }
    }
    this.latest = latest;
  }

  last(): CullingSample | null {
    return this.latest;
  }

  kinds(): Array<{ kind: string; metrics: MetricsRegistry }> {
    return Array.from(this.kindMetrics, ([kind, metrics]) => ({ kind, metrics }));
  }

  flush(now: number): void {
    this.metrics.flushAll(now);
    this.kindMetrics.forEach((m) => m.flushAll(now));
  }
}

export class CullingInspector {
  private readonly tracked = new Map<string, TrackedCulling>();

  constructor(private readonly bucketMs = 100) {}

  sample(sceneKey: string, s: CullingSample): TrackedCulling {
    let t = this.tracked.get(sceneKey);
    if (!t) {
      t = new TrackedCulling(sceneKey, this.bucketMs);
      this.tracked.set(sceneKey, t);
    }
    t.sample(s);
    return t;
  }

  get(sceneKey: string): TrackedCulling | undefined {
    return this.tracked.get(sceneKey);
  }

  list(): TrackedCulling[] {
    return Array.from(this.tracked.values());
  }

  flushAll(now: number): void {
    this.tracked.forEach((t) => t.flush(now));
  }
}
