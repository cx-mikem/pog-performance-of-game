/**
 * What travels between POG-server and POG-client's "server" tab. Both packages
 * import this file, so the two sides cannot disagree about it.
 */
export const POG_PROTOCOL_VERSION = 1;

/** The room message that carries a `ServerSnapshot`. */
export const POG_MESSAGE = "pog:server";

/** A client asks again this often. The server forgets one that has gone quiet for `WATCH_EXPIRES_MS`. */
export const WATCH_RENEW_MS = 5000;
export const WATCH_EXPIRES_MS = 12000;

/**
 * "Send me the numbers", as a Colyseus PING frame with "POG" and the version after it.
 *
 * It must not be an ordinary room message: Colyseus disconnects a client that
 * sends a type the room has no handler for, so asking a server without
 * POG-server would throw the player out. A PING is answered or ignored by every
 * version, whatever follows its first byte.
 */
export const WATCH_FRAME: Uint8Array = Uint8Array.of(18, 0x50, 0x4f, 0x47, POG_PROTOCOL_VERSION);

export function isWatchFrame(data: ArrayLike<number>): boolean {
  return data.length === WATCH_FRAME.length && data[0] === 18 && data[1] === 0x50 && data[2] === 0x4f && data[3] === 0x47;
}

/** All rates are per second, measured over the last `windowMs`. */
export interface ServerSnapshot {
  v: number;
  windowMs: number;
  process: {
    pid: number;
    uptimeS: number;
    /** Share of the time the event loop was running code instead of waiting. 100 is a full process. */
    loopPct: number;
    /** The longest the event loop was held up, in ms. */
    stallMs: number;
    /** CPU of all threads. Above 100 when more than one core works. */
    cpuPct: number;
    /** Garbage collection, ms per second. */
    gcMs: number;
    heapMb: number;
    rssMb: number;
    rooms: number;
    clients: number;
  };
  /** The busiest rooms of this process, busiest first. */
  rooms: RoomSummary[];
  /** The room the receiving client is in. */
  room: RoomDetail;
}

export interface RoomSummary {
  id: string;
  name: string;
  clients: number;
  /** Share of the time this room's code ran. */
  busyPct: number;
  /** `null` when the room has no simulation loop. */
  tick: TickSummary | null;
  bytesIn: number;
  bytesOut: number;
}

export interface TickSummary {
  meanMs: number;
  worstMs: number;
  /** Ticks per second, against `targetHz` asked for. */
  hz: number;
  targetHz: number;
  /** One tick's time before the next is due: the loop's interval. */
  budgetMs: number;
}

export interface RoomDetail extends RoomSummary {
  /** Where the room's time went, largest first. The parts do not overlap: their sum is `busyPct`. */
  sections: SectionSummary[];
  /** Messages by type, largest first. */
  messagesIn: MessageSummary[];
  messagesOut: MessageSummary[];
}

export interface SectionSummary {
  name: string;
  /** ms of work per second. */
  ms: number;
  calls: number;
  worstMs: number;
}

export interface MessageSummary {
  type: string;
  count: number;
  bytes: number;
}
