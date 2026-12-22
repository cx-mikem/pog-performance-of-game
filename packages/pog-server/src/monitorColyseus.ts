import { patchMethod } from "../../pog-client/src/core/patch";
import { CODE_MASK, frameType, ROOM_INPUT_RELIABLE, ROOM_INPUT_UNRELIABLE } from "./frameType";
import { ProcessStats } from "./ProcessStats";
import { Profiler } from "./Profiler";
import {
  isWatchFrame, POG_MESSAGE, POG_PROTOCOL_VERSION, WATCH_EXPIRES_MS, type RoomDetail, type ServerSnapshot,
} from "./protocol";
import { RoomStats, type RoomLike } from "./RoomStats";

export interface ClientLike {
  sessionId: string;
  auth?: any;
  userData?: any;
  send(type: string, message: unknown): void;
}

export interface MonitorOptions {
  /**
   * Who may see the numbers. Asked when a client opens POG and every few
   * seconds after. Without it: everyone, but nobody when `NODE_ENV` is "production".
   */
  allow?: (client: any, room: any) => boolean;
}

type Fn = (...args: any[]) => any;
type Room = RoomLike & { clock: Record<string, Fn> };

const SNAPSHOT_MS = 1000;
const MAX_ROOMS = 20;
/** Room methods POG wraps, present in Colyseus 0.16, 0.17 and 0.18. */
const REQUIRED = ["__init", "_onJoin", "_onMessage", "onMessage", "broadcastPatch"];

/** One for the process, so `measure` needs no reference to the monitor. */
const profiler = new Profiler();

/**
 * Give a part of your room's work its own row in the server tab. `fn` runs
 * either way; it is timed only while someone watches, and only when called from
 * a tick, a clock timer or a message handler. Async code is timed up to its
 * first `await`.
 */
export function measure<T>(name: string, fn: () => T): T {
  const room = profiler.active ? profiler.room : null;
  return room ? profiler.run(room, name, fn) : fn();
}

/**
 * Measure every room of this process and send the numbers to the developers
 * who have POG open. Call it once, before the server listens, with the `Room`
 * class your own rooms extend. Returns a function that undoes it.
 */
export function monitorColyseus(RoomClass: { prototype: any }, options: MonitorOptions = {}): () => void {
  const proto = RoomClass?.prototype;
  const missing = REQUIRED.filter((name) => typeof proto?.[name] !== "function");
  if (missing.length > 0) {
    throw new Error(`monitorColyseus: pass the Room class of Colyseus 0.16 to 0.18 (no ${missing.join(", ")} on what it got)`);
  }
  // Nobody could be let in, so leave Colyseus exactly as it is.
  if (!options.allow && process.env.NODE_ENV === "production") return () => {};
  const allow = options.allow ?? (() => true);
  const allStats = new WeakMap<object, RoomStats>();
  /** Rooms someone has joined. One whose `onCreate` failed never gets here. */
  const live = new Set<RoomStats>();
  const roomOf = new WeakMap<object, RoomStats>();
  const watchers = new Map<ClientLike, { stats: RoomStats; until: number }>();
  const undo: Array<() => void> = [];
  let refusalLogged = false;

  const statsOf = (room: Room): RoomStats => {
    let stats = allStats.get(room);
    if (!stats) allStats.set(room, stats = new RoomStats(room));
    return stats;
  };
  const patch = (target: any, name: string, wrap: (original: Fn) => Fn): void => {
    undo.push(patchMethod<any, any>(target, name, wrap as any));
  };

  // ── who is watching ───────────────────────────────────────────────────────

  let process_: ProcessStats | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let windowStart = 0;
  /** The last frame sent, and its type. */
  let lastFrame: unknown = null;
  let lastType = "";

  const start = (): void => {
    live.forEach((stats) => stats.reset());
    process_ = new ProcessStats();
    windowStart = performance.now();
    profiler.active = true;
    timer = realSetInterval(sendSnapshots, SNAPSHOT_MS);
    timer.unref?.();
  };
  const stop = (): void => {
    profiler.active = false;
    clearInterval(timer);
    process_?.stop();
    process_ = null;
    watchers.clear();
  };

  const watch = (client: ClientLike, stats: RoomStats): void => {
    if (!allow(client, stats.room)) {
      watchers.delete(client);
      if (!refusalLogged) {
        refusalLogged = true;
        console.warn("[POG-server] A client asked for the server's numbers and was refused. "
          + "To let your developers in, pass monitorColyseus(Room, { allow: (client, room) => ... }).");
      }
      return;
    }
    watchers.set(client, { stats, until: performance.now() + WATCH_EXPIRES_MS });
    if (!process_) start();
  };

  const sendSnapshots = (): void => {
    const now = performance.now();
    watchers.forEach((w, client) => { if (now > w.until) watchers.delete(client); });
    if (watchers.size === 0) return stop();

    const windowMs = now - windowStart;
    windowStart = now;
    const rooms = [...live].map((stats) => stats.summary(windowMs)).sort((a, b) => b.busyPct - a.busyPct);
    const base = {
      v: POG_PROTOCOL_VERSION,
      windowMs,
      process: {
        ...process_!.sample(windowMs), rooms: rooms.length, clients: rooms.reduce((n, r) => n + r.clients, 0),
      },
      rooms: rooms.slice(0, MAX_ROOMS),
    };
    const details = new Map<RoomStats, RoomDetail>();
    watchers.forEach(({ stats }, client) => {
      let room = details.get(stats);
      if (!room) details.set(stats, room = stats.detail(windowMs));
      try {
        client.send(POG_MESSAGE, { ...base, room } satisfies ServerSnapshot);
      } catch {
        watchers.delete(client); // its socket is gone
      }
    });
    live.forEach((stats) => stats.reset());
    lastFrame = null;
  };

  // ── the simulation loop ───────────────────────────────────────────────────

  /**
   * Colyseus starts its loop with a plain setInterval whose callback runs the
   * clock's timers and then the game's step. Standing in for setInterval during
   * that one synchronous call is the way to time the whole tick.
   */
  const realSetInterval = globalThis.setInterval;
  const patchLoop = (name: string): void => patch(proto, name, (original) => function (this: Room, ...args: any[]) {
    const stats = statsOf(this);
    const outer: Fn = globalThis.setInterval;
    stats.budgetMs = 0;
    (globalThis as any).setInterval = (fire: Fn, ms: number, ...rest: any[]) => {
      stats.budgetMs = ms;
      return outer(() => {
        const level = profiler.enter(stats, "simulation");
        try {
          fire();
        } finally {
          if (level >= 0) stats.tick(profiler.exit(level));
        }
      }, ms, ...rest);
    };
    try {
      return original.apply(this, args);
    } finally {
      (globalThis as any).setInterval = outer;
    }
  });
  // 0.18 renamed setSimulationInterval and forwards the old name to the new one.
  patchLoop(typeof proto.setTimestep === "function" ? "setTimestep" : "setSimulationInterval");
  if (typeof proto.setFixedTimestep === "function") patchLoop("setFixedTimestep");

  // Before onCreate, so timers and handlers made there are named too.
  patch(proto, "__init", (original) => function (this: Room, ...args: any[]) {
    const result = original.apply(this, args);
    const stats = statsOf(this);
    for (const method of ["setInterval", "setTimeout"]) {
      const schedule = this.clock[method];
      this.clock[method] = function (this: unknown, fn: Fn, ms: number, ...rest: any[]) {
        const name = `timer: ${fn.name || (method === "setInterval" ? `every ${ms} ms` : "timeouts")}`;
        return schedule.call(this, (...a: any[]) => {
          const level = profiler.enter(stats, name);
          try {
            return fn(...a);
          } finally {
            profiler.exit(level);
          }
        }, ms, ...rest);
      };
    }
    return result;
  });

  patch(proto, "broadcastPatch", (original) => function (this: Room) {
    if (!profiler.active) return original.call(this);
    return profiler.run(statsOf(this), "state patch", () => original.call(this));
  });

  // ── messages in ───────────────────────────────────────────────────────────

  let frameBytes = 0;
  const wrapHandler = (stats: RoomStats, registered: string | number, fn: Fn): Fn => {
    const anyType = registered === "*";
    const fixedName = `message: ${registered}`;
    return function (this: unknown, ...args: any[]) {
      if (!profiler.active) return fn.apply(this, args);
      const type = String(anyType ? args[1] : registered);
      stats.messagesIn.add(type, frameBytes);
      const level = profiler.enter(stats, anyType ? `message: ${type}` : fixedName);
      try {
        return fn.apply(this, args);
      } finally {
        profiler.exit(level);
      }
    };
  };
  for (const name of ["onMessage", "onMessageBytes"]) {
    if (typeof proto[name] !== "function") continue;
    // (type, handler) or (type, schema, handler)
    patch(proto, name, (original) => function (this: Room, type: string | number, ...rest: any[]) {
      const at = typeof rest[1] === "function" ? 1 : 0;
      if (typeof rest[at] === "function") rest[at] = wrapHandler(statsOf(this), type, rest[at]);
      return original.call(this, type, ...rest);
    });
  }

  patch(proto, "_onMessage", (original) => function (this: Room, client: ClientLike, data: Uint8Array) {
    if (data && isWatchFrame(data)) return watch(client, statsOf(this));
    if (!profiler.active || !data) return original.call(this, client, data);
    const stats = statsOf(this);
    stats.bytesIn += frameBytes = data.length;
    const code = data[0] & CODE_MASK;
    if (code === ROOM_INPUT_RELIABLE || code === ROOM_INPUT_UNRELIABLE) stats.messagesIn.add("(input)", data.length);
    return profiler.run(stats, "receive messages", () => original.call(this, client, data));
  });

  // ── messages out ──────────────────────────────────────────────────────────

  const patchedSenders = new WeakSet<object>();
  /** Every frame to a client goes through its `raw`, which lives on the transport's client class. */
  const patchSender = (client: ClientLike): void => {
    let owner: any = client;
    while (owner && !Object.prototype.hasOwnProperty.call(owner, "raw")) owner = Object.getPrototypeOf(owner);
    if (!owner || patchedSenders.has(owner)) return;
    patchedSenders.add(owner);
    patch(owner, "raw", (original) => function (this: ClientLike, data: Uint8Array, opts: unknown, cb: unknown) {
      const stats = profiler.active && data ? roomOf.get(this) : undefined;
      if (stats) {
        // A broadcast is one buffer sent to every client: read its type once.
        if (data !== lastFrame) {
          lastFrame = data;
          lastType = frameType(data);
        }
        if (lastType !== POG_MESSAGE) {
          stats.bytesOut += data.length;
          stats.messagesOut.add(lastType, data.length);
        }
      }
      return original.call(this, data, opts, cb);
    });
  };

  patch(proto, "_onJoin", (original) => function (this: Room, client: ClientLike, ...rest: any[]) {
    const stats = statsOf(this);
    if (!live.has(stats)) {
      live.add(stats);
      (this as any)._events.once("dispose", () => live.delete(stats));
    }
    roomOf.set(client, stats);
    patchSender(client);
    return original.call(this, client, ...rest);
  });

  return () => {
    stop();
    for (const fn of undo.splice(0).reverse()) fn();
  };
}
