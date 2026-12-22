import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { RoomDetail, ServerSnapshot } from "../../pog-server/src/protocol";
import { attachColyseus, Pog } from "../src/index";

let pog: Pog;
let frame: FrameRequestCallback;
let now = 0;
const redraw = (): void => { now += 1000; frame(now); };
const text = (sel: string): string => document.querySelector<HTMLElement>(sel)?.textContent ?? "";

const snapshot = (tickMs: number, over: Partial<ServerSnapshot["process"]> = {}): ServerSnapshot => {
  const room: RoomDetail = {
    id: "r1", name: "arena", clients: 3, busyPct: tickMs * 2, bytesIn: 100, bytesOut: 2048,
    tick: { meanMs: tickMs, worstMs: tickMs + 1, hz: 20, targetHz: 20, budgetMs: 50 },
    sections: [{ name: "creatures", ms: tickMs * 18, calls: 20, worstMs: tickMs }, { name: "simulation", ms: 4, calls: 20, worstMs: 1 }],
    messagesIn: [{ type: "<img src=x>", count: 2, bytes: 100 }],
    messagesOut: [{ type: "(state patch)", count: 60, bytes: 2048 }],
  };
  return {
    v: 1, windowMs: 1000, room, rooms: [room],
    process: { pid: 1, uptimeS: 9, loopPct: 30, stallMs: 2, cpuPct: 30, gcMs: 1, heapMb: 50, rssMb: 90, rooms: 1, clients: 3, ...over },
  };
};

function fakeRoom() {
  const handlers = new Map<string, (m: any) => void>();
  return {
    sent: [] as Uint8Array[],
    connection: { isOpen: true, send(data: Uint8Array): void { room.sent.push(data); } },
    send(): void {},
    onLeave: Object.assign(() => {}, { remove: () => {} }),
    onMessage(type: string, cb: (m: any) => void) { handlers.set(type, cb); return () => handlers.delete(type); },
    receive(s: ServerSnapshot): void { handlers.get("pog:server")?.(s); },
  };
}
let room: ReturnType<typeof fakeRoom>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => { frame = cb; return 1; });
  now = 0;
  room = fakeRoom();
  pog = new Pog({ defaultTab: "server" }).start();
});
afterEach(() => { pog.destroy(); vi.useRealTimers(); vi.restoreAllMocks(); });

it("asks only while the overlay is open, and keeps asking", () => {
  const detach = attachColyseus(room, pog);
  vi.advanceTimersByTime(20000);
  expect(room.sent).toHaveLength(0);
  pog.show();
  vi.advanceTimersByTime(11000);
  expect(room.sent.length).toBe(3);
  expect(room.sent[0][0]).toBe(18); // a PING: any other frame could get the player kicked
  detach();
  vi.advanceTimersByTime(20000);
  expect(room.sent.length).toBe(3);
});

it("explains itself with no room, while waiting, and when nobody answers", () => {
  pog.show();
  expect(text(".pog-empty-card .title")).toBe("No server attached");
  attachColyseus(room, pog);
  vi.advanceTimersByTime(600);
  redraw();
  expect(text(".pog-empty-card .title")).toBe("Asking the server…");
  vi.advanceTimersByTime(4000);
  redraw();
  expect(text(".pog-empty-card .title")).toBe("The server does not answer");
});

it("shows the numbers, the verdict and the strip, with names as text", () => {
  attachColyseus(room, pog);
  pog.show();
  room.receive(snapshot(8));
  redraw();
  expect(text(".pog-verdict b")).toBe("Keeping up");
  expect(text(".pog-half.server b")).toBe("8.0 of 50 ms");
  expect(text(".pog-bar-row .name")).toBe("creatures");
  expect(document.querySelectorAll(".pog-root img")).toHaveLength(0);

  for (let i = 0; i < 5; i++) room.receive(snapshot(70));
  redraw();
  expect(text(".pog-verdict b")).toBe("Falling behind");
  expect(text(".pog-verdict span")).toContain("creatures");

  vi.advanceTimersByTime(4000);
  redraw();
  expect(text(".pog-verdict b")).toBe("No answer");
});

it("blames another room when that is what fills the process", () => {
  const s = snapshot(8, { loopPct: 97 });
  s.rooms = [{ ...s.room, id: "r2", name: "dungeon", busyPct: 80 }, s.room];
  pog.server.ingest(s);
  expect(pog.server.health()).toMatchObject({ level: "bad", title: "Process is full" });
  expect(pog.server.health()!.reason).toContain("dungeon r2");
});

it("puts the server in the export", () => {
  expect(pog.exportSession().server).toBeNull();
  pog.server.ingest(snapshot(8));
  pog.flush(performance.now() + 200);
  expect(pog.exportSession().server!.last.room.id).toBe("r1");
  expect(pog.exportSession().server!.series.tickMs[0].v).toBe(8);
});
