import { afterEach, describe, expect, it, vi } from "vitest";
import { attachColyseus, attachWebSocket, Pog, SampleRing, Series, stringifySession } from "../src/index";
import { patchMethod } from "../src/core/patch";

afterEach(() => vi.restoreAllMocks());

const values = (s: Series): number[] => s.samples.toArray().map((x) => x.v);

describe("SampleRing", () => {
  it("keeps the newest samples in order", () => {
    const r = new SampleRing(3);
    for (let i = 1; i <= 5; i++) r.push(i * 10, i);
    expect(r.toArray()).toEqual([{ t: 30, v: 3 }, { t: 40, v: 4 }, { t: 50, v: 5 }]);
    expect(r.last()).toBe(5);
  });
});

describe("Series", () => {
  const bucket = (aggregate: Series["aggregate"], records: number[]): number[] => {
    const s = new Series("s", "", aggregate);
    records.forEach((v, i) => s.record(v, i, 100));
    s.flush(100);
    s.flush(200); // an empty bucket
    return values(s);
  };

  it("does not plot zeros for buckets with no reading", () => {
    expect(bucket("last", [1, 7])).toEqual([7]);
    expect(bucket("mean", [2, 4])).toEqual([3]);
    expect(bucket("max", [-5, -2, -9])).toEqual([-2]);
  });

  it("plots zeros when nothing was sent", () => {
    expect(bucket("sum", [5, 7])).toEqual([12, 0]);
    expect(bucket("rate", [5, 7])).toEqual([120, 0]);
  });

  it("does not turn a sliver of a bucket into a huge rate", () => {
    const s = new Series("bytes", "B/s", "rate");
    s.record(10, 0, 100);
    s.record(10, 101, 100); // closes the first bucket
    s.flush(102); // the flush loop arrives 1 ms later
    s.flush(201);
    expect(values(s).every((v) => v <= 101)).toBe(true);
    expect(values(s)).toHaveLength(2);
  });
});

describe("patchMethod", () => {
  it("puts an inherited method back by removing its own", () => {
    class A { go(): number { return 1; } }
    const a = new A();
    const undo = patchMethod(a, "go", (go) => () => go.call(a) + 1);
    expect(a.go()).toBe(2);
    undo();
    expect(Object.keys(a)).toEqual([]);
    expect(a.go()).toBe(1);
  });

  it("leaves a later wrapper in place and goes quiet", () => {
    const o = { go: () => 1 };
    let counted = 0;
    const undo = patchMethod(o, "go", (go, isActive) => () => { if (isActive()) counted++; return go(); });
    const ours = o.go;
    const theirs = (): number => ours() + 10;
    o.go = theirs;
    undo();
    expect(o.go).toBe(theirs);
    expect(o.go()).toBe(11);
    expect(counted).toBe(0);
  });
});

describe("Pog", () => {
  it("keeps a default when an option is passed as undefined", () => {
    const pog = new Pog({ title: undefined, startVisible: true }).start();
    expect(document.querySelector(".pog-title")?.textContent).toBe("POG");
    pog.destroy();
  });

  it("toggles on the hotkey, but not while typing, and stops after destroy", () => {
    const pog = new Pog().start();
    const shown = (): number => document.querySelectorAll('[data-testid="pog-overlay"]').length;
    const press = (target: EventTarget): void => {
      target.dispatchEvent(new KeyboardEvent("keydown", { key: "`", bubbles: true }));
    };
    const input = document.body.appendChild(document.createElement("input"));
    press(input);
    expect(shown()).toBe(0);
    press(document.body);
    expect(shown()).toBe(1);
    pog.destroy();
    expect(shown()).toBe(0);
    press(document.body);
    expect(shown()).toBe(0);
    input.remove();
  });

  it("exports what the caller put in, even when it cannot be serialised", () => {
    const pog = new Pog();
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    pog.recordMessage("in", "snapshot", 3, new Uint8Array(3));
    pog.recordMessage("in", "bad", 1, cycle);
    pog.markEvent("tick", { n: 1n, ok: 2 });
    pog.entities.register("a", { kind: "player", sprite: cycle }).recordReconcile(2);
    const out = JSON.parse(stringifySession(pog.exportSession()));
    expect(out.messages.map((m: any) => m.payload)).toEqual(["[binary 3 B]", "[not serialisable]"]);
    expect(out.events[0].data).toEqual({ n: "[not serialisable]", ok: 2 });
    expect(out.entities[0].meta).toEqual({ kind: "player", sprite: "[not serialisable]" });
    expect(out.entities[0].events[0].type).toBe("reconcile");
  });
});

describe("objects", () => {
  it("measures speed per second and drops a Three.js object that left the scene", () => {
    const pog = new Pog();
    const boss = { visible: true, parent: {} as object | null, matrixWorld: { elements: new Array(16).fill(0) } };
    const t = pog.objects.attach(boss, { label: "boss" });
    pog.flush(1000);
    boss.matrixWorld.elements[14] = 5;
    pog.flush(1500);
    pog.flush(2000);
    expect(Math.max(...t.metrics.get("speed")!.samples.toArray().map((s) => s.v))).toBe(10);
    boss.parent = null;
    pog.flush(2100);
    expect(pog.objects.size()).toBe(0);
  });
});

describe("adapters", () => {
  const fakeSocket = () => Object.assign(new EventTarget(), { send: vi.fn() });

  it("Colyseus: counts sends by type and real bytes, and undoes everything", () => {
    const leave = new Set<unknown>();
    const ws = fakeSocket();
    const send = vi.fn();
    const room = {
      send,
      onMessage: vi.fn(),
      onLeave: Object.assign((cb: unknown) => leave.add(cb), { remove: (cb: unknown) => { leave.delete(cb); } }),
      connection: { transport: { ws } },
    };
    const pog = new Pog();
    const detach = attachColyseus(room, pog);
    room.send("move", { x: 1 });
    ws.send(new Uint8Array(20));
    ws.dispatchEvent(new MessageEvent("message", { data: new ArrayBuffer(50) }));
    expect(send).toHaveBeenCalledWith("move", { x: 1 });
    expect(pog.globals.list().map((s) => s.name)).toEqual(["msg/move/out", "bytesOut", "bytesIn"]);
    // Only the server tab's own message. A "*" handler would silence the SDK's warnings.
    expect(room.onMessage.mock.calls.map(([type]) => type)).toEqual(["pog:server"]);
    detach();
    expect(room.send).toBe(send);
    expect(leave.size).toBe(0);
  });

  it("WebSocket: names the channel in both directions", () => {
    const ws = fakeSocket();
    const pog = new Pog();
    attachWebSocket(ws as unknown as WebSocket, pog, { channelOf: (d) => JSON.parse(d).type });
    ws.send('{"type":"input"}');
    ws.dispatchEvent(new MessageEvent("message", { data: '{"type":"state"}' }));
    expect(pog.messages.toArray().map((m) => [m.dir, m.channel, m.bytes])).toEqual([["out", "input", 16], ["in", "state", 16]]);
  });
});
