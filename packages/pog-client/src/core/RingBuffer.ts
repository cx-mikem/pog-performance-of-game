import type { Sample } from "./Telemetry";

/** Fixed-capacity ring of objects. Used for the (rare) event log only. */
export class RingBuffer<T> {
  private buf: T[];
  private head = 0;
  private len = 0;

  constructor(public readonly capacity: number) {
    this.buf = new Array(capacity);
  }

  push(value: T): void {
    this.buf[this.head] = value;
    this.head = (this.head + 1) % this.capacity;
    if (this.len < this.capacity) this.len++;
  }

  get size(): number { return this.len; }

  toArray(): T[] {
    const out: T[] = new Array(this.len);
    const start = this.len === this.capacity ? this.head : 0;
    for (let i = 0; i < this.len; i++) out[i] = this.buf[(start + i) % this.capacity];
    return out;
  }
}

/**
 * Fixed-capacity ring of (t, v) samples backed by two Float64Arrays, so a
 * series flush writes two numbers instead of allocating a `{ t, v }` object
 * every bucket. toArray() allocates and is for session export only.
 */
export class SampleRing {
  private readonly ts: Float64Array;
  private readonly vs: Float64Array;
  private head = 0;
  private len = 0;

  constructor(public readonly capacity: number) {
    this.ts = new Float64Array(capacity);
    this.vs = new Float64Array(capacity);
  }

  push(t: number, v: number): void {
    this.ts[this.head] = t;
    this.vs[this.head] = v;
    this.head = this.head + 1 === this.capacity ? 0 : this.head + 1;
    if (this.len < this.capacity) this.len++;
  }

  get size(): number { return this.len; }

  /** i-th oldest value (0 = oldest). Caller keeps i in [0, size). */
  valueAt(i: number): number {
    const start = this.len === this.capacity ? this.head : 0;
    return this.vs[(start + i) % this.capacity];
  }

  last(): number {
    return this.len === 0 ? 0 : this.vs[(this.head - 1 + this.capacity) % this.capacity];
  }

  toArray(): Sample[] {
    const out: Sample[] = new Array(this.len);
    const start = this.len === this.capacity ? this.head : 0;
    for (let i = 0; i < this.len; i++) {
      const j = (start + i) % this.capacity;
      out[i] = { t: this.ts[j], v: this.vs[j] };
    }
    return out;
  }
}
