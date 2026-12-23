import type { MetricsRegistry, Series } from "../core/MetricsRegistry";
import type { CullingInspector, TrackedCulling } from "../inspectors/CullingInspector";
import type { EntityInspector } from "../inspectors/EntityInspector";
import type { ObjectInspector } from "../inspectors/ObjectInspector";
import type { SceneInspector } from "../inspectors/SceneInspector";
import type { ServerInspector } from "../inspectors/ServerInspector";
import { el, formatNumber, KeyedViews } from "./dom";
import { HealthStrip, ServerPanel } from "./serverViews";
import { STYLES } from "./styles";
import { CullCard, RowView, SeriesView, type RowModel } from "./views";

export type PogTab = "scenes" | "culling" | "entities" | "objects" | "global" | "server";

const TABS: readonly PogTab[] = ["scenes", "culling", "entities", "objects", "global", "server"];
const DRAW_INTERVAL_MS = 200;
const POSITION_KEY = "pog-overlay-position";
/** Rows past this are left out: laying out thousands would slow the game being measured. */
const MAX_ROWS = 200;

/** Shown first in a scene's detail; the rest follow in the order they were first recorded. */
const LEADING_SERIES = ["fps", "frameMs", "frameMsWorst", "updateMs", "renderMs", "drawCalls", "triangles"];
const seriesRank = (s: Series): number => (LEADING_SERIES.indexOf(s.name) + 1) || LEADING_SERIES.length + 1;

export interface OverlaySource {
  readonly globals: MetricsRegistry;
  readonly entities: EntityInspector;
  readonly objects: ObjectInspector;
  readonly scenes: SceneInspector;
  readonly culling: CullingInspector;
  readonly server: ServerInspector;
}

export interface DomOverlayDeps {
  title: string;
  defaultTab: PogTab;
  source: OverlaySource;
  onClose: () => void;
  onExport: () => void;
}

interface Detail {
  title: string;
  facts: Array<[string, string]>;
  series: readonly Series[];
}

const EMPTY: Record<PogTab, [title: string, description: string, code: string]> = {
  scenes: ["No scenes yet",
    "A scene appears once it has started (Phaser) or been rendered (Three.js).",
    `// Phaser, with autoAttachScenes: false\npog.scenes.attach(scene);`],
  culling: ["No culling samples yet",
    "How many objects you draw against how many you process. Three.js scenes are sampled for you; in Phaser, sample after your own cull pass.",
    `pog.ready((p) => p.culling.sample("World", {\n  visible: visibleEntities.length,\n  processed: allEntities.length,\n}));`],
  entities: ["No entities tracked yet",
    "Point POG at your game's list of players and creatures, and it shows how far each is drawn from where the server says it is.",
    `pog.ready((p) => p.entities.from(\n  () => players.values(),\n  (e) => ({\n    id: e.id, kind: "player",\n    x: e.serverX, y: e.serverY,\n    shownX: e.sprite.x, shownY: e.sprite.y,\n  }),\n));`],
  objects: ["Nothing drawn yet",
    "What your scenes draw is listed here by itself, a second after the first frame. You can also follow one object: position, speed, visibility.",
    `pog.ready((p) => p.objects.attach(boss, { label: "boss" }));`],
  global: ["No global metrics yet",
    "Named series of your own, and what the network adapters record.",
    `pog.ready((p) => p.track("rtt", rttMs, { unit: "ms" }));`],
  server: ["No server attached",
    "What the Colyseus room you are in costs its server. It needs one line on each side.",
    `// client\npog.room(room); // or attachColyseus(room, pog)\n\n// server\nimport { Room } from "colyseus";\nmonitorColyseus(Room);`],
};

/** Shown instead of the empty server tab once a server has been asked. */
const SERVER_WAITING: typeof EMPTY.server = ["Asking the server…", "The first numbers take a second or two.", ""];
const SERVER_SILENT: typeof EMPTY.server = ["The server does not answer",
  "Either it does not run POG-server, or it does not let this client see the numbers. In production it lets nobody in until you say who.",
  `monitorColyseus(Room, {\n  allow: (client) => client.auth?.isDeveloper,\n});`];

export class DomOverlay {
  private root: HTMLDivElement | null = null;
  private body = el("div", "pog-body");
  private detail = el("div", "pog-detail");
  private readonly styleTag = el("style", "", [STYLES]);
  private readonly tabButtons = new Map<PogTab, HTMLButtonElement>();
  private tab: PogTab;
  private selected: string | null = null;
  private rafId = 0;
  private lastDraw = 0;
  private cleanups: Array<() => void> = [];

  /** What the body and the detail pane show now, so a redraw updates it in place. */
  private bodyShows = "";
  private rows: KeyedViews<RowModel, RowView> | null = null;
  private cards: KeyedViews<{ key: string; culling: TrackedCulling }, CullCard> | null = null;
  private more: HTMLElement | null = null;
  private rowCount = 0;
  private serverPanel: ServerPanel | null = null;
  private strip: HealthStrip | null = null;
  private detailShows: string | null = "";
  private factsHost: HTMLElement | null = null;
  private seriesViews: KeyedViews<{ key: string; series: Series }, SeriesView> | null = null;

  constructor(private readonly deps: DomOverlayDeps) {
    this.tab = deps.defaultTab;
  }

  mount(): void {
    if (this.root) return;
    const button = (label: string, title: string, onClick: () => void): HTMLButtonElement => {
      const b = el("button", "pog-btn", [label]);
      b.type = "button";
      b.title = title;
      b.addEventListener("click", () => {
        onClick();
        b.blur(); // or the game's Space / Enter would press it again
      });
      return b;
    };
    const header = el("div", "pog-header", [
      el("div", "pog-title", [this.deps.title]),
      button("export", "Download this session as JSON", this.deps.onExport),
      button("×", "Hide", this.deps.onClose),
    ]);
    const tabs = el("div", "pog-tabs", TABS.map((tab) => {
      const b = button(tab, "", () => this.openTab(tab));
      b.dataset.tab = tab;
      this.tabButtons.set(tab, b);
      return b;
    }));
    this.body = el("div", "pog-body");
    this.detail = el("div", "pog-detail");
    this.bodyShows = "";
    this.detailShows = "";
    this.body.addEventListener("click", (e) => {
      const key = (e.target as HTMLElement).closest<HTMLElement>("[data-key]")?.dataset.key;
      if (!key) return;
      this.selected = this.selected === key ? null : key;
      this.render();
    });

    this.strip = new HealthStrip(() => this.openTab("server"));
    const root = el("div", "pog-root", [header, this.strip.root, tabs, this.body, this.detail]);
    root.setAttribute("data-testid", "pog-overlay");
    document.head.appendChild(this.styleTag);
    document.body.appendChild(root);
    this.root = root;
    this.restorePosition(root);
    this.installDrag(root, header);

    this.render();
    const tick = (now: number): void => {
      this.rafId = requestAnimationFrame(tick);
      if (now - this.lastDraw < DRAW_INTERVAL_MS) return;
      this.lastDraw = now;
      this.render();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  unmount(): void {
    cancelAnimationFrame(this.rafId);
    for (const fn of this.cleanups.splice(0)) fn();
    this.root?.remove();
    this.styleTag.remove();
    this.root = null;
  }

  private openTab(tab: PogTab): void {
    this.tab = tab;
    this.selected = null;
    this.render();
  }

  // ── drawing ───────────────────────────────────────────────────────────────

  private render(): void {
    this.tabButtons.forEach((b, tab) => b.classList.toggle("active", tab === this.tab));
    this.strip?.update(this.deps.source.scenes, this.deps.source.server);
    if (this.tab === "culling") this.renderCulling();
    else if (this.tab === "server") this.renderServer();
    else this.renderRows(this.rowModels());
    this.renderDetail();
  }

  /** Empty the body unless it already shows `what`. True when the caller must build it. */
  private switchBody(what: string): boolean {
    if (this.bodyShows === what) return false;
    this.bodyShows = what;
    this.body.replaceChildren();
    return true;
  }

  private renderEmpty([title, description, code] = EMPTY[this.tab]): void {
    if (!this.switchBody(`empty:${title}`)) return;
    this.body.append(el("div", "pog-empty-card", [
      el("div", "title", [title]), el("div", "desc", [description]), ...(code ? [el("pre", "", [el("code", "", [code])])] : []),
    ]));
  }

  private renderServer(): void {
    const { server } = this.deps.source;
    if (!server.last) {
      return this.renderEmpty(server.status() === "off" ? EMPTY.server : server.overdue() ? SERVER_SILENT : SERVER_WAITING);
    }
    if (this.switchBody("server")) this.body.append((this.serverPanel = new ServerPanel()).root);
    this.serverPanel!.update(server);
  }

  private renderRows(models: RowModel[]): void {
    this.rowCount = models.length;
    if (models.length === 0) return this.renderEmpty();
    if (this.switchBody(`rows:${this.tab}`)) {
      const host = el("div");
      this.more = el("div", "pog-empty");
      this.rows = new KeyedViews(host, (m) => new RowView(m));
      this.body.append(host, this.more);
    }
    this.rows!.update(models.slice(0, MAX_ROWS));
    const hidden = Math.max(0, models.length - MAX_ROWS);
    const unread = this.tab === "entities" ? this.deps.source.entities.notFollowed : 0;
    this.more!.style.display = hidden + unread > 0 ? "" : "none";
    if (unread > 0) this.more!.textContent = `${unread} more not followed`;
    else if (hidden > 0) this.more!.textContent = `${hidden} more not shown (the export has them all)`;
  }

  private renderCulling(): void {
    const list = this.deps.source.culling.list();
    if (list.length === 0) return this.renderEmpty();
    if (this.switchBody("culling")) this.cards = new KeyedViews(this.body, (m) => new CullCard(m));
    this.cards!.update(list.map((culling) => ({ key: culling.sceneKey, culling })));
  }

  private rowModels(): RowModel[] {
    const { source } = this.deps;
    const last = (s: Series | undefined): string => (s && s.samples.size > 0 ? formatNumber(s.samples.last()) : "—");
    const row = (key: string, m: Omit<RowModel, "key" | "selected">): RowModel =>
      ({ key, selected: this.selected === key, ...m });

    switch (this.tab) {
      case "scenes":
        return source.scenes.list().map(({ key, tracked }) => {
          const { metrics } = tracked;
          const fps = metrics.get("fps"), draws = metrics.get("drawCalls"), objects = metrics.get("objects");
          const base = { name: key, inactive: !tracked.active, pill: objects ? `${last(objects)} obj` : undefined };
          // A Three.js scene has no frame rate of its own; the renderer's row has it.
          return row(key, fps || !draws
            ? { ...base, value: last(fps), unit: `fps · ${last(metrics.get("frameMs"))} ms`, samples: fps?.samples }
            : { ...base, value: last(draws), unit: `draws · ${last(metrics.get("renderMs"))} ms`, samples: draws.samples });
        });
      case "entities":
        return source.entities.list().map((e) => {
          const off = e.metrics.get("predictionError"), shown = off ?? e.metrics.get("speed");
          return row(e.id, {
            name: e.meta.label ?? e.id, pill: e.meta.kind, value: last(shown), unit: off || !shown ? `${e.unit} off` : `${e.unit}/s`, samples: shown?.samples,
          });
        });
      case "objects":
        return [...source.objects.list().map((o) => {
          const speed = o.metrics.get("speed");
          return row(String(o.id), {
            name: o.opts.label ?? `#${o.id}`, pill: o.target.visible ? undefined : "hidden",
            value: last(speed), unit: "u/s", samples: speed?.samples,
          });
        }), ...source.objects.drawn.list().map(({ key, last: d, metrics }) => row(key, {
          name: d.name, value: formatNumber(d.value), unit: d.unit, samples: metrics.get(d.series)?.samples,
        }))];
      default:
        return source.globals.list().map((s) => row(s.name, {
          name: s.name, value: last(s), unit: s.unit, samples: s.samples,
        }));
    }
  }

  private renderDetail(): void {
    const hasDetail = this.tab !== "culling" && this.tab !== "server" && this.rowCount > 0;
    const detail = hasDetail && this.selected !== null ? this.detailOf(this.selected) : null;
    const shows = detail ? `${this.tab}:${this.selected}` : null;
    if (shows !== this.detailShows) {
      this.detailShows = shows;
      this.detail.replaceChildren();
      if (detail) {
        this.factsHost = el("div");
        const seriesHost = el("div");
        this.seriesViews = new KeyedViews(seriesHost, (m) => new SeriesView(m));
        this.detail.append(el("h4", "", [detail.title]), this.factsHost, seriesHost);
      } else this.detail.append(el("div", "pog-empty", ["select a row to inspect"]));
    }
    this.detail.style.display = hasDetail ? "" : "none";
    if (!detail) return;
    this.factsHost!.replaceChildren(...detail.facts.map(([k, v]) =>
      el("div", "pog-kv", [el("div", "k", [k]), el("div", "v", [v])])));
    this.seriesViews!.update(detail.series.map((series) => ({ key: series.name, series })));
  }

  private detailOf(key: string): Detail | null {
    const { source } = this.deps;
    const at = (...v: number[]): string => v.map((n) => n.toFixed(1)).join(", ");
    if (this.tab === "scenes") {
      const tracked = source.scenes.get(key);
      if (!tracked) return null;
      const series = [...tracked.metrics.list()].sort((a, b) => seriesRank(a) - seriesRank(b));
      return { title: key, facts: Object.entries(tracked.meta), series };
    }
    if (this.tab === "entities") {
      const e = source.entities.get(key);
      if (!e) return null;
      const { lastServer, lastPredicted } = e.snapshot();
      return {
        title: e.meta.label ?? `entity ${key}`,
        facts: [
          ...(e.meta.label ? [["id", key] as [string, string]] : []),
          ["server", lastServer ? at(lastServer.x, lastServer.y) : "—"],
          ["shown", lastPredicted ? at(lastPredicted.x, lastPredicted.y) : "—"],
        ],
        series: e.metrics.list(),
      };
    }
    if (this.tab === "objects") {
      const drawn = source.objects.drawn.get(key);
      if (drawn) return { title: drawn.last.name, facts: [["scene", drawn.scene], ["type", drawn.last.kind], ...drawn.last.facts], series: drawn.metrics.list() };
      const o = source.objects.list().find((t) => String(t.id) === key);
      if (!o) return null;
      const pos = o.position();
      const facts: Detail["facts"] = [["position", !pos ? "—" : o.target.matrixWorld ? at(pos.x, pos.y, pos.z) : at(pos.x, pos.y)]];
      if (o.opts.entityId) facts.push(["entity", o.opts.entityId]);
      return { title: o.opts.label ?? `object #${o.id}`, facts, series: o.metrics.list() };
    }
    const s = source.globals.get(key);
    return s ? { title: key, facts: [], series: [s] } : null;
  }

  // ── position ──────────────────────────────────────────────────────────────

  private restorePosition(root: HTMLElement): void {
    try {
      const saved = JSON.parse(localStorage.getItem(POSITION_KEY) ?? "null") as { left: number; top: number } | null;
      if (saved) this.moveTo(root, saved.left, saved.top);
    } catch { /* storage blocked or corrupt: the default position is fine */ }
  }

  /** At least 60 px stays on screen, or the header could not be grabbed again. */
  private moveTo(root: HTMLElement, left: number, top: number): void {
    const width = root.offsetWidth || 360;
    root.style.left = `${Math.max(60 - width, Math.min(window.innerWidth - 60, left))}px`;
    root.style.top = `${Math.max(0, Math.min(window.innerHeight - 60, top))}px`;
  }

  private installDrag(root: HTMLElement, header: HTMLElement): void {
    let grab: { dx: number; dy: number } | null = null;
    header.addEventListener("pointerdown", (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      const rect = root.getBoundingClientRect();
      grab = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
      header.classList.add("dragging");
      e.preventDefault();
    });
    const onMove = (e: PointerEvent): void => {
      if (grab) this.moveTo(root, e.clientX - grab.dx, e.clientY - grab.dy);
    };
    const onUp = (): void => {
      if (!grab) return;
      grab = null;
      header.classList.remove("dragging");
      const { left, top } = root.getBoundingClientRect();
      try {
        localStorage.setItem(POSITION_KEY, JSON.stringify({ left, top }));
      } catch { /* storage blocked: the position is not remembered */ }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    this.cleanups.push(() => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    });
  }
}
