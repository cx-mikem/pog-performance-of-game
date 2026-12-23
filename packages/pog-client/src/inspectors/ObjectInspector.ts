import { MetricsRegistry } from "../core/MetricsRegistry";
import { DrawnObjects } from "./DrawnObjects";

/**
 * What POG reads from a tracked object. A Phaser GameObject has `x` / `y` and a
 * `destroy` event; a Three.js Object3D has `matrixWorld` and a `parent`.
 */
export interface TrackableObject {
  visible?: boolean;
  x?: number;
  y?: number;
  matrixWorld?: { elements: ArrayLike<number> };
  parent?: unknown;
  once?: (event: string, cb: () => void) => unknown;
}

export interface ObjectAttachOptions {
  label?: string;
  networked?: boolean;
  entityId?: string;
}

export interface ObjectPosition {
  x: number;
  y: number;
  z: number;
}

export class TrackedObject {
  readonly metrics: MetricsRegistry;
  private readonly pos: ObjectPosition = { x: 0, y: 0, z: 0 };
  private lastT = -1;
  /** An Object3D has no destroy event: it is gone once it leaves the parent it had. */
  private hadParent = false;

  constructor(
    public readonly id: number,
    public readonly target: TrackableObject,
    public readonly opts: ObjectAttachOptions,
    bucketMs = 100,
  ) {
    this.metrics = new MetricsRegistry(bucketMs);
  }

  /** False once a Three.js object has been removed from the scene graph. */
  sample(now: number): boolean {
    const t = this.target;
    if (t.matrixWorld) {
      if (t.parent) this.hadParent = true;
      else if (this.hadParent) return false;
    }
    const { x, y, z } = this.pos;
    if (this.readPosition()) {
      const dt = (now - this.lastT) / 1000;
      if (this.lastT >= 0 && dt > 0) {
        this.metrics.record("speed", Math.hypot(this.pos.x - x, this.pos.y - y, this.pos.z - z) / dt, "u/s");
      }
      this.lastT = now;
    }
    this.metrics.record("visible", t.visible ? 1 : 0);
    this.metrics.flushAll(now);
    return true;
  }

  position(): ObjectPosition | null {
    return this.readPosition() ? { ...this.pos } : null;
  }

  private readPosition(): boolean {
    const { matrixWorld, x, y } = this.target;
    if (matrixWorld) {
      this.pos.x = matrixWorld.elements[12];
      this.pos.y = matrixWorld.elements[13];
      this.pos.z = matrixWorld.elements[14];
      return true;
    }
    if (typeof x !== "number" || typeof y !== "number") return false;
    this.pos.x = x;
    this.pos.y = y;
    return true;
  }
}

export class ObjectInspector {
  private nextId = 1;
  private readonly tracked = new Map<TrackableObject, TrackedObject>();
  /** What the scenes draw, found by POG. The objects you `attach` are apart from this. */
  readonly drawn: DrawnObjects;

  constructor(private readonly bucketMs = 100) {
    this.drawn = new DrawnObjects(bucketMs);
  }

  attach(target: TrackableObject, opts: ObjectAttachOptions = {}): TrackedObject {
    const existing = this.tracked.get(target);
    if (existing) return existing;
    const t = new TrackedObject(this.nextId++, target, opts, this.bucketMs);
    this.tracked.set(target, t);
    target.once?.("destroy", () => this.detach(target));
    return t;
  }

  detach(target: TrackableObject): void {
    this.tracked.delete(target);
  }

  list(): TrackedObject[] {
    return Array.from(this.tracked.values());
  }

  size(): number {
    return this.tracked.size;
  }

  sampleAll(now: number): void {
    this.tracked.forEach((t, target) => {
      if (!t.sample(now)) this.tracked.delete(target);
    });
    this.drawn.flushAll(now);
  }
}
