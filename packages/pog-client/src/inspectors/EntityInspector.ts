import { MetricsRegistry } from "../core/MetricsRegistry";
import { RingBuffer } from "../core/RingBuffer";
import type { NetEvent, TransportDirection } from "../core/Telemetry";

export interface EntityMeta {
  kind?: string;
  /** Unit shown for this entity's distances: "px" (default), or "m" for a metric 3D world. */
  unit?: string;
  [key: string]: unknown;
}

export interface EntityPosition {
  x: number;
  y: number;
}

/**
 * One networked entity: the server's position against the one the client shows.
 * The record* methods run per entity update, so they store numbers only.
 */
export class TrackedEntity {
  readonly metrics: MetricsRegistry;
  readonly events = new RingBuffer<NetEvent>(256);
  private alive = true;
  private hasServer = false;
  private serverX = 0;
  private serverY = 0;
  private serverT = 0;
  private hasPredicted = false;
  private predictX = 0;
  private predictY = 0;

  constructor(public readonly id: string, public meta: EntityMeta, bucketMs = 100) {
    this.metrics = new MetricsRegistry(bucketMs);
  }

  get unit(): string {
    return this.meta.unit ?? "px";
  }

  /** Two axes: in a 3D game, pass the two that span the ground (usually x and z). */
  recordServerPosition(x: number, y: number, t = performance.now()): void {
    if (!this.alive) return;
    if (this.hasServer) {
      const dt = (t - this.serverT) / 1000;
      if (dt > 0) this.metrics.record("speed", Math.hypot(x - this.serverX, y - this.serverY) / dt, "u/s");
    }
    this.hasServer = true;
    this.serverX = x;
    this.serverY = y;
    this.serverT = t;
  }

  recordPredictedPosition(x: number, y: number): void {
    if (!this.alive) return;
    this.hasPredicted = true;
    this.predictX = x;
    this.predictY = y;
    if (this.hasServer) {
      this.metrics.record("predictionError", Math.hypot(x - this.serverX, y - this.serverY), this.unit);
    }
  }

  recordReconcile(error: number): void {
    if (!this.alive) return;
    this.metrics.record("reconcile", error, this.unit, "mean");
    this.recordEvent("reconcile", { error });
  }

  recordEvent(type: string, data?: Record<string, unknown>): void {
    if (!this.alive) return;
    this.events.push({ t: performance.now(), type, data });
  }

  recordBytes(dir: TransportDirection, bytes: number): void {
    if (!this.alive) return;
    this.metrics.record(dir === "in" ? "bytesIn" : "bytesOut", bytes, "B/s", "rate");
  }

  setMeta(patch: EntityMeta): void {
    this.meta = { ...this.meta, ...patch };
  }

  snapshot(): { id: string; meta: EntityMeta; lastServer: EntityPosition | null; lastPredicted: EntityPosition | null } {
    return {
      id: this.id,
      meta: this.meta,
      lastServer: this.hasServer ? { x: this.serverX, y: this.serverY } : null,
      lastPredicted: this.hasPredicted ? { x: this.predictX, y: this.predictY } : null,
    };
  }

  destroy(): void {
    this.alive = false;
  }
}

export class EntityInspector {
  private readonly entities = new Map<string, TrackedEntity>();

  constructor(private readonly bucketMs = 100) {}

  register(id: string, meta: EntityMeta = {}): TrackedEntity {
    let e = this.entities.get(id);
    if (e) {
      e.setMeta(meta);
      return e;
    }
    e = new TrackedEntity(id, meta, this.bucketMs);
    this.entities.set(id, e);
    return e;
  }

  unregister(id: string): void {
    this.entities.get(id)?.destroy();
    this.entities.delete(id);
  }

  get(id: string): TrackedEntity | undefined {
    return this.entities.get(id);
  }

  list(): TrackedEntity[] {
    return Array.from(this.entities.values());
  }

  size(): number {
    return this.entities.size;
  }

  flushAll(now: number): void {
    this.entities.forEach((e) => e.metrics.flushAll(now));
  }
}
