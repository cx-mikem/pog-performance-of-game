import { SampleRing } from "./RingBuffer";
import type { SeriesAggregate, SeriesExport, SeriesStats } from "./Telemetry";

const SERIES_CAPACITY = 600;
/** Shared scratch for the p95 sort in stats() (called by the overlay only). */
const statsScratch = new Float64Array(SERIES_CAPACITY);

/**
 * One named series, bucketed into `bucketMs` windows. record() runs on hot
 * paths (per frame, per entity update), so it only bumps numbers and never
 * allocates.
 *
 * Empty buckets: "sum" and "rate" series flush 0 (nothing sent IS the value).
 * The other aggregates flush nothing, so a series sampled less often than the
 * flush loop does not plot false zeros.
 */
export class Series {
  readonly samples = new SampleRing(SERIES_CAPACITY);
  private value = 0;
  private count = 0;
  private bucketStart = -1;
  private bucketMs = 0;

  constructor(
    public readonly name: string,
    public readonly unit: string,
    public readonly aggregate: SeriesAggregate,
  ) {}

  record(value: number, now: number, bucketMs: number): void {
    if (this.bucketStart < 0) this.bucketStart = now;
    this.bucketMs = bucketMs;
    if (now - this.bucketStart >= bucketMs) this.flush(now);
    if (this.aggregate === "last") this.value = value;
    else if (this.aggregate === "max") this.value = this.count === 0 ? value : Math.max(this.value, value);
    else this.value += value;
    this.count++;
  }

  flush(now: number): void {
    if (this.bucketStart < 0) return;
    if (this.aggregate === "rate") {
      // record() may have just closed a bucket. Over the sliver since then, one
      // message would read as a huge rate, so let the bucket keep filling.
      const elapsed = now - this.bucketStart;
      if (elapsed < this.bucketMs / 2 || elapsed <= 0) return;
      this.samples.push(this.bucketStart, (this.value * 1000) / elapsed);
    } else if (this.aggregate === "sum") this.samples.push(this.bucketStart, this.value);
    else if (this.count > 0) {
      this.samples.push(this.bucketStart, this.aggregate === "mean" ? this.value / this.count : this.value);
    }
    this.bucketStart = now;
    this.value = 0;
    this.count = 0;
  }

  stats(): SeriesStats {
    const n = this.samples.size;
    if (n === 0) return { last: 0, min: 0, max: 0, mean: 0, p95: 0 };
    let min = Infinity, max = -Infinity, sum = 0;
    for (let i = 0; i < n; i++) {
      const v = this.samples.valueAt(i);
      statsScratch[i] = v;
      if (v < min) min = v;
      if (v > max) max = v;
      sum += v;
    }
    const sorted = statsScratch.subarray(0, n).sort();
    return { last: this.samples.last(), min, max, mean: sum / n, p95: sorted[Math.min(n - 1, Math.floor(n * 0.95))] };
  }
}

export class MetricsRegistry {
  private readonly series = new Map<string, Series>();
  private readonly ordered: Series[] = [];

  constructor(private readonly bucketMs = 100) {}

  /** `unit` and `aggregate` apply when the series is created, on its first record. */
  record(name: string, value: number, unit = "", aggregate: SeriesAggregate = "last"): void {
    let s = this.series.get(name);
    if (!s) {
      s = new Series(name, unit, aggregate);
      this.series.set(name, s);
      this.ordered.push(s);
    }
    s.record(value, performance.now(), this.bucketMs);
  }

  flushAll(now: number): void {
    for (let i = 0; i < this.ordered.length; i++) this.ordered[i].flush(now);
  }

  list(): readonly Series[] {
    return this.ordered;
  }

  get(name: string): Series | undefined {
    return this.series.get(name);
  }

  exportSeries(): SeriesExport {
    const out: SeriesExport = {};
    for (const s of this.ordered) out[s.name] = s.samples.toArray();
    return out;
  }
}
