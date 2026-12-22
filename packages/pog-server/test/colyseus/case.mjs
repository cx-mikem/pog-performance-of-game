// One Colyseus version: a server with known costs, real clients, and POG's numbers against them.
import { createRequire } from "node:module";
import { join } from "node:path";
import { measure, monitorColyseus } from "../../dist/index.js";
import { attachColyseus, Pog } from "../../../pog-client/dist/index.js";

const [dir, sdkName, port] = process.argv.slice(2);
const require = createRequire(join(dir, "x.js"));
const { Server, Room } = require("@colyseus/core");
const { WebSocketTransport } = require("@colyseus/ws-transport");
const { Schema, defineTypes } = require("@colyseus/schema");
const { Client } = require(sdkName);

let failed = 0;
const check = (name, ok, got) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `: ${JSON.stringify(got)}`}`);
};
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const spin = (ms) => { const end = performance.now() + ms; while (performance.now() < end); };
const until = async (what, ms = 6000) => {
  for (const end = performance.now() + ms; performance.now() < end; await sleep(20)) if (what()) return true;
  return false;
};

class State extends Schema { constructor() { super(); this.n = 0; } }
defineTypes(State, { n: "number" });

// The game times itself, so a slow machine cannot make a right number look wrong.
const truth = { creatures: 0, regen: 0, hit: 0, step: 0, steps: 0 };
const timed = (key, fn) => { const t = performance.now(); fn(); truth[key] += performance.now() - t; };

let load = 6;
class Arena extends Room {
  onCreate() {
    if (this.state === undefined || this.setState) this.setState ? this.setState(new State()) : (this.state = new State());
    this.setSimulationInterval(() => {
      truth.steps++;
      timed("step", () => {
        this.state.n++;
        spin(1);
        measure("creatures", () => timed("creatures", () => spin(load)));
      });
    }, 50);
    this.clock.setInterval(function regen() { timed("regen", () => spin(4)); }, 200);
    this.onMessage("hit", (client, m) => timed("hit", () => { spin(2); client.send("hit:ok", m); }));
    this.onMessage("*", () => {});
    this.clock.setInterval(() => this.broadcast("tickets", { text: "x".repeat(200) }), 100);
  }
  async onDrop(client) { try { await this.allowReconnection(client, 5); } catch { /* gone */ } }
}
class Quiet extends Room {
  onCreate() { this.setState ? this.setState(new State()) : (this.state = new State()); }
}

/** A stand-in for the overlay: the part of Pog the adapter writes to, without a browser. */
const newPog = () => { const pog = new Pog(); pog.visible = true; return pog; };

// ── before the monitor: a server that does not run POG-server ─────────────────
const server = new Server({ transport: new WebSocketTransport(), greet: false });
server.define("arena", Arena);
server.define("quiet", Quiet);
await server.listen(Number(port));
const client = new Client(`ws://localhost:${port}`);
{
  const room = await client.joinOrCreate("quiet");
  let left = null;
  room.onLeave((code) => { left = code; });
  const pog = newPog();
  const detach = attachColyseus(room, pog);
  await sleep(1500);
  check("a server without POG-server does not drop a client that asks", left === null, left);
  check("and the tab says it is waiting", pog.server.status() === "waiting", pog.server.status());
  detach();
  await room.leave();
}

let allowed = true;
const stop = monitorColyseus(Room, { allow: () => allowed });
const room = await client.joinOrCreate("arena");
const other = await new Client(`ws://localhost:${port}`).joinOrCreate("arena");
const lobby = await client.create("quiet");
for (const r of [room, other]) for (const t of ["hit:ok", "tickets"]) r.onMessage(t, () => {});

// Ground truth for bytes out: what both sockets of the arena received.
const wire = { bytes: 0 };
for (const r of [room, other]) {
  const { ws } = r.connection.transport;
  ws.addEventListener("message", (e) => {
    const data = new Uint8Array(e.data);
    if (!Buffer.from(data).includes("pog:server")) wire.bytes += data.length;
  });
}

const pog = newPog();
let detach = attachColyseus(room, pog);
const snapshots = [];
const ingest = pog.server.ingest.bind(pog.server);
pog.server.ingest = (s) => { snapshots.push({ s, wire: wire.bytes, truth: { ...truth } }); ingest(s); };
check("numbers arrive", await until(() => snapshots.length >= 2), snapshots.length);

const HITS = 40;
const from = snapshots.length;
for (let i = 0; i < HITS; i++) { room.send("hit", { i }); await sleep(50); }
await until(() => snapshots.length >= from + 4);
const seen = snapshots.slice(from);
const sum = (f) => seen.reduce((n, { s }) => n + f(s) * (s.windowMs / 1000), 0);
const seconds = sum(() => 1);
const section = (name) => sum((s) => s.room.sections.find((x) => x.name === name)?.ms ?? 0) / seconds;

const real = {};
for (const key in truth) real[key] = seen.at(-1).truth[key] - snapshots[from - 1].truth[key];
/** Within 4%, plus one call at the window's edge. */
const agrees = (got, want, edge) => near(got, want, want * 0.04 + edge);

const s = seen.at(-1).s;
const hz = sum((x) => x.room.tick.hz) / seconds, tickMs = sum((x) => x.room.tick.meanMs) / seconds;
check("the loop's budget is its interval", s.room.tick.budgetMs === 50 && s.room.tick.targetHz === 20, s.room.tick);
check("tick rate", near(hz, 20, 1.5), hz);
check("tick time holds the step and the clock's timers", near(tickMs, (real.step + real.regen) / real.steps, 0.5), [tickMs, real]);
check("measure() has its own row", agrees(section("creatures") * seconds, real.creatures, 8), [section("creatures") * seconds, real]);
check("the rest of the step is without it", agrees(section("simulation") * seconds, real.step - real.creatures, 12), [section("simulation") * seconds, real]);
check("a named timer has its own row", agrees(section("timer: regen") * seconds, real.regen, 5), [section("timer: regen") * seconds, real]);
check("an unnamed timer shows its interval", s.room.sections.some((x) => x.name === "timer: every 100 ms"), s.room.sections);
const parts = s.room.sections.reduce((n, x) => n + x.ms, 0);
check("the parts add up to the room's busy time", near(parts / 10, s.room.busyPct, 0.2), [parts / 10, s.room.busyPct]);

const hits = Math.round(sum((x) => x.room.messagesIn.find((m) => m.type === "hit")?.count ?? 0));
check("messages in are counted by type", hits === HITS, hits);
check("a handler's time is counted", agrees(section("message: hit") * seconds, real.hit, 4), [section("message: hit") * seconds, real]);
const replies = Math.round(sum((x) => x.room.messagesOut.find((m) => m.type === "hit:ok")?.count ?? 0));
check("messages out are counted by type", replies === HITS, replies);
const casts = sum((x) => x.room.messagesOut.find((m) => m.type === "tickets")?.count ?? 0) / seconds;
check("a broadcast counts once per client", near(casts, 20, 2.5), casts);
check("state patches are a row", s.room.messagesOut.some((m) => m.type === "(state patch)"), s.room.messagesOut);
check("POG's own messages are left out", !s.room.messagesOut.some((m) => m.type.startsWith("pog:")), s.room.messagesOut);
const out = sum((x) => x.room.bytesOut), onWire = snapshots.at(-1).wire - snapshots[from - 1].wire;
check("bytes out match what the sockets received (within 3%)", near(out, onWire, onWire * 0.03), [out, onWire]);

check("every room of the process is listed", s.process.rooms === 2 && s.process.clients === 3, s.process);
check("a room without a loop has no tick", s.rooms.find((r) => r.id === (lobby.roomId ?? lobby.id))?.tick === null, s.rooms);
check("process busy covers the room", s.process.loopPct >= s.room.busyPct && s.process.loopPct < 60, [s.process.loopPct, s.room.busyPct]);
check("healthy verdict", pog.server.health().level === "ok", pog.server.health());

load = 70;
await sleep(6500);
const bad = pog.server.health();
check("overload verdict names the cause", bad.title === "Falling behind" && bad.reason.includes("creatures"), bad);
check("a long tick shows as a stall", snapshots.at(-1).s.process.stallMs > 40, snapshots.at(-1).s.process.stallMs);
load = 6;

if (Room.prototype.onReconnect !== undefined || sdkName === "@colyseus/sdk") {
  const before = snapshots.length;
  room.connection.transport.ws.close(4010);
  check("numbers come back after a reconnect", await until(() => snapshots.length >= before + 3, 12000), snapshots.length - before);
}

// Closing the overlay: the server must stop by itself.
pog.visible = false;
await sleep(13500);
const quiet = snapshots.length;
await sleep(1500);
check("the server stops once nobody asks", snapshots.length === quiet, snapshots.length - quiet);
pog.visible = true;
check("and starts again", await until(() => snapshots.length > quiet, 4000));

detach();
allowed = false;
const refused = newPog();
detach = attachColyseus(other, refused);
await sleep(2500);
check("allow() keeps a client out", refused.server.last === null, refused.server.last);
detach();

stop();
let after = 0;
other.onMessage("hit:ok", () => { after++; });
other.send("hit", {});
check("the game still works after the monitor is removed", await until(() => after > 0, 2000));
process.exit(failed ? 1 : 0);
