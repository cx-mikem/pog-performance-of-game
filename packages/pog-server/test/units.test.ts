import { describe, expect, it, vi } from "vitest";
import { frameType } from "../src/frameType";
import { measure, monitorColyseus } from "../src/monitorColyseus";
import { Profiler } from "../src/Profiler";
import { isWatchFrame, WATCH_FRAME } from "../src/protocol";
import { RoomStats } from "../src/RoomStats";
import { Table } from "../src/Table";

const newStats = (): RoomStats => new RoomStats({ roomId: "r1", roomName: "arena", clients: [] });

describe("Profiler", () => {
  it("splits nested time so the parts add up to the whole", () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const p = new Profiler(), stats = newStats();
    p.active = true;
    p.run(stats, "tick", () => {
      now += 2;
      p.run(stats, "ai", () => { now += 5; p.run(stats, "paths", () => { now += 3; }); });
      now += 2;
    });
    vi.restoreAllMocks();
    expect(stats.sections.top(9).map((r) => [r.name, r.total])).toEqual([["ai", 5], ["tick", 4], ["paths", 3]]);
    expect(stats.busyMs).toBe(12);
  });

  it("closes a part whose code throws", () => {
    const p = new Profiler(), stats = newStats();
    p.active = true;
    expect(() => p.run(stats, "tick", () => { throw new Error("x"); })).toThrow("x");
    expect(p.room).toBeNull();
  });
});

describe("Table", () => {
  it("cannot be grown without end by names a client chose", () => {
    const t = new Table();
    for (let i = 0; i < 5000; i++) t.add(`type-${i}`, 1);
    t.add("y".repeat(10000), 1);
    expect(t.top(9999).length).toBeLessThanOrEqual(201);
    expect(t.top(1)[0]).toMatchObject({ name: "(other)", total: 4801 });
  });

  it("starts each window at zero", () => {
    const t = new Table();
    t.add("a", 3);
    t.reset();
    expect(t.top(9)).toEqual([]);
    t.add("a", 1);
    expect(t.top(9)[0]).toMatchObject({ count: 1, total: 1, worst: 1 });
  });
});

describe("frames", () => {
  it("reads the type of a message", () => {
    const text = (s: string): number[] => [...Buffer.from(s)];
    expect(frameType(Uint8Array.of(13, 0xa3, ...text("hit"), 1))).toBe("hit");
    expect(frameType(Uint8Array.of(17, 0xd9, 40, ...text("x".repeat(40))))).toBe("x".repeat(40));
    expect(frameType(Uint8Array.of(13, 7))).toBe("7");
    expect(frameType(Uint8Array.of(15 | 0x80, 1))).toBe("(state patch)");
  });

  it("tells a request to watch from a plain ping", () => {
    expect(isWatchFrame(WATCH_FRAME)).toBe(true);
    expect(isWatchFrame(Uint8Array.of(18))).toBe(false);
  });
});

it("measure() runs the code when nothing is being measured", () => {
  expect(measure("ai", () => 7)).toBe(7);
});

it("says what to pass when it gets the wrong class", () => {
  expect(() => monitorColyseus(class {} as any)).toThrow(/Room class of Colyseus/);
});
