import type { ServerSnapshot } from "../../../pog-server/src/protocol";
import { MetricsRegistry } from "../core/MetricsRegistry";

/** `off`: nothing attached. `waiting`: asked, no answer yet. `lost`: the numbers stopped coming. */
export type ServerStatus = "off" | "waiting" | "live" | "lost";
export type HealthLevel = "ok" | "warn" | "bad";

export interface ServerHealth {
  level: HealthLevel;
  title: string;
  reason: string;
}

const SILENT_AFTER_MS = 3500;
/** A verdict looks back this many snapshots (seconds), so it can be read before it changes. */
const VERDICT_WINDOW = 5;

const ms = (v: number): string => (v < 10 && !Number.isInteger(v) ? v.toFixed(1) : v.toFixed(0));
const pct = (v: number): string => `${v.toFixed(0)}%`;

/** What POG-server reports about the room this client is in, and the process around it. */
export class ServerInspector {
  readonly metrics: MetricsRegistry;
  last: ServerSnapshot | null = null;
  private readonly recent: ServerSnapshot[] = [];
  private askedAt = -1;
  private heardAt = -1;

  constructor(bucketMs: number) {
    this.metrics = new MetricsRegistry(bucketMs);
  }

  /** A room is attached and has been asked for its numbers. */
  asked(now = performance.now()): void {
    if (this.askedAt < 0) this.askedAt = now;
  }

  ingest(s: ServerSnapshot, now = performance.now()): void {
    this.heardAt = now;
    this.last = s;
    this.recent.push(s);
    if (this.recent.length > VERDICT_WINDOW) this.recent.shift();
    const { tick } = s.room;
    const record = (name: string, value: number, unit: string): void => this.metrics.record(name, value, unit);
    if (tick) {
      record("tickMs", tick.meanMs, "ms");
      record("tickMsWorst", tick.worstMs, "ms");
      record("tickHz", tick.hz, "Hz");
    }
    record("roomBusyPct", s.room.busyPct, "%");
    record("roomClients", s.room.clients, "");
    record("roomBytesOut", s.room.bytesOut, "B/s");
    record("roomBytesIn", s.room.bytesIn, "B/s");
    record("loopPct", s.process.loopPct, "%");
    record("stallMs", s.process.stallMs, "ms");
    record("gcMs", s.process.gcMs, "ms/s");
    record("cpuPct", s.process.cpuPct, "%");
    record("heapMb", s.process.heapMb, "MB");
  }

  /** The room was left or detached. */
  clear(): void {
    this.askedAt = this.heardAt = -1;
    this.last = null;
    this.recent.length = 0;
  }

  status(now = performance.now()): ServerStatus {
    if (this.heardAt >= 0) return now - this.heardAt < SILENT_AFTER_MS ? "live" : "lost";
    return this.askedAt < 0 ? "off" : "waiting";
  }

  /** True once an answer is overdue, so the overlay can say why there may be none. */
  overdue(now = performance.now()): boolean {
    return this.status(now) === "waiting" && now - this.askedAt > SILENT_AFTER_MS;
  }

  /** Is the server keeping up, and if not, what is it held up by? */
  health(): ServerHealth | null {
    const { last } = this;
    if (!last) return null;
    const { tick } = last.room;
    const mean = (of: (s: ServerSnapshot) => number): number =>
      this.recent.reduce((sum, s) => sum + of(s), 0) / this.recent.length;
    const worst = (of: (s: ServerSnapshot) => number): number => Math.max(...this.recent.map(of));

    const loop = mean((s) => s.process.loopPct);
    const stall = worst((s) => s.process.stallMs);
    const busiest = last.rooms[0];
    const elsewhere = busiest && busiest.id !== last.room.id && busiest.busyPct > last.room.busyPct * 2
      ? ` The busiest room is ${busiest.name} ${busiest.id} (${pct(busiest.busyPct)}), not this one.` : "";

    if (tick) {
      const tickMs = mean((s) => s.room.tick?.meanMs ?? 0);
      if (tickMs > tick.budgetMs) {
        return { level: "bad", title: "Falling behind",
          reason: `A tick takes ${ms(tickMs)} ms, and the next is due after ${ms(tick.budgetMs)} ms. ${this.heaviest()}` };
      }
    }
    if (loop > 90) {
      return { level: "bad", title: "Process is full", reason: `The event loop is busy ${pct(loop)} of the time.${elsewhere}` };
    }
    if (tick) {
      const hz = mean((s) => s.room.tick?.hz ?? 0);
      if (this.recent.length > 1 && hz < tick.targetHz * 0.85) {
        return { level: "bad", title: "Ticks are late",
          reason: `${hz.toFixed(0)} ticks a second instead of ${tick.targetHz.toFixed(0)}.${elsewhere}` };
      }
      const worstTick = worst((s) => s.room.tick?.worstMs ?? 0);
      if (worstTick > tick.budgetMs) {
        return { level: "warn", title: "Hitching",
          reason: `Fine on average, but one tick took ${ms(worstTick)} ms of its ${ms(tick.budgetMs)} ms. ${this.heaviest()}` };
      }
    }
    if (stall > Math.max(50, tick?.budgetMs ?? 0)) {
      return { level: "warn", title: "Stalling",
        reason: `Something held the whole process up for ${ms(stall)} ms.${elsewhere}` };
    }
    return { level: "ok", title: "Keeping up", reason: `The event loop is busy ${pct(loop)} of the time.` };
  }

  private heaviest(): string {
    const top = this.last?.room.sections.reduce<{ name: string; worstMs: number } | null>(
      (best, s) => (best && best.worstMs >= s.worstMs ? best : s), null);
    return top ? `Longest part: ${top.name}, ${ms(top.worstMs)} ms.` : "";
  }
}
