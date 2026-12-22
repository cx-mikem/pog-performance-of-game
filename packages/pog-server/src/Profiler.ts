import type { RoomStats } from "./RoomStats";

const MAX_DEPTH = 64;

/**
 * Splits a room's time into named parts that do not overlap: while an inner
 * part runs, the outer one's clock stands still. One is enough for a process,
 * because everything measured is synchronous.
 */
export class Profiler {
  /** False while nobody watches. Every hook checks it first and then only passes the call through. */
  active = false;
  private depth = 0;
  private readonly rooms: Array<RoomStats | null> = new Array(MAX_DEPTH).fill(null);
  private readonly names: string[] = new Array(MAX_DEPTH).fill("");
  private readonly starts = new Float64Array(MAX_DEPTH);
  private readonly inner = new Float64Array(MAX_DEPTH);

  /** The room whose code is running now. */
  get room(): RoomStats | null {
    return this.depth > 0 ? this.rooms[this.depth - 1] : null;
  }

  /** Returns the level to give to `exit`, or -1 when not measuring. */
  enter(room: RoomStats, name: string): number {
    if (!this.active || this.depth >= MAX_DEPTH) return -1;
    const level = this.depth++;
    this.rooms[level] = room;
    this.names[level] = name;
    this.inner[level] = 0;
    this.starts[level] = performance.now();
    return level;
  }

  /** Returns the whole time since `enter`, inner parts included. */
  exit(level: number): number {
    if (level < 0) return 0;
    const total = performance.now() - this.starts[level];
    const room = this.rooms[level]!;
    this.rooms[level] = null;
    this.depth = level;
    const own = Math.max(0, total - this.inner[level]);
    room.sections.add(this.names[level], own);
    room.busyMs += own;
    if (level > 0) this.inner[level - 1] += total;
    return total;
  }

  run<T>(room: RoomStats, name: string, fn: () => T): T {
    const level = this.enter(room, name);
    try {
      return fn();
    } finally {
      this.exit(level);
    }
  }
}
