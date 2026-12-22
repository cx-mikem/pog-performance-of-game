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

  it("caps the rows it lays out", () => {
    for (let i = 0; i < 250; i++) pog.entities.register(`e${i}`);
    open("entities");
    expect($$(".pog-row")).toHaveLength(200);
    expect($$(".pog-body .pog-empty")[0].textContent).toContain("50 more");
  });
});
