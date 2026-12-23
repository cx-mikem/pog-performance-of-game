import type { ServerSnapshot } from "../../../pog-server/src/protocol";
import type { ServerInspector } from "../inspectors/ServerInspector";

export interface Sample {
  t: number;
  v: number;
}

export interface NetEvent {
  t: number;
  type: string;
  data?: Record<string, unknown>;
}

export type TransportDirection = "in" | "out";

export interface MessageRecord {
  t: number;
  dir: TransportDirection;
  channel: string;
  bytes: number;
  payload?: unknown;
}

export interface SeriesStats {
  last: number;
  min: number;
  max: number;
  mean: number;
  p95: number;
}

/** How several records inside one bucket become one sample. `"rate"` is the sum per second. */
export type SeriesAggregate = "last" | "sum" | "mean" | "max" | "rate";

export interface SeriesOptions {
  unit?: string;
  aggregate?: SeriesAggregate;
}

export type SeriesExport = Record<string, Sample[]>;

export interface SessionExport {
  startedAt: number;
  durationMs: number;
  series: SeriesExport;
  events: NetEvent[];
  messages: MessageRecord[];
  entities: Array<{ id: string; meta: Record<string, unknown>; events: NetEvent[]; series: SeriesExport }>;
  /** What the scenes last drew, most expensive first. Filled while the overlay is open. */
  drawn: Array<{ scene: string; name: string; kind: string; facts: Record<string, string>; series: SeriesExport }>;
  scenes: Array<{ key: string; meta: Record<string, string>; series: SeriesExport }>;
  culling: Array<{ sceneKey: string; series: SeriesExport; byKind: Record<string, SeriesExport> }>;
  /** Set when POG-server answered. `last` is its newest snapshot. */
  server: { series: SeriesExport; last: ServerSnapshot } | null;
}

/** The part of POG a network adapter writes to. `Pog` and `PogPlugin` both satisfy it. */
export interface PogSink {
  recordMessage(dir: TransportDirection, channel: string, bytes: number, payload?: unknown): void;
  countMessage(dir: TransportDirection, channel: string | number): void;
  trackBytes(dir: TransportDirection, bytes: number): void;
  markEvent(type: string, data?: Record<string, unknown>): void;
  /** Where POG-server's numbers go. A sink without it does not ask for them. */
  readonly server?: ServerInspector;
  readonly isVisible?: boolean;
}
