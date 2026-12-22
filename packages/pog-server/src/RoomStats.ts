import type { MessageSummary, RoomDetail, RoomSummary } from "./protocol";
import { Table } from "./Table";

const TOP_ROWS = 12;

export interface RoomLike {
  roomId: string;
  roomName: string;
  clients: { length: number };
}

/** One room's numbers for the current window. */
export class RoomStats {
  readonly sections = new Table();
  readonly messagesIn = new Table();
  readonly messagesOut = new Table();
  busyMs = 0;
  bytesIn = 0;
  bytesOut = 0;
  /** Interval of the simulation loop; 0 without one. */
  budgetMs = 0;
  private ticks = 0;
  private tickMs = 0;
  private worstTickMs = 0;

  constructor(readonly room: RoomLike) {}

  tick(ms: number): void {
    this.ticks++;
    this.tickMs += ms;
    if (ms > this.worstTickMs) this.worstTickMs = ms;
  }

  reset(): void {
    this.sections.reset();
    this.messagesIn.reset();
    this.messagesOut.reset();
    this.busyMs = this.bytesIn = this.bytesOut = this.ticks = this.tickMs = this.worstTickMs = 0;
  }

  summary(windowMs: number): RoomSummary {
    const perSecond = 1000 / windowMs;
    return {
      id: this.room.roomId,
      name: this.room.roomName,
      clients: this.room.clients.length,
      busyPct: (this.busyMs / windowMs) * 100,
      tick: this.budgetMs > 0 ? {
        meanMs: this.ticks > 0 ? this.tickMs / this.ticks : 0,
        worstMs: this.worstTickMs,
        hz: this.ticks * perSecond,
        targetHz: 1000 / this.budgetMs,
        budgetMs: this.budgetMs,
      } : null,
      bytesIn: this.bytesIn * perSecond,
      bytesOut: this.bytesOut * perSecond,
    };
  }

  detail(windowMs: number): RoomDetail {
    const perSecond = 1000 / windowMs;
    const messages = (t: Table): MessageSummary[] =>
      t.top(TOP_ROWS).map((r) => ({ type: r.name, count: r.count * perSecond, bytes: r.total * perSecond }));
    return {
      ...this.summary(windowMs),
      sections: this.sections.top(TOP_ROWS).map((r) =>
        ({ name: r.name, ms: r.total * perSecond, calls: r.count * perSecond, worstMs: r.worst })),
      messagesIn: messages(this.messagesIn),
      messagesOut: messages(this.messagesOut),
    };
  }
}
