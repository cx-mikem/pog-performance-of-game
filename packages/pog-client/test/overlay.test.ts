import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Pog, type PogTab } from "../src/index";

let pog: Pog;
let frame: FrameRequestCallback;
let now = 0;

/** One overlay redraw. */
const redraw = (): void => { now += 1000; pog.flush(performance.now() + now); frame(now); };
const $$ = (sel: string): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(sel));
const open = (tab: PogTab): void => { $$(`[data-tab="${tab}"]`)[0].click(); };

beforeEach(() => {
  now = 0;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => { frame = cb; return 1; });
  pog = new Pog({ startVisible: true }).start();
});
afterEach(() => { pog.destroy(); vi.restoreAllMocks(); });

describe("overlay", () => {
  it("keeps a row's element between redraws, so a click is not lost", () => {
    pog.track("rtt", 40);
    open("global");
    const row = $$(".pog-row")[0];
    redraw();
    expect($$(".pog-row")[0]).toBe(row);
    row.click();
    expect(row.classList.contains("selected")).toBe(true);
    expect($$(".pog-detail h4")[0].textContent).toBe("rtt");
  });

  it("shows ids from other players as text, whole", () => {
    const id = 'room:7:<img src=x onerror="x">';
    pog.entities.register(id, { kind: "<b>p</b>" }).recordServerPosition(1, 2);
    open("entities");
    $$(".pog-row")[0].click();
    expect($$(".pog-root img, .pog-root b b").length).toBe(0);
    expect($$(".pog-detail h4")[0].textContent).toBe(`entity ${id}`);
  });

  it("drops the row and the detail of an entity that left", () => {
    pog.entities.register("a").recordServerPosition(1, 2);
    pog.entities.register("b");
    open("entities");
    $$('[data-key="a"]')[0].click();
    pog.entities.unregister("a");
    redraw();
    expect($$(".pog-row").map((r) => r.dataset.key)).toEqual(["b"]);
    expect($$(".pog-detail")[0].textContent).toBe("select a row to inspect");
  });

  it("draws every tab, empty and filled", () => {
    const tabs: PogTab[] = ["scenes", "culling", "entities", "objects", "global"];
    for (const tab of tabs) { open(tab); expect($$(".pog-empty-card")).toHaveLength(1); }
    pog.culling.sample("World", { visible: 10, processed: 40, byKind: { mesh: { visible: 10, processed: 40 } } });
    open("culling");
    expect($$(".pog-cull-rate")[0].textContent).toBe("75% culled");
    expect($$(".pog-cull-card .pog-row .val")[0].textContent).toBe("10/40");
  });

  it("an empty tab does not ask to select a row", () => {
    open("entities");
    expect($$(".pog-detail")[0].style.display).toBe("none");
    pog.entities.register("a");
    redraw();
    expect($$(".pog-detail")[0].style.display).toBe("");
  });

  it("the examples in the empty tabs run, on this object as on the hook", () => {
    const boss = { x: 1, y: 2, visible: true };
    const players = new Map([["p1", { id: "p1", serverX: 3, serverY: 4, sprite: { x: 0, y: 0 } }]]);
    const names = { pog, players, boss, rttMs: 40, visibleEntities: [1], allEntities: [1, 2] };
    for (const tab of ["culling", "entities", "objects", "global"] as const) {
      open(tab);
      const code = $$(".pog-empty-card code")[0].textContent!;
      new Function(...Object.keys(names), code)(...Object.values(names));
      redraw();
      expect($$(".pog-empty-card"), tab).toHaveLength(0);
    }
    open("entities");
    expect($$(".pog-row .val")[0].textContent).toBe("5");
  });

  it("follows the game's list while open: rows come, go, and are not read when closed", () => {
    type E = { id: string; x: number; shown: number; still?: boolean };
    const list: E[] = [{ id: "a", x: 0, shown: 0 }, { id: "rock", x: 0, shown: 0, still: true }];
    let reads = 0;
    const undo = pog.entities.from(() => { reads++; return list; }, (e) =>
      (e.still ? null : { id: e.id, kind: "player", x: e.x, y: 0, shownX: e.shown, shownY: 0 }));
    open("entities");
    pog.flush(1000);
    list[0].x = 50;
    pog.flush(1100);
    pog.flush(1200); // no news from the server in between: not a speed of 0
    list[0].x = 100;
    pog.flush(1300);
    pog.flush(1400);
    expect(pog.entities.get("a")!.metrics.get("predictionError")!.samples.last()).toBe(100);
    expect(pog.entities.get("a")!.metrics.get("speed")!.stats().min).toBeGreaterThan(200);
    expect(pog.entities.list().map((e) => e.id)).toEqual(["a"]);
    for (let i = 0; i < 249; i++) list.push({ id: `e${i}`, x: 0, shown: 0 });
    redraw();
    expect($$(".pog-row")).toHaveLength(200);
    expect($$(".pog-body .pog-empty")[0].textContent).toBe("50 more not followed");
    list.length = 0;
    redraw();
    expect($$(".pog-row")).toHaveLength(0);
    pog.hide();
    const before = reads;
    pog.flush();
    expect(reads).toBe(before);
    undo();
  });

  it("a list that throws is dropped, and the rest goes on", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    pog.entities.from(() => { throw new Error("boom"); }, () => null);
    pog.track("rtt", 1);
    pog.flush();
    pog.flush();
    expect(error).toHaveBeenCalledTimes(1);
    expect(pog.globals.get("rtt")!.samples.size).toBeGreaterThan(0);
  });

  it("caps the rows it lays out", () => {
    for (let i = 0; i < 250; i++) pog.entities.register(`e${i}`);
    open("entities");
    expect($$(".pog-row")).toHaveLength(200);
    expect($$(".pog-body .pog-empty")[0].textContent).toContain("50 more");
  });
});
